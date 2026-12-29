import type { ApiResponseBody } from "@/lib/api/response";
import { CSRF_HEADER_NAME, readCsrfCookieFromDocument } from "@/lib/security/csrf-client";
export { resolveApiPath } from "@/lib/api/resolve-api-path";
import { resolveApiPath } from "@/lib/api/resolve-api-path";
import { withRetry } from "@/lib/resilience/retry";
import { announceMissingConsent } from "@/lib/legal/consent-prompt";
import { UpstreamHttpError } from "@/lib/resilience/error-taxonomy";
import { tryCreateBrowserSupabaseClient } from "@/lib/supabase/client";
import {
  hasNativeHandoffClient,
  readNativeEntryAccessToken,
} from "@/lib/native/native-entry-boot";
import {
  getFreshNativeAccessToken,
  isAccessTokenExpired,
  isAccessTokenExpiring,
  refreshNativeEntryTokens,
} from "@/lib/native/native-token-refresh";

export const IDEMPOTENCY_HEADER = "Idempotency-Key";

function csrfHeaders(): HeadersInit {
  const token = readCsrfCookieFromDocument();
  return token ? { [CSRF_HEADER_NAME]: token } : {};
}

function mergeHeaders(init?: HeadersInit): HeadersInit {
  return { ...csrfHeaders(), ...(init ?? {}) };
}

const GET_SESSION_HEADER_TIMEOUT_MS = 800;

function withAuthHeaderTimeout<T>(promise: Promise<T>, fallback: T): Promise<T> {
  return new Promise((resolve) => {
    const timer = globalThis.setTimeout(() => resolve(fallback), GET_SESSION_HEADER_TIMEOUT_MS);
    promise
      .then((value) => {
        globalThis.clearTimeout(timer);
        resolve(value);
      })
      .catch(() => {
        globalThis.clearTimeout(timer);
        resolve(fallback);
      });
  });
}

/** Bearer from native-entry tokens; never wait on WKWebView navigator.locks. */
export async function getApiAuthHeaders(): Promise<Record<string, string>> {
  const stored = readNativeEntryAccessToken();
  if (stored) {
    // A token that is still valid must not block Home on a refresh round trip.
    // Rotate in the background when it is inside the expiry skew.
    if (!isAccessTokenExpired(stored)) {
      if (isAccessTokenExpiring(stored)) void refreshNativeEntryTokens();
      return { Authorization: `Bearer ${stored}` };
    }
    const nativeToken = await getFreshNativeAccessToken();
    if (nativeToken) {
      return { Authorization: `Bearer ${nativeToken}` };
    }
  }
  // Cookie-only handoff: credentials:include carries sb-* cookies. Do not call
  // getSession() while the hint cookie is the only signal — it can hang locks.
  if (hasNativeHandoffClient()) {
    return {};
  }
  const supabase = tryCreateBrowserSupabaseClient();
  if (!supabase) return {};
  const {
    data: { session },
  } = await withAuthHeaderTimeout(supabase.auth.getSession(), {
    data: { session: null },
    error: null,
  });
  return session?.access_token
    ? { Authorization: `Bearer ${session.access_token}` }
    : {};
}

function isIdempotentMethod(method: string): boolean {
  return method === "GET" || method === "HEAD";
}

function headerMap(init?: HeadersInit): Record<string, string> {
  if (!init) return {};
  if (init instanceof Headers) {
    const out: Record<string, string> = {};
    init.forEach((value, key) => {
      out[key] = value;
    });
    return out;
  }
  if (Array.isArray(init)) {
    return Object.fromEntries(init);
  }
  return { ...init };
}

/** Stable UUID for one logical mutation; retries must reuse the same value. */
export function createIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `idem-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

function resolveMutationIdempotencyKey(
  method: string,
  headers: Record<string, string>,
): string | undefined {
  if (isIdempotentMethod(method)) return undefined;
  const existing =
    headers[IDEMPOTENCY_HEADER] ??
    headers["idempotency-key"] ??
    headers["Idempotency-key"];
  if (typeof existing === "string" && existing.trim()) return existing.trim();
  return createIdempotencyKey();
}

const FETCH_TIMEOUT_MS = 12_000;
/** Maya/Leo vision + coach synthesis. Server maxDuration is 120s. */
export const ANALYZE_FETCH_TIMEOUT_MS = 110_000;

type ApiFetchOptions = {
  timeoutMs?: number;
  /** Dropped connections are not sent again. Photo analysis must not run twice. */
  retry?: boolean;
};

function isAbortLike(error: unknown): boolean {
  if (typeof DOMException !== "undefined" && error instanceof DOMException) {
    return error.name === "AbortError" || error.name === "TimeoutError";
  }
  return error instanceof Error && /abort|timeout/i.test(error.name + error.message);
}

function isLikelyNetworkFailure(error: unknown): boolean {
  if (error instanceof TypeError) return true;
  if (isAbortLike(error)) return true;
  if (error instanceof Error) {
    const msg = error.message.toLowerCase();
    return (
      msg.includes("fetch failed") ||
      msg.includes("network") ||
      msg.includes("failed to fetch")
    );
  }
  return false;
}

function abortSignalWithTimeout(user: AbortSignal | undefined, timeoutMs: number): AbortSignal {
  const controller = new AbortController();
  globalThis.setTimeout(() => controller.abort(), timeoutMs);
  if (!user) return controller.signal;
  if (typeof AbortSignal.any === "function") {
    return AbortSignal.any([controller.signal, user]);
  }
  return controller.signal;
}

/** Typed fetch wrapper for Kaify Ai API routes (cookie session). Soft-retries GETs. */
export async function apiFetch<T>(
  path: string,
  init?: RequestInit,
  options?: ApiFetchOptions,
): Promise<ApiResponseBody<T>> {
  const method = (init?.method ?? "GET").toUpperCase();
  const idempotent = isIdempotentMethod(method);
  const baseHeaders = headerMap(mergeHeaders(init?.headers));
  if (!baseHeaders.Authorization && !baseHeaders.authorization) {
    Object.assign(baseHeaders, await getApiAuthHeaders());
  }
  const idempotencyKey = resolveMutationIdempotencyKey(method, baseHeaders);
  if (idempotencyKey) {
    baseHeaders[IDEMPOTENCY_HEADER] = idempotencyKey;
  }
  const signal = abortSignalWithTimeout(
    init?.signal ?? undefined,
    options?.timeoutMs ?? FETCH_TIMEOUT_MS,
  );
  const nativeBearer = nativeBearerFrom(baseHeaders);

  try {
    const body = await sendApiRequest<T>(
      path,
      init,
      method,
      baseHeaders,
      signal,
      idempotent,
      options?.retry !== false,
    );
    if (!body.success) announceMissingConsent(path, method, body.error);
    if (!nativeBearer || body.success || body.error.code !== "UNAUTHORIZED") {
      return body;
    }
    // Server rejected the stored native JWT (expired early, clock skew): rotate once.
    const latest = readNativeEntryAccessToken();
    let retryToken = latest && latest !== nativeBearer ? latest : null;
    if (!retryToken) {
      const refreshed = await refreshNativeEntryTokens();
      if (refreshed.status === "unavailable") {
        throw new ApiClientError("NETWORK", "Could not connect.");
      }
      if (refreshed.status === "rejected") return body;
      retryToken = refreshed.accessToken;
    }
    return await sendApiRequest<T>(
      path,
      init,
      method,
      { ...baseHeaders, Authorization: `Bearer ${retryToken}` },
      signal,
      idempotent,
      options?.retry !== false,
    );
  } catch (error) {
    if (isLikelyNetworkFailure(error)) {
      throw new ApiClientError("NETWORK", "Could not connect.");
    }
    throw error;
  }
}

function nativeBearerFrom(headers: Record<string, string>): string | null {
  const raw = headers.Authorization ?? headers.authorization ?? "";
  const token = raw.replace(/^Bearer\s+/i, "").trim();
  return token && token === readNativeEntryAccessToken() ? token : null;
}

async function sendApiRequest<T>(
  path: string,
  init: RequestInit | undefined,
  method: string,
  headers: Record<string, string>,
  signal: AbortSignal,
  idempotent: boolean,
  retry: boolean,
): Promise<ApiResponseBody<T>> {
  return withRetry(
    async () => {
      const response = await fetch(resolveApiPath(path), {
        ...init,
        method,
        credentials: "include",
        signal,
        headers: {
          "Content-Type": "application/json",
          ...headers,
        },
      });

      if (
        idempotent &&
        (response.status === 502 || response.status === 503 || response.status === 504)
      ) {
        throw new UpstreamHttpError(response.status, `API ${response.status}`);
      }

      const json = (await response.json()) as ApiResponseBody<T>;
      return json;
    },
    {
      retries: retry ? (idempotent ? 2 : 1) : 0,
      baseDelayMs: 200,
      maxDelayMs: 1500,
      signal,
      isRetryable: (error) => {
        if (error instanceof UpstreamHttpError) return idempotent;
        if (isLikelyNetworkFailure(error)) return true;
        return false;
      },
    },
  );
}

export async function apiGet<T>(path: string): Promise<T> {
  const body = await apiFetch<T>(path, { method: "GET" });
  if (!body.success) {
    throw new ApiClientError(body.error.code, body.error.message, body.error.details);
  }
  return body.data;
}

export async function apiPost<T>(
  path: string,
  payload?: unknown,
  headers?: HeadersInit,
  options?: ApiFetchOptions,
): Promise<T> {
  const body = await apiFetch<T>(
    path,
    {
      method: "POST",
      body: payload !== undefined ? JSON.stringify(payload) : undefined,
      headers,
    },
    options,
  );
  if (!body.success) {
    throw new ApiClientError(body.error.code, body.error.message, body.error.details);
  }
  return body.data;
}

export async function apiPatch<T>(path: string, payload: unknown): Promise<T> {
  const body = await apiFetch<T>(path, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
  if (!body.success) {
    throw new ApiClientError(body.error.code, body.error.message, body.error.details);
  }
  return body.data;
}

export async function apiDelete<T>(path: string, payload?: unknown): Promise<T> {
  const body = await apiFetch<T>(path, {
    method: "DELETE",
    body: payload !== undefined ? JSON.stringify(payload) : undefined,
  });
  if (!body.success) {
    throw new ApiClientError(body.error.code, body.error.message, body.error.details);
  }
  return body.data;
}

export class ApiClientError extends Error {
  readonly code: string;
  readonly details?: unknown;

  constructor(code: string, message: string, details?: unknown) {
    super(message);
    this.name = "ApiClientError";
    this.code = code;
    this.details = details;
  }
}

function readResolvedConfirmations(
  raw: unknown,
): Array<{ pendingId: string; status: "confirmed" | "rejected" }> | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: Array<{ pendingId: string; status: "confirmed" | "rejected" }> = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const { pendingId, status } = item as { pendingId?: unknown; status?: unknown };
    if (typeof pendingId !== "string") continue;
    if (status !== "confirmed" && status !== "rejected") continue;
    out.push({ pendingId, status });
  }
  return out.length > 0 ? out : undefined;
}

export type ChatStreamHandlers = {
  onDelta: (content: string) => void;
  onDone: (data: {
    messageId: string | null;
    userMessageId?: string | null;
    messageType?: string | null;
    payload?: unknown;
    warning_trigger?: string | null;
    /** Full assistant text; used if rAF-coalesced deltas have not flushed yet. */
    content?: string | null;
    /** Analytics cards this message answered by text ("evet" / "hayır"). */
    resolvedConfirmations?: Array<{ pendingId: string; status: "confirmed" | "rejected" }>;
  }) => void;
  /** Optional rich-card patch after `done` (meal plan / score cards). */
  onCard?: (data: {
    messageId: string | null;
    messageType?: string | null;
    payload?: unknown;
  }) => void;
  /** Receives a stable API error CODE (translate on the UI via apiErrorMessage). */
  onError: (code: string, details?: unknown) => void;
};

/** POST /api/chat/[coachId] — consumes SSE stream. */
export async function streamChatMessage(
  coachId: string,
  message: string,
  handlers: ChatStreamHandlers,
  signal?: AbortSignal,
  idempotencyKey?: string,
  clientMessageId?: string,
  locale?: string,
): Promise<void> {
  const key = idempotencyKey ?? createIdempotencyKey();
  const authHeaders = await getApiAuthHeaders();
  const response = await fetch(resolveApiPath(`/api/chat/${coachId}`), {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      [IDEMPOTENCY_HEADER]: key,
      ...csrfHeaders(),
      ...authHeaders,
    },
    body: JSON.stringify({
      message,
      ...(clientMessageId ? { clientMessageId } : {}),
      ...(locale ? { locale } : {}),
    }),
    signal,
  });

  if (!response.ok) {
    try {
      const json = (await response.json()) as ApiResponseBody<never>;
      if (!json.success) {
        handlers.onError(json.error.code ?? "INTERNAL_ERROR", json.error.details);
        return;
      }
    } catch {
      handlers.onError("INTERNAL_ERROR");
    }
    return;
  }

  if (!response.body) {
    handlers.onError("INTERNAL_ERROR");
    return;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let receivedDone = false;
  let receivedError = false;

  const dispatchBlock = (block: string) => {
    const lines = block.split("\n");
    let event = "message";
    let data = "";

    for (const line of lines) {
      if (line.startsWith("event:")) event = line.slice(6).trim();
      if (line.startsWith("data:")) data = line.slice(5).trim();
    }

    if (!data) return;

    try {
      const parsed = JSON.parse(data) as Record<string, unknown>;
      if (event === "delta" && typeof parsed.content === "string") {
        handlers.onDelta(parsed.content);
      } else if (event === "done") {
        receivedDone = true;
        handlers.onDone({
          messageId: (parsed.messageId as string | null) ?? null,
          userMessageId: (parsed.userMessageId as string | null) ?? null,
          messageType: (parsed.messageType as string | null) ?? null,
          payload: parsed.payload,
          warning_trigger: (parsed.warning_trigger as string | null) ?? null,
          content:
            typeof parsed.content === "string" ? parsed.content : null,
          resolvedConfirmations: readResolvedConfirmations(parsed.resolvedConfirmations),
        });
      } else if (event === "card") {
        handlers.onCard?.({
          messageId: (parsed.messageId as string | null) ?? null,
          messageType: (parsed.messageType as string | null) ?? null,
          payload: parsed.payload,
        });
      } else if (event === "error") {
        receivedError = true;
        const code =
          typeof parsed.code === "string" ? parsed.code : "INTERNAL_ERROR";
        handlers.onError(code);
      }
    } catch {
      // skip malformed SSE block
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const blocks = buffer.split("\n\n");
    buffer = blocks.pop() ?? "";

    for (const block of blocks) dispatchBlock(block);
  }

  buffer += decoder.decode();
  if (buffer.trim()) dispatchBlock(buffer);
  if (!receivedDone && !receivedError && !signal?.aborted) {
    handlers.onError("STREAM_INCOMPLETE");
  }
}
