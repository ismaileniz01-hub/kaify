import type { ReactNode } from "react";
import { publicPageMetadata } from "@/lib/seo/metadata";
import "../../styles/marketing/signup.css";
import "../../styles/marketing/signup-kai.css";

export const metadata = publicPageMetadata({
  title: "Create account — Kaify Ai",
  description: "Create a Kaify Ai account and meet your four coaches.",
  path: "/signup",
  index: false,
});

export default function SignupLayout({ children }: { children: ReactNode }) {
  return children;
}
