/**
 * After a real analytics write, tell them it landed — one short line.
 */

import { serverCopy } from "@/lib/i18n/server-copy";

const ACK: Record<string, { meal: string; water: string; both: string }> = {
  tr: {
    meal: "Öğünü analize ekledim.",
    water: "Suyu analize işledim.",
    both: "Öğün ve su analize işlendi.",
  },
  en: {
    meal: "Logged that meal to analytics.",
    water: "Logged that water to analytics.",
    both: "Meal and water are on analytics.",
  },
};

type AckKind = "meal" | "water" | "both";

function ackLine(locale: string, kind: AckKind): string {
  const prefix = locale.trim().toLowerCase().split(/[-_]/)[0] ?? "en";
  return ACK[prefix]?.[kind] ?? serverCopy(locale, `maya.ack_${kind}`) ?? ACK.en![kind];
}

export function ensureMayaAnalyticsSavedAck(input: {
  text: string;
  locale: string;
  coachId: string;
  mealSaved?: boolean;
  waterSaved?: boolean;
}): string {
  if (input.coachId !== "maya") return input.text;
  const text = input.text.trim();
  if (!text) return input.text;
  if (!input.mealSaved && !input.waterSaved) return input.text;
  if (/\banaliz(?:e|e)?\b/i.test(text) && /\b(ekledim|işledim|isledim|logged)\b/i.test(text)) {
    return input.text;
  }
  const kind = input.mealSaved && input.waterSaved ? "both" : input.mealSaved ? "meal" : "water";
  const line = ackLine(input.locale, kind);
  return `${text}\n\n${line}`;
}
