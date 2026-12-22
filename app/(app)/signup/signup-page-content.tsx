"use client";

import { useEffect } from "react";
import { LandingNav } from "@/components/landing/LandingNav";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { SignupWizard } from "@/components/auth/SignupWizard";
import { captureReferralFromUrl } from "@/lib/referral";

export function SignupPageContent({ redirectTo }: { redirectTo: string }) {
  useEffect(() => {
    captureReferralFromUrl(window.location.search);
  }, []);

  return (
    <div className="landing-site">
      <LandingNav />
      <main>
        <SignupWizard redirectTo={redirectTo} />
      </main>
      <LandingFooter />
    </div>
  );
}
