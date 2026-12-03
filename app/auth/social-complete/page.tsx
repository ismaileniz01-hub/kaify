"use client";

import { useEffect, useState } from "react";
import { SOCIAL_EMAIL_MESSAGE } from "@/lib/auth/social-email";
import { tryCreateBrowserSupabaseClient } from "@/lib/supabase/client";

/**
 * OAuth return page for signup. Apple or Google proved the address, so the
 * session stays: the popup tells the signup page (which shares the session)
 * and closes; without a popup it returns to /signup signed in.
 */
export default function SocialCompletePage() {
  const [message, setMessage] = useState("Signing you in…");

  useEffect(() => {
    const supabase = tryCreateBrowserSupabaseClient();
    if (!supabase) {
      setMessage("Sign-in is unavailable.");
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
          setMessage("You can close this window.");
          return;
        }
        window.location.replace("/signup");
      }, 0);
    };

    const { data: subscription } = supabase.auth.onAuthStateChange((event, session) => {
      const email = session?.user.email;
      if ((event === "SIGNED_IN" || event === "INITIAL_SESSION") && email) {
        deliver(email);
      }
    });

    const timer = window.setTimeout(() => {
      if (!done) setMessage("We could not read an email from that account.");
    }, 12000);

    return () => {
      subscription.subscription.unsubscribe();
      window.clearTimeout(timer);
    };
  }, []);

  return (
    <main className="flex min-h-dvh items-center justify-center bg-black px-6 text-center text-sm text-zinc-300">
      <p>{message}</p>
    </main>
  );
}
