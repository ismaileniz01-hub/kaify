import type { LangCode } from "@/lib/lang-context-types";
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
  | "cam_red" | "rest" | "exact" | "exact_hint" | `angle_${JointId}` | "use_reps" | "no_issues" | "no_permission" | "no_camera" | "load_failed";
export type RuleId = "warm_up" | "weight" | "range" | "pain" | "pressure";
export type StatusId = "step_back" | "turn_side" | "turn_front" | "too_dark" | "one_person" | "hold_still" | "begin" | "lost" | "fixed" | "last_two" | "target";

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
  issues: Record<IssueId, IssueText>;
  exercises: Record<string, ExerciseText>;
};

type Loader = () => Promise<{ default: FormText }>;

/** Written by hand. All other languages are machine translated from English. */
export const HAND_WRITTEN = ["tr", "en", "de", "fr", "es", "it", "ar"] as const;

const LOADERS: Partial<Record<LangCode, Loader>> = {
  tr: () => import("./text/tr.json"),
  en: () => import("./text/en.json"),
  de: () => import("./text/de.json"),
  fr: () => import("./text/fr.json"),
  es: () => import("./text/es.json"),
  it: () => import("./text/it.json"),
  ar: () => import("./text/ar.json"),
};

/** Regional variants read the guide of their base language. */
const SAME_AS: Partial<Record<LangCode, LangCode>> = { "es-mx": "es", "es-ar": "es" };

export function formTextLang(lang: LangCode): LangCode {
  const base = SAME_AS[lang] ?? lang;
  return LOADERS[base] ? base : "en";
}

export async function loadFormText(lang: LangCode): Promise<{ lang: LangCode; text: FormText }> {
  const found = formTextLang(lang);
  const loader = LOADERS[found] as Loader;
  return { lang: found, text: (await loader()).default };
}
