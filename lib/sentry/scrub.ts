import type { ErrorEvent } from "@sentry/nextjs";

/**
 * K-061: the scrubber used to be a short denylist. Request bodies (chat text,
 * health numbers), every header except two, exception messages and query
 * strings went to Sentry as they were. It is now an allowlist where it can be
 * (user, request fields, headers) and redacts text everywhere else.
 */

const EMAIL_IN_TEXT = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const BEARER_IN_TEXT = /Bearer\s+[A-Za-z0-9._~+/=-]+/gi;
const JWT_IN_TEXT = /eyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}/g;
const SECRET_PARAM_IN_TEXT =
  /\b(token|access_token|refresh_token|code|otp|password|secret|api[_-]?key|key|signature|sig)=([^&\s"']+)/gi;
const IPV4_IN_TEXT = /\b(?:\d{1,3}\.){3}\d{1,3}\b/g;

const SENSITIVE_KEY =
  /(pass(word|wd)?|secret|token|api[_-]?key|authorization|cookie|session|signature|credential|otp|jwt|private)/i;
const SENSITIVE_EXACT = /^(email|phone|ip|ip_address|x-forwarded-for|x-real-ip|code)$/i;

/** Only these request headers reach Sentry. */
const ALLOWED_HEADERS = new Set([
  "accept",
  "accept-language",
  "content-length",
  "content-type",
  "user-agent",
  "x-request-id",
]);

export function redactText(value: string): string {
  return value
    .replace(JWT_IN_TEXT, "[jwt redacted]")
    .replace(BEARER_IN_TEXT, "Bearer [redacted]")
    .replace(SECRET_PARAM_IN_TEXT, (_m, name: string) => `${name}=[redacted]`)
    .replace(EMAIL_IN_TEXT, "[email redacted]")
    .replace(IPV4_IN_TEXT, "[ip redacted]");
}

/** Sync FNV-1a — works in browser, Edge, and Node (no node:crypto). */
export function hashUserId(id: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

function isSensitiveKey(key: string): boolean {
  return SENSITIVE_KEY.test(key) || SENSITIVE_EXACT.test(key);
}

function scrubValue(value: unknown, depth = 0): unknown {
  if (value == null) return value;
  if (depth > 6) return "[truncated]";
  if (typeof value === "string") return redactText(value);
  if (Array.isArray(value)) return value.map((item) => scrubValue(item, depth + 1));
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
      out[key] = isSensitiveKey(key) ? "[redacted]" : scrubValue(nested, depth + 1);
    }
    return out;
  }
  return value;
}

/** Drops the query string; it is where tokens and emails travel. */
function stripQuery(url: string): string {
  const at = url.search(/[?#]/);
  return at === -1 ? redactText(url) : `${redactText(url.slice(0, at))}?[query removed]`;
}

/** Strips PII from Sentry events before upload. */
export function scrubSentryEvent<T extends ErrorEvent>(event: T): T {
  if (event.user) {
    const id =
      typeof event.user.id === "string" && event.user.id ? hashUserId(event.user.id) : undefined;
    event.user = id ? { id } : {};
  }

  if (event.request) {
    const req = event.request;
    const headers: Record<string, string> = {};
    for (const [name, value] of Object.entries(req.headers ?? {})) {
      if (ALLOWED_HEADERS.has(name.toLowerCase()) && typeof value === "string") {
        headers[name] = redactText(value);
      }
    }
    event.request = {
      ...(req.method ? { method: req.method } : {}),
      ...(typeof req.url === "string" ? { url: stripQuery(req.url) } : {}),
      headers,
      // Bodies carry chat text and health data; they are never sent.
      ...(req.data !== undefined ? { data: "[body removed]" } : {}),
    };
  }

  if (typeof event.message === "string") {
    event.message = redactText(event.message);
  }

  if (event.exception?.values) {
    for (const ex of event.exception.values) {
      if (typeof ex.value === "string") ex.value = redactText(ex.value);
    }
  }

  if (event.extra) {
    event.extra = scrubValue(event.extra) as typeof event.extra;
  }

  if (event.contexts) {
    event.contexts = scrubValue(event.contexts) as typeof event.contexts;
  }

  if (event.tags) {
    event.tags = scrubValue(event.tags) as typeof event.tags;
  }

  if (Array.isArray(event.breadcrumbs)) {
    event.breadcrumbs = event.breadcrumbs.map((crumb) => {
      const next = { ...crumb };
      if (typeof next.message === "string") next.message = redactText(next.message);
      if (next.data) {
        const data = scrubValue(next.data) as Record<string, unknown>;
        for (const field of ["url", "to", "from"]) {
          if (typeof data[field] === "string") data[field] = stripQuery(data[field] as string);
        }
        next.data = data;
      }
      return next;
    });
  }

  return event;
}
