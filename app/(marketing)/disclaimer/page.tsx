import { LegalPageShell } from "@/components/legal/LegalPageShell";
import { MedicalDisclaimerContent } from "@/components/legal/MedicalDisclaimerContent";
import { publicPageMetadata } from "@/lib/seo/metadata";

export const metadata = publicPageMetadata({
  title: "Medical & Fitness Disclaimer — Kaify AI",
  description:
    "Kaify is not a healthcare provider. Read the medical and fitness disclaimer before training.",
  path: "/disclaimer",
});

export default function MedicalDisclaimerPage() {
  return (
    <LegalPageShell
      title="Medical & Fitness Disclaimer"
      titleKey="legal.medical_disclaimer"
    >
      <MedicalDisclaimerContent />
    </LegalPageShell>
  );
}
