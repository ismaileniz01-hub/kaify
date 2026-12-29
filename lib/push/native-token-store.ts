"use client";

/** Shared token bridge between CapacitorShell (listener) and native-client. */

const TOKEN_KEY = "kaify_native_push_token";

let pendingResolve: ((token: string) => void) | null = null;

/**
 * Kept in localStorage: sessionStorage is emptied when the app is closed, so
 * the settings screen said "off" after every restart and sign-out could not
 * tell the server which device to forget.
 */
export function getStoredNativeToken(): string | null {
  if (typeof localStorage === "undefined") return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredNativeToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token);
  pendingResolve?.(token);
  pendingResolve = null;
}

export function clearStoredNativeToken(): void {
  localStorage.removeItem(TOKEN_KEY);
}

/** Waits for the next registration event (or returns the stored token). */
export function waitForNativeToken(timeoutMs = 8000): Promise<string | null> {
  const cached = getStoredNativeToken();
  if (cached) return Promise.resolve(cached);

  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      pendingResolve = null;
      resolve(getStoredNativeToken());
    }, timeoutMs);

    pendingResolve = (token) => {
      clearTimeout(timer);
      resolve(token);
    };
  });
}
