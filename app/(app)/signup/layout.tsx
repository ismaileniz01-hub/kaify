import type { ReactNode } from "react";
import { RequestLanguage } from "@/components/i18n/RequestLanguage";
import { publicPageMetadata } from "@/lib/seo/metadata";
import "../../styles/marketing/signup.css";
import "../../styles/marketing/signup-kai.css";
import "../../styles/marketing/signup-opening.css";

export const metadata = publicPageMetadata({
  title: "Create account — Kaify AI",
  description: "Create a Kaify AI account and meet your four coaches.",
  path: "/signup",
  index: false,
});

export default function SignupLayout({ children }: { children: ReactNode }) {
  return <RequestLanguage>{children}</RequestLanguage>;
}
