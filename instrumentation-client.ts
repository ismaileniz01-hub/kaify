import { sentryClientOptions } from "@/lib/sentry/options";

/**
 * Sentry browser SDK is ~100 KB gzip. Loading it eagerly put it in every
 * page's first-load JS (landing budget: 250 KB). It is loaded after the page
 * and its pictures, with the first touch or a few seconds later, so on a slow
 * phone it does not compete with anything the visitor waits for.
 *
 * Errors thrown before it finishes loading are queued and reported once
 * Sentry is ready, so early failures are not lost.
 */
type SentryModule = typeof import("@sentry/nextjs");

let sentry: SentryModule | null = null;
const pendingErrors: unknown[] = [];

function queueError(event: ErrorEvent | PromiseRejectionEvent) {
  if (sentry) return;
  pendingErrors.push("reason" in event ? event.reason : (event.error ?? event.message));
  loadSentry();
}

let asked = false;

function loadSentry() {
  if (asked) return;
  asked = true;
  import("@sentry/nextjs")
    .then((mod) => {
      mod.init(sentryClientOptions);
      sentry = mod;
      window.removeEventListener("error", queueError);
      window.removeEventListener("unhandledrejection", queueError);
      for (const error of pendingErrors.splice(0)) mod.captureException(error);
    })
    .catch(() => undefined);
}

if (typeof window !== "undefined") {
  window.addEventListener("error", queueError);
  window.addEventListener("unhandledrejection", queueError);
  const whenIdle = () =>
    "requestIdleCallback" in window
      ? window.requestIdleCallback(loadSentry, { timeout: 3000 })
      : setTimeout(loadSentry, 1500);
  const afterLoad = () => {
    window.addEventListener("pointerup", whenIdle, { once: true, passive: true });
    setTimeout(whenIdle, 6000);
  };
  if (document.readyState === "complete") afterLoad();
  else window.addEventListener("load", afterLoad, { once: true });
}

export function onRouterTransitionStart(
  ...args: Parameters<SentryModule["captureRouterTransitionStart"]>
) {
  sentry?.captureRouterTransitionStart(...args);
}
