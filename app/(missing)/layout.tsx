import type { Metadata } from "next";
import type { ReactNode } from "react";
import { marketingFontClass } from "@/components/site/fonts";
import "@fontsource-variable/google-sans-flex/rond.css";
import "../styles/site/base.css";
import "../styles/site/missing.css";

// Here and not in not-found.tsx: the browser takes the page's own metadata over
// again after loading, and would put "index, follow" back.
export const metadata: Metadata = {
  title: "Page not found — Kaify Ai",
  robots: { index: false, follow: false },
};

/** The public site around an address that does not exist. */
export default function MissingLayout({ children }: { children: ReactNode }) {
  return <div className={marketingFontClass}>{children}</div>;
}
