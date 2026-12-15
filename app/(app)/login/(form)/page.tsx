import { headers } from "next/headers";
import { KAI_INTRO_BOOT_SCRIPT } from "@/components/kai-stage/kai-intro";
import { LoginPageContent } from "../login-page-content";
import { parseAuthMode, sanitizeAuthRedirect } from "@/lib/auth/safe-redirect";
import { LOGIN_REASON_EXPIRED } from "@/lib/auth/post-auth-redirect";

/**
 * Server page: read query on the server so Android WebView never stalls on
 * a client Suspense fallback ("Loading secure sign-in…").
 */
export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string; next?: string; reason?: string }>;
}) {
  const params = await searchParams;
  const nonce = (await headers()).get("x-nonce") ?? "";
  return (
    <>
      <script
        nonce={nonce}
        suppressHydrationWarning
        dangerouslySetInnerHTML={{ __html: KAI_INTRO_BOOT_SCRIPT }}
      />
      <LoginPageContent
        mode={parseAuthMode(params.mode)}
        redirectTo={sanitizeAuthRedirect(params.next)}
        expired={params.reason === LOGIN_REASON_EXPIRED}
      />
    </>
  );
}
