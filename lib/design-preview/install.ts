/**
 * Local design preview: answers the app's own `/api/*` calls with sample data
 * so the signed-in screens can be designed on localhost without an account,
 * a database or Auth. Loaded only when the build sets
 * NEXT_PUBLIC_DESIGN_PREVIEW=1 (see ./boot.ts); production builds never
 * include it. Writes are refused, so nothing pretends to be saved.
 */
import { NATIVE_SESSION_HINT_COOKIE } from "@/lib/native/native-entry-boot";
import { PREVIEW_PROFILE, previewGet } from "./fixtures";

type Json = Record<string, unknown>;

function respond(body: Json, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function stored(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function samples(): Record<string, unknown> {
  const lang = stored("kaify-lang") === "tr" ? "tr" : "en";
  return previewGet(lang, stored("kaify-preview-tier"), stored("kaify-preview-team"));
}

function apiPathOf(input: RequestInfo | URL): string | null {
  const raw = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  const url = new URL(raw, window.location.href);
  if (url.origin !== window.location.origin || !url.pathname.startsWith("/api/")) return null;
  // The client rewrites most routes to /api/v1/*; the samples are keyed by the app-facing path.
  return url.pathname.replace(/^\/api\/v1\//, "/api/");
}

export function installDesignPreview(): void {
  if (typeof window === "undefined" || (window as { __kaifyPreview?: boolean }).__kaifyPreview) return;
  (window as { __kaifyPreview?: boolean }).__kaifyPreview = true;

  // Lets the middleware render product routes (it only checks that the hint exists).
  document.cookie = `${NATIVE_SESSION_HINT_COOKIE}=1; path=/; SameSite=Lax`;

  const realFetch = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = apiPathOf(input);
    if (!path) return realFetch(input, init);
    const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();

    if (method === "GET") {
      const data = samples();
      if (path in data) return respond({ success: true, data: data[path] });
    }
    // The session keeps the device timezone in sync; echo the profile back.
    if (method === "PATCH" && path === "/api/profile") {
      return respond({ success: true, data: PREVIEW_PROFILE });
    }
    return respond(
      {
        success: false,
        error: { code: "PREVIEW_READ_ONLY", message: `Design preview: ${method} ${path} has no sample data` },
      },
      method === "GET" ? 404 : 403,
    );
  };
}
