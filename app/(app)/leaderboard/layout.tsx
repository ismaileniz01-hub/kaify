import type { Metadata } from "next";
import type { ReactNode } from "react";

/** K-130: every product page had the same document title. */
export const metadata: Metadata = {
  title: "Leaderboard — Kaify Ai",
};

export default function LeaderboardLayout({ children }: { children: ReactNode }) {
  return children;
}
