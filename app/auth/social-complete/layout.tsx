import type { ReactNode } from "react";

/**
 * Middleware gives this path the per-request nonce CSP with 'strict-dynamic'
 * (it is not a static marketing path). A prerendered copy has no nonce on its
 * scripts, so the browser blocked them all and the OAuth popup stayed on
 * "Signing you in…" forever. Render per request so Next.js adds the nonce.
 */
export const dynamic = "force-dynamic";

export default function SocialCompleteLayout({ children }: { children: ReactNode }) {
  return children;
}
