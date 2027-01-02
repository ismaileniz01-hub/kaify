import { LegalPageShell } from "@/components/legal/LegalPageShell";
import { PrivacyPolicyContent } from "@/components/legal/PrivacyPolicyContent";
import { PrivacyLocaleRedirect } from "@/components/legal/PrivacyLocaleRedirect";
import { publicPageMetadata } from "@/lib/seo/metadata";

export const metadata = publicPageMetadata({
  title: "Privacy Policy — Kaify AI",
  description: "How Kaify AI collects, uses, and protects your personal data.",
  path: "/privacy",
});

export default function PrivacyPage() {
  return (
    <LegalPageShell
      title="Privacy Policy"
      titleKey="legal.privacy_policy"
    >
      <PrivacyLocaleRedirect />
      <PrivacyPolicyContent />
    </LegalPageShell>
  );
}
