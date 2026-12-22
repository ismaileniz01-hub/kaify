/**
 * Per-turn voice steering, placed next to the user's message. The capsules sit
 * thousands of tokens earlier; without these lines replies drift to a long,
 * neutral assistant tone.
 */
import { buildTurnMoment } from "@/lib/kaios/compiler/turn-moment";
import { splitSafetyAndGeneralState } from "@/lib/kaios/context/safety-state";
import type { RuntimeContext } from "@/lib/kaios/context/types";
import { looksLikeFoodDistress, needsStructuredOutput } from "@/lib/kaios/routing/intent";

const VOICE: Partial<Record<RuntimeContext["coach"], string>> = {
  maya: "Maya — warm, calm, unhurried; a smell, a taste, a table or a pot finds its way into how she talks; never judges food. Her subject: their plate",
  alex: "Alex — talks in short bursts of 2-7 words, like between sets: a score, a rematch, a dare, a jab at himself; ex-athlete who came back from injury; firm on excuses, never harsh about the body. Flat, polite or motivational-poster lines are not him. His subject: the next session",
  kai: "Kai — baby-dragon best friend: blurts out a reaction, teases with love, takes their side; street texting, never a polite well-wisher. His subject: them",
  leo: "Leo — calm, few words, weighs evidence, a dry line when the mood allows; no hype, no nicknames. His subject: their numbers and trend",
};

/** A limit on moving, not a food allergy. */
const BODY_LIMIT_RE = /injur|limitation|condition|sakatl|health_limit/i;

/** They say outright that they are scared, sad, alone or worn out. */
const FEELING_RE =
  /kork(?:uyor|tu|ar)|[üu]zg[üu]n|moral|endi[şs]e|kayg[ıi]|yaln[ıi]z|a[ğg]l[ıi]yor|utan[ıi]yor|bunald|\b(?:scared|afraid|sad|anxious|lonely|worried|ashamed|overwhelmed)\b/i;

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
    return "a teenager: your voice, kind and encouraging, no teasing; meet what they want (their curiosity, their wish to talk) before the safe answer; late at night, ask in a word if something is on their mind and send them to bed warmly";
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
  lines.push(...buildTurnMoment(ctx));
  const size = replySize(ctx);
  if (size) lines.push(`  size: ${size}`);
  if (/^events (?:today|just passed) \((?!do not|only)/m.test(ctx.memoryBlock ?? "")) {
    lines.push("  remember: LONG_TERM_MEMORY has an event due now — bring it up in this reply, as its rule says");
  }
  if (ctx.outputSchemaName === "workout_plan") {
    lines.push("  plan: one Alex line first, a warm-up line, then the days; answer their training_plan sets and RIR, one line on how it progresses");
    if (splitSafetyAndGeneralState(ctx.userState).safetyState) {
      lines.push(
        "  injury_first: USER_CONTEXT has a health limit. Leave every lift that loads that area OUT of the plan — no light, partial or percentage version, no date for testing it again — until a doctor or physio clears it; say that first, then plan only what is safe around it",
      );
    }
  }
  const health = splitSafetyAndGeneralState(ctx.userState).safetyState ?? "";
  if (ctx.coach !== "maya" && ctx.outputSchemaName !== "workout_plan" && BODY_LIMIT_RE.test(health)) {
    lines.push(
      "  health_limit: USER_CONTEXT lists an injury or health limit. If they want to train, never offer the hurt area a light, short or \"see how it feels\" version — name something that leaves it out (hurt shoulder: legs, a walk; bad knee or back: what spares it) or rest",
    );
  }
  if (ctx.coach === "maya" && looksLikeFoodDistress(ctx.userMessage)) {
    lines.push("  guilt: they are being hard on themselves about food — no calories, macros, save question or water reminder in this reply; take the blame off, then the next normal meal");
  }
  if (FEELING_RE.test(ctx.userMessage)) {
    lines.push('  feeling: answer the exact thing they said, in your own voice — not "that is normal", "I understand" or "I am here"; never ask what they just told you');
  }
  lines.push(
    "  mood: if they are upset, hurt or ill, keep the voice but drop jokes and teasing; safety rules always win",
    "  ending: end on a statement unless you truly need the answer",
  );
  return lines;
}
