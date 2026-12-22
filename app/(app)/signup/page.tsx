import { SignupPageContent } from "./signup-page-content";
import { sanitizeAuthRedirect } from "@/lib/auth/safe-redirect";

/**
 * Server page without a Suspense boundary (no loading.tsx either). React sends
 * a boundary larger than 12.8 KB hidden behind its fallback, so visitors saw
 * "Loading…" first and the form only after more round trips.
 */
export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const { next } = await searchParams;
  return <SignupPageContent redirectTo={sanitizeAuthRedirect(typeof next === "string" ? next : null, "/pricing")} />;
}
