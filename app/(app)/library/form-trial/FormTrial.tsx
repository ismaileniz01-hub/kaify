"use client";

import dynamic from "next/dynamic";
import { useLang } from "@/lib/lang-context";

const JudgeScreen = dynamic(() => import("@/components/form-judge/JudgeScreen").then((module) => module.JudgeScreen), { ssr: false });

export function FormTrial() {
  const { lang } = useLang();
  return <JudgeScreen lang={lang} />;
}
