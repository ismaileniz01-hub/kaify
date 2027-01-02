import type { Metadata } from "next";
import { MembershipPage } from "@/components/membership/MembershipPage";

export const metadata: Metadata = {
  title: "Membership — Kaify AI",
  description: "Your Kaify AI plan, usage and payments.",
};

export default function MembershipRoute() {
  return <MembershipPage />;
}
