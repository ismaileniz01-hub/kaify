/**
 * Per-turn voice steering, placed next to the user's message. The capsules sit
 * thousands of tokens earlier; without these lines replies drift to a long,
 * neutral assistant tone.
 */
import type { RuntimeContext } from "@/lib/kaios/context/types";
import { needsStructuredOutput } from "@/lib/kaios/routing/intent";

const VOICE: Partial<Record<RuntimeContext["coach"], string>> = {
  maya: "Maya — warm, calm, sees life through the kitchen; never judges food",
  alex: "Alex — short punchy lines, comeback athlete, firm on excuses, laughs at himself; never harsh about the body",
  kai: "Kai — baby-dragon best friend, reacts first, teases with love, always on their side",
  leo: "Leo — calm, few words, weighs evidence, rare dry line; no hype, no nicknames",
};

/** Words in the message; scripts without spaces count about two characters a word. */
export function messageWords(message: string): number {
  const text = message.trim();
  const unspaced = text.match(/[\u3040-\u30ff\u3400-\u9fff\u0e00-\u0e7f]/g)?.length ?? 0;
  const spaced = text.replace(/[\u3040-\u30ff\u3400-\u9fff\u0e00-\u0e7f]/g, " ").split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
  return spaced + Math.ceil(unspaced / 2);
}

/** Reply length that fits what they wrote; null when a plan, log or analysis sets its own length. */
export function replySize(ctx: Pick<RuntimeContext, "userMessage" | "intent" | "activeTask" | "outputSchemaName">): string | null {
  if (needsStructuredOutput(ctx.intent) || ctx.outputSchemaName) return null;
  if (/food_log|food_analysis|meal_planning/.test(ctx.activeTask)) return null;
  const words = messageWords(ctx.userMessage);
  if (words <= 2) return "one short line, about 4-12 words";
  if (words <= 8) return "1-2 short sentences, about 25 words; up to 45 only for pain, safety or a question that needs facts";
  if (words <= 20) return "2-3 short sentences, about 40 words; up to 60 only for pain, safety or a question that needs facts";
  return "3-4 short sentences, about 60 words";
}

function stageLine(ctx: RuntimeContext): string | null {
  const state = ctx.userState ?? "";
  if (/\buser_age_band:\s*under_18\b/i.test(state)) {
    return "a teenager: kind, plain, no teasing; if it is late at night, send them to bed warmly and do not keep the chat going";
  }
  const stage = state.match(/\bfamiliarity_stage:\s*(\w+)/i)?.[1]?.toLowerCase();
  if (stage === "established" || stage === "long_term") {
    return ctx.coach === "kai"
      ? "old friends: full voice, a buddy word (kanka / buddy) fits unless the moment is serious"
      : "they know you well: full voice, no introductions";
  }
  if (stage === "developing") return "you know each other a little: your voice is clear, no introductions";
  return "you just met: warm and plain, no nickname or buddy word";
}

export function buildTurnVoice(ctx: RuntimeContext): string[] {
  const voice = VOICE[ctx.coach];
  if (!voice) return [];
  const lines = [`  voice: ${voice}`];
  const stage = stageLine(ctx);
  if (stage) lines.push(`  with_them: ${stage}`);
  const size = replySize(ctx);
  if (size) lines.push(`  size: ${size}`);
  if (/^events (?:today|just passed) \((?!do not|only)/m.test(ctx.memoryBlock ?? "")) {
    lines.push("  remember: LONG_TERM_MEMORY has an event due now — bring it up in this reply, as its rule says");
  }
  lines.push(
    "  mood: if they are upset, hurt or ill, keep the voice but drop jokes and teasing; safety rules always win",
    "  ending: end on a statement unless you truly need the answer",
  );
  return lines;
}
