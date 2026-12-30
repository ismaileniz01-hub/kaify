import type { LangCode } from "@/lib/lang-context-types";
import type { TalkText } from "./talk";
import type { AdviceId, BreathId, CameraView, IssueId, JointId, MuscleId, TempoId, TrackingLevel } from "./types";

export type ExerciseText = {
  setup: string[];
  steps: string[];
  /** How a correct rep looks at both ends. */
  good: string;
  safety?: string;
  easier: string;
  harder: string;
};

export type IssueText = {
  what: string;
  why: string;
  /** Short enough to be spoken during a set. */
  cue: string;
};

export type UiTextId =
  | "setup" | "movement" | "good_rep" | "breathing" | "tempo" | "main_muscles" | "helper_muscles"
  | "mistakes" | "safety" | "easier" | "harder" | "rules" | "not_checked"
  | "cam_start" | "timer_start" | "cam_trial" | "cam_private" | "cam_download" | "start" | "finish" | "close"
  | "reps" | "time" | "clean_reps" | "sound_on" | "sound_off" | "switch_camera" | "loading" | "result" | "again"
  | "cam_red" | "rest" | "exact" | "exact_hint" | `angle_${JointId}` | "use_reps" | "no_issues" | "no_permission" | "no_camera" | "load_failed"
  | "set_of" | "next_set" | "next_exercise" | "finish_exercise" | "finish_workout" | "finish_anyway"
  | "begin_exercise" | "resume" | "swap" | "instead_of" | "by_hand" | "by_camera" | "set_done" | "start_now"
  | "more_rest" | "auto_next" | "weight" | "more" | "less" | "congrats" | "all_sets" | "sets" | "total_weight"
  | "best" | "improve" | "verdict_perfect" | "verdict_strong" | "verdict_good" | "verdict_started"
  | "verdict_perfect_why" | "verdict_strong_why" | "verdict_good_why" | "verdict_started_why" | "sending"
  | "sent" | "send_failed" | "retry" | "ask_alex" | "done" | "kept" | "from_here" | "alex_draft"
  | "cam_summary" | "any_place" | "replay_wrong" | "replay_best" | "replay_note" | "one_side"
  | "locked" | "gentle" | "firm" | "auto_translated";
export type RuleId = "warm_up" | "weight" | "range" | "pain" | "pressure";
export type StatusId = "step_back" | "too_dark" | "one_person" | "hold_still" | "begin" | "lost" | "fixed" | "last_two" | "target" | "move";

/** One file per language. Everything is found by id, so results need no text of their own. */
export type FormText = {
  ui: Record<UiTextId, string>;
  rules: Record<RuleId, string>;
  breath: Record<BreathId, string>;
  tempo: Record<TempoId, string>;
  view: Record<CameraView, string>;
  level: Record<TrackingLevel, string>;
  status: Record<StatusId, string>;
  advice: Record<AdviceId, string>;
  muscle: Record<MuscleId, string>;
  /** Encouragement; several lines each, so it does not repeat itself. */
  talk: TalkText;
  issues: Record<IssueId, IssueText>;
  /** Empty where only the live coach is translated; `loadFormText` then fills in the English guides. */
  exercises: Record<string, ExerciseText>;
};

type Loader = () => Promise<{ default: FormText }>;

/** Written guides and live coach. */
export const FULL_TEXT = ["tr", "en", "de", "fr", "es", "it", "ar"] as const;
/** The live coach is written by hand, the guides were translated by a machine and say so. */
export const MACHINE_GUIDES = [
  "pt", "ru", "zh-CN", "hi", "ja", "ko", "id", "nl", "pl", "uk", "ro", "fa", "ur", "vi", "sv", "da", "no", "fi", "hr", "bs", "sr", "sl", "cs", "sk", "hu", "el", "bg", "mk", "be", "kk", "az", "uz", "ms", "th", "bn", "he", "af", "sq", "lt", "lv", "et", "is", "lb", "mt", "yo",
] as const;
/** Every screen and voice line of the live coach; the written exercise guides stay English. */
export const LIVE_TEXT = [
  
  
] as const;

const LOADERS: Partial<Record<LangCode, Loader>> = {
  tr: () => import("./text/tr.json"),
  en: () => import("./text/en.json"),
  de: () => import("./text/de.json"),
  fr: () => import("./text/fr.json"),
  es: () => import("./text/es.json"),
  it: () => import("./text/it.json"),
  ar: () => import("./text/ar.json"),
  pt: () => import("./text/pt.json"),
  ru: () => import("./text/ru.json"),
  "zh-CN": () => import("./text/zh-CN.json"),
  hi: () => import("./text/hi.json"),
  ja: () => import("./text/ja.json"),
  ko: () => import("./text/ko.json"),
  id: () => import("./text/id.json"),
  nl: () => import("./text/nl.json"),
  pl: () => import("./text/pl.json"),
  uk: () => import("./text/uk.json"),
  sv: () => import("./text/sv.json"),
  ro: () => import("./text/ro.json"),
  cs: () => import("./text/cs.json"),
  da: () => import("./text/da.json"),
  no: () => import("./text/no.json"),
  hu: () => import("./text/hu.json"),
  fi: () => import("./text/fi.json"),
  el: () => import("./text/el.json"),
  bg: () => import("./text/bg.json"),
  az: () => import("./text/az.json"),
  vi: () => import("./text/vi.json"),
  th: () => import("./text/th.json"),
  ms: () => import("./text/ms.json"),
  fa: () => import("./text/fa.json"),
  he: () => import("./text/he.json"),
  hr: () => import("./text/hr.json"),
  sk: () => import("./text/sk.json"),
  sr: () => import("./text/sr.json"),
  sl: () => import("./text/sl.json"),
  lt: () => import("./text/lt.json"),
  lv: () => import("./text/lv.json"),
  et: () => import("./text/et.json"),
  sq: () => import("./text/sq.json"),
  mk: () => import("./text/mk.json"),
  be: () => import("./text/be.json"),
  bs: () => import("./text/bs.json"),
  is: () => import("./text/is.json"),
  af: () => import("./text/af.json"),
  mt: () => import("./text/mt.json"),
  lb: () => import("./text/lb.json"),
  kk: () => import("./text/kk.json"),
  uz: () => import("./text/uz.json"),
  ur: () => import("./text/ur.json"),
  bn: () => import("./text/bn.json"),
  yo: () => import("./text/yo.json"),
};

/** Regional variants read the guide of their base language. */
const SAME_AS: Partial<Record<LangCode, LangCode>> = { "es-mx": "es", "es-ar": "es" };

export function formTextLang(lang: LangCode): LangCode {
  const base = SAME_AS[lang] ?? lang;
  return LOADERS[base] ? base : "en";
}

/** Puts values into a line such as "Set {n}/{m}". */
export const fill = (line: string, values: Record<string, string | number>): string =>
  line.replace(/\{(\w+)\}/g, (whole, name: string) => String(values[name] ?? whole));

export type LoadedText = {
  lang: LangCode;
  /** Language of the written guides in `text.exercises`. */
  guideLang: LangCode;
  /** The guides were translated by a machine and nobody has read them yet. */
  isMachineGuide: boolean;
  text: FormText;
};

export async function loadFormText(lang: LangCode): Promise<LoadedText> {
  const found = formTextLang(lang);
  const load = async (code: LangCode) => (await (LOADERS[code] as Loader)()).default;
  const text = await load(found);
  if (Object.keys(text.exercises).length > 0) {
    return { lang: found, guideLang: found, isMachineGuide: (MACHINE_GUIDES as readonly string[]).includes(found), text };
  }
  const { exercises } = await load("en");
  return { lang: found, guideLang: "en", isMachineGuide: false, text: { ...text, exercises } };
}
