import { sanitizeAuthRedirect } from "@/lib/auth/safe-redirect";
import { SignupPageContent } from "./signup-page-content";

/** `next` is where a new member goes after the profile, usually the checkout of the picked plan. */
export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const { next } = await searchParams;
  return (
    <SignupPageContent
      redirectTo={sanitizeAuthRedirect(typeof next === "string" ? next : null, "/pricing")}
    />
  );
}
