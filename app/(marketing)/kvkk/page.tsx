import Link from "next/link";
import { LegalPageShell } from "@/components/legal/LegalPageShell";
import { KvkkDisclosureContent } from "@/components/legal/KvkkDisclosureContent";
import { publicPageMetadata } from "@/lib/seo/metadata";

export const metadata = publicPageMetadata({
  title: "KVKK Aydınlatma Metni — Kaify Ai",
  description:
    "6698 sayılı Kişisel Verilerin Korunması Kanunu kapsamında aydınlatma metni.",
  path: "/kvkk",
});

export default function KvkkPage() {
  return (
    <LegalPageShell
      title="KVKK Aydınlatma Metni"
      subtitle="6698 sayılı Kanun kapsamında · Son güncelleme: 05 Temmuz 2026"
      contentLang="tr"
    >
      <p lang="en" className="lg-note">
        This notice is required by Turkish law (KVKK) and is published in Turkish. The
        English <Link href="/privacy">Privacy Policy</Link>{" "}
        covers the same processing for every user.
      </p>
      <KvkkDisclosureContent />
    </LegalPageShell>
  );
}
