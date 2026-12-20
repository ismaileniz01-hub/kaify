/**
 * Safety facts a user tells a coach in chat: allergies, intolerances,
 * injuries, health conditions, medication, pregnancy and dietary
 * restrictions. Unlike keyed coaching memory they never expire: they are a
 * permanent part of the account (user_safety_facts) and reach every prompt
 * that can give food, recipe or training advice.
 *
 * Pure helpers only (no database), so prompt builders and tests can share them.
 */

import { foldChatMessage } from "@/lib/i18n/fold-diacritics";

export const SAFETY_FACT_KINDS = [
  "allergy",
  "intolerance",
  "injury",
  "condition",
  "medication",
  "pregnancy",
  "diet_restriction",
] as const;

export type SafetyFactKind = (typeof SAFETY_FACT_KINDS)[number];

export type SafetyFact = {
  kind: SafetyFactKind;
  /** The user's own sentence, clipped. Encrypted at rest. */
  value: string;
  createdAt?: string;
};

/** Longest stored sentence. */
export const SAFETY_FACT_MAX_CHARS = 160;
/** Most facts per kind sent to a prompt (newest first). */
const PROMPT_FACTS_PER_KIND = 8;

/**
 * Patterns run on one folded (lowercase, no diacritics) sentence. First
 * person only: a question about allergies, or a relative's allergy, is not
 * the user's fact. Turkish and English for now; the planned model-based
 * memory extraction covers the other languages.
 */
const PATTERNS: Record<SafetyFactKind, RegExp[]> = {
  allergy: [
    /\balerji(?:m|si olan biriyim|k biriyim)\b/,
    /\b\w+(?:ya|ye|a|e)\s+(?:karsi\s+)?alerjim\b/,
    /\b(?:i'?m|i am|i'm very|i am very)\s+allergic\b/,
    /\ballergic to\b/,
    /\bmy\s+(?:\w+\s+)?allerg(?:y|ies)\b/,
    /\bi have (?:an?\s+)?(?:\w+\s+){0,2}allerg(?:y|ies)\b/,
    /\banaflaksi\b|\banaphyla(?:xis|ctic)\b|\bepipen\b/,
  ],
  intolerance: [
    /\bintolerans(?:im|i var)\b/,
    /\b(?:laktoz|gluten)\s+(?:intoleransim|hassasiyetim|dokunuyor)\b/,
    /\bcolyak\s*(?:hastasiyim|hastaligim|im)\b/,
    /\b(?:i'?m|i am)\s+(?:\w+\s+)?intolerant\b/,
    /\bintolerant to\b/,
    /\b(?:i have|i'?ve got)\s+(?:\w+\s+)?(?:celiac|coeliac|intolerance)\b/,
    /\b(?:i'?m|i am)\s+(?:celiac|coeliac)\b/,
  ],
  injury: [
    /\b(?:dizim|belim|omzum|bilegim|boynum|kalcam|sirtim|dirsegim|ayak bilegim|el bilegim|bacagim|kolum)\s+(?:agriyor|cok agriyor|incindi|sakat|burkuldu|kirildi|kirik|zedelendi|ameliyatli)\b/,
    /\bsakat(?:landim|ligim)\b/,
    /\b(?:menisku[sş]|bel fitigi|boyun fitigi|fitigim|fitik var|capraz bag|kirik var|platin var)\b/,
    /\bameliyat (?:oldum|olacagim|gecirdim)\b/,
    /\bmy\s+(?:knee|back|lower back|shoulder|wrist|neck|hip|ankle|elbow|leg|arm)\s+(?:hurts|is hurting|is injured|is sore|is broken)\b/,
    /\bi\s+(?:injured|hurt|tore|broke|sprained|strained|dislocated)\s+my\b/,
    /\b(?:torn|herniated|slipped)\s+(?:acl|mcl|meniscus|disc|disk|rotator cuff)\b/,
    /\bi (?:had|have|just had)\s+(?:a\s+)?(?:knee|back|shoulder|hip|spine)?\s*surgery\b/,
  ],
  condition: [
    /\b(?:diyabetim|seker hastasiyim|seker hastaligim|insulin direncim|tip ?[12] diyabet)\b/,
    /\b(?:tansiyonum|yuksek tansiyonum|hipertansiyonum|tansiyon hastasiyim)\b/,
    /\b(?:astimim|astim hastasiyim|kalp hastasiyim|kalp rahatsizligim|ritim bozuklugum|epilepsim|sara hastasiyim)\b/,
    /\b(?:bobrek|karaciger|tiroid|tiroit)\s+(?:hastasiyim|hastaligim|rahatsizligim|yetmezligim)\b/,
    /\b(?:hashimoto|pcos|polikistik|gut hastasiyim|kolesterolum|reflum|ulserim|crohn|kolitim)\b/,
    /\b(?:i have|i'?ve got|i'?m|i am)\s+(?:type ?[12]\s+)?(?:diabetes|diabetic|asthma|asthmatic|epilepsy|epileptic|hypertension|high blood pressure|a heart condition|heart disease|kidney disease|pcos|hypothyroidism|hyperthyroidism|gout|crohn'?s|colitis)\b/,
  ],
  medication: [
    /\bilac (?:kullaniyorum|aliyorum|iciyorum)\b/,
    /\b(?:insulin|kan sulandirici|tansiyon ilaci|tiroid ilaci|antidepresan|steroid|kortizon)\s+(?:kullaniyorum|aliyorum|iciyorum)\b/,
    /\bi(?:'m| am)\s+on\s+(?:medication|insulin|blood thinners|antidepressants|steroids|metformin|warfarin)\b/,
    /\bi take\s+(?:medication|insulin|blood thinners|antidepressants|steroids|metformin|warfarin)\b/,
  ],
  pregnancy: [
    /\bhamile(?:yim|ligim)\b/,
    /\bemziriyorum\b/,
    /\b(?:i'?m|i am)\s+(?:\d+\s+(?:weeks|months)\s+)?pregnant\b/,
    /\b(?:i'?m|i am)\s+breastfeeding\b/,
  ],
  diet_restriction: [
    /\b(?:veganim|vejetaryenim|vejeteryanim|pesketaryenim)\b/,
    /\b(?:domuz eti|alkol|et|kirmizi et)\s+(?:yemem|yemiyorum|icmem|icmiyorum|kullanmiyorum)\b/,
    /\bsadece helal\b|\bhelal (?:yerim|besleniyorum)\b/,
    /\b(?:i'?m|i am)\s+(?:a\s+)?(?:vegan|vegetarian|pescatarian)\b/,
    /\bi (?:only eat|eat only)\s+(?:halal|kosher)\b/,
    /\bi (?:don'?t|do not|never)\s+eat\s+(?:pork|meat|beef|red meat)\b/,
    /\bi keep kosher\b/,
  ],
};

/** "alerjim yok", "no allergies", "not allergic": the user is saying the opposite. */
const NEGATION_RE =
  /\b(?:alerjim yok|hicbir alerjim|alerji(?:m)? de yok|intoleransim yok|hamile degilim|sakatligim yok|no allerg(?:y|ies)|not allergic|no injur(?:y|ies)|not pregnant|no (?:health )?(?:conditions?|issues?))\b/;

function clip(sentence: string): string {
  const flat = sentence.replace(/\s+/g, " ").trim();
  return flat.length <= SAFETY_FACT_MAX_CHARS
    ? flat
    : `${flat.slice(0, SAFETY_FACT_MAX_CHARS - 1).trim()}…`;
}

function sentences(message: string): string[] {
  return message
    .split(/(?<=[.!?\n])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 4);
}

/** Clauses of a folded sentence, split where a denial can start. */
function clausesOf(folded: string): string[] {
  return folded
    .split(/[,;:]|\s(?:ama|fakat|ancak|ve|but|however|and|although|though)\s/)
    .map((c) => c.trim())
    .filter((c) => c.length > 0);
}

/**
 * Safety facts in one user message, one per kind and sentence. Keeps the
 * user's own words (clipped) so a coach sees "I'm allergic to peanuts and
 * kiwi", not a bare keyword.
 */
export function extractSafetyFacts(message: string): SafetyFact[] {
  if (!message || message.trim().length < 6) return [];
  const facts: SafetyFact[] = [];
  const seen = new Set<string>();
  for (const sentence of sentences(message)) {
    // A denial counts only for its own clause: "Fıstığa alerjim var,
    // sakatlığım yok" still keeps the allergy.
    const clauses = clausesOf(foldChatMessage(sentence)).filter(
      (clause) => !NEGATION_RE.test(clause),
    );
    if (clauses.length === 0) continue;
    for (const kind of SAFETY_FACT_KINDS) {
      if (!clauses.some((clause) => PATTERNS[kind].some((re) => re.test(clause)))) continue;
      const value = clip(sentence);
      const key = `${kind}|${normalizeSafetyValue(value)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      facts.push({ kind, value });
    }
  }
  return facts;
}

/** Comparison key: same fact told twice is stored once. */
export function normalizeSafetyValue(value: string): string {
  return foldChatMessage(value).replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

/**
 * Keep a value on one line inside USER_CONTEXT. The state is split on ";" and
 * newlines, so a safety value that contained one used to lose its tail into
 * "general" state, which tier-0 turns and over-budget prompts drop.
 */
export function safetyValueForPrompt(value: string): string {
  return value.replace(/\s*[;\r\n]+\s*/g, ", ").replace(/\s+/g, " ").trim();
}

const PROMPT_LABEL: Record<SafetyFactKind, string> = {
  allergy: "allergies (told in chat)",
  intolerance: "intolerances (told in chat)",
  injury: "injuries/limitations (told in chat)",
  condition: "health_limitations (told in chat)",
  medication: "medications (told in chat)",
  pregnancy: "pregnancy (told in chat)",
  diet_restriction: "dietary_restrictions (told in chat)",
};

/**
 * USER_CONTEXT lines for stored + just-told facts. Every label matches the
 * safety pattern in safety-state.ts, so these lines survive casual turns and
 * budget trimming. Duplicates are dropped; newest first per kind.
 */
export function formatSafetyFactLines(facts: SafetyFact[]): string[] {
  const byKind = new Map<SafetyFactKind, string[]>();
  const seen = new Set<string>();
  const ordered = [...facts].sort((a, b) =>
    (b.createdAt ?? "\uffff").localeCompare(a.createdAt ?? "\uffff"),
  );
  for (const fact of ordered) {
    const value = safetyValueForPrompt(fact.value);
    if (!value) continue;
    const key = `${fact.kind}|${normalizeSafetyValue(value)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const list = byKind.get(fact.kind) ?? [];
    if (list.length >= PROMPT_FACTS_PER_KIND) continue;
    list.push(`"${value.replace(/"/g, "'")}"`);
    byKind.set(fact.kind, list);
  }
  const lines: string[] = [];
  for (const kind of SAFETY_FACT_KINDS) {
    const list = byKind.get(kind);
    if (list && list.length > 0) lines.push(`${PROMPT_LABEL[kind]}: ${list.join(", ")}`);
  }
  return lines;
}
