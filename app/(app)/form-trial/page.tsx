"use client";

import dynamic from "next/dynamic";
import { useLang } from "@/lib/lang-context";

const JudgeScreen = dynamic(() => import("@/components/form-judge/JudgeScreen").then((module) => module.JudgeScreen), { ssr: false });

/** Trial of the rebuilt form check. Nothing in the app links here yet. */
export default function FormTrialPage() {
  const { lang } = useLang();
  return <JudgeScreen lang={lang} />;
}
