import type { Metadata } from "next";
import type { ReactNode } from "react";

/** K-130: every product page had the same document title. */
export const metadata: Metadata = {
  title: "Settings — Kaify Ai",
};

export default function SettingsLayout({ children }: { children: ReactNode }) {
  return children;
}
