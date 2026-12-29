"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { SOCIAL_EMAIL_MESSAGE, signupReturnPath } from "@/lib/auth/social-email";
import { useLang } from "@/lib/lang-context";
import { tryCreateBrowserSupabaseClient } from "@/lib/supabase/client";

/**
 * OAuth return page for signup. Apple or Google proved the address, so the
 * session stays: the popup tells the signup page (which shares the session)
 * and closes; without a popup it returns to /signup signed in.
 */
type SocialStatus = "signing_in" | "unavailable" | "close_window" | "no_email";

/** K-132: translated copy, and a way back when it does not work out. */
export default function SocialCompletePage() {
  const { t } = useLang();
  const [status, setStatus] = useState<SocialStatus>("signing_in");

  useEffect(() => {
    const supabase = tryCreateBrowserSupabaseClient();
    if (!supabase) {
      setStatus("unavailable");
      return;
    }

    let done = false;
    // Hand the email off after the auth callback returns.
    const deliver = (email: string) => {
      if (done) return;
      done = true;
      const normalized = email.trim().toLowerCase();
      window.setTimeout(() => {
        const opener = window.opener;
        const canMessage = Boolean(opener && !opener.closed);
        if (canMessage) {
          opener.postMessage(
            { type: SOCIAL_EMAIL_MESSAGE, email: normalized },
            window.location.origin,
          );
        } else {
          try {
            sessionStorage.setItem("kaify_social_email", normalized);
            sessionStorage.removeItem("kaify_social_pending");
          } catch {
            // The signup page can still ask for the email if storage is blocked.
          }
        }
        if (canMessage) {
          window.close();
          setStatus("close_window");
          return;
        }
        window.location.replace(signupReturnPath());
      }, 0);
    };

    const { data: subscription } = supabase.auth.onAuthStateChange((event, session) => {
      const email = session?.user.email;
      if ((event === "SIGNED_IN" || event === "INITIAL_SESSION") && email) {
        deliver(email);
      }
    });

    const timer = window.setTimeout(() => {
      if (!done) setStatus("no_email");
    }, 12000);

    return () => {
      subscription.subscription.unsubscribe();
      window.clearTimeout(timer);
    };
  }, []);

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-black px-6 text-center text-sm text-zinc-300">
      <p role="status">{t(`auth.social.${status}`)}</p>
      {status === "unavailable" || status === "no_email" ? (
        <Link href="/signup" className="rounded-full border border-white/15 px-4 py-2 text-zinc-100 hover:bg-white/5">
          {t("auth.social.back_to_signup")}
        </Link>
      ) : null}
    </main>
  );
}
