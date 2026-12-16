import { over, reach, under } from "./issues";
import type { BreathId, Detection, IssueId, PatternMode, RepRule, SignalId, TempoId } from "./types";

export type Pattern = {
  mode: PatternMode;
  breath: BreathId;
  tempo: TempoId;
  rep?: RepRule;
  /** The pose counts as held while the signal stays inside this window. */
  hold?: { signal: SignalId; min: number; max: number };
  /** Replaces the default detection from issues.ts where this movement needs it. */
  detect?: Partial<Record<IssueId, Detection | null>>;
};

type More = { tempo?: TempoId; detect?: Pattern["detect"]; relative?: true; alternating?: true };

const reps = (
  breath: BreathId,
  signal: SignalId,
  start: number,
  turn: number,
  effort: RepRule["effort"],
  { tempo = "controlled", detect, ...flags }: More = {},
): Pattern => ({ mode: "reps", breath, tempo, rep: { signal, start, turn, effort, ...flags }, detect });

/** The height of both elbows in the picture, steadier than comparing two angles in space. */
const UNEVEN_RAISE = over("elbow_height_diff", "max", 0.25, { views: ["front", "back"] });

/**
 * Movement patterns. An exercise points to one pattern and inherits its rep
 * rule, breathing, tempo and detections. Angles are degrees, the rest ratios.
 */
export const PATTERNS = {
  // Push
  push_up: reps("push", "elbow", 160, 95, "toStart"),
  pike_push_up: reps("push", "elbow", 155, 90, "toStart"),
  dolphin: reps("push", "arm_raise", 165, 110, "toStart", { tempo: "slow", detect: { hips_drop: over("hip", "max", 140) } }),
  lying_press: reps("push", "elbow", 160, 85, "toStart"),
  floor_press: reps("push", "elbow", 160, 95, "toStart"),
  machine_press: reps("push", "elbow", 85, 160, "toTurn"),
  overhead_press: reps("push", "elbow", 75, 165, "toTurn", {
    detect: { bar_drifts: over("wrist_ahead_of_shoulder", "max", 0.3) },
  }),
  bench_dip: reps("push", "elbow", 160, 95, "toStart"),
  fly_lying: reps("effort", "wrist_spread", 0.6, 2.2, "toStart"),
  fly_standing: reps("effort", "wrist_spread", 2.2, 0.6, "toTurn"),

  // Pull
  vertical_pull: reps("pull", "elbow", 160, 70, "toTurn"),
  row: reps("pull", "elbow", 155, 85, "toTurn"),
  straight_arm_pull: reps("pull", "arm_raise", 140, 30, "toTurn"),
  face_pull: reps("pull", "elbow", 160, 80, "toTurn"),

  // Shoulders, arms and traps
  raise: reps("effort", "arm_raise", 15, 85, "toTurn", { detect: { uneven_arms: UNEVEN_RAISE } }),
  rear_raise: reps("effort", "wrist_spread", 0.8, 2.4, "toTurn"),
  upright_row: reps("effort", "elbow", 165, 80, "toTurn", {
    detect: { above_shoulder: over("elbow_height", "max", 0.08), uneven_arms: UNEVEN_RAISE },
  }),
  curl: reps("effort", "elbow", 160, 55, "toTurn"),
  pushdown: reps("push", "elbow", 75, 165, "toTurn"),
  extension: reps("effort", "elbow", 160, 90, "toStart"),
  kickback_arm: reps("effort", "elbow", 95, 165, "toTurn"),
  shrug: reps("effort", "ear_to_shoulder", 0, -0.08, "toTurn", { relative: true }),
  wrist: { mode: "timer", breath: "effort", tempo: "controlled" },

  // Legs and hips
  squat: reps("brace", "knee", 165, 90, "toStart"),
  jump_squat: reps("brace", "knee", 165, 105, "toStart", { tempo: "jump" }),
  leg_press: reps("push", "knee", 160, 90, "toStart"),
  lunge: reps("brace", "knee", 165, 95, "toStart", { detect: { chest_drops: over("torso_tilt", "max", 35) } }),
  side_lunge: reps("brace", "knee", 165, 110, "toStart"),
  leg_extension: reps("effort", "knee", 95, 165, "toTurn"),
  leg_curl: reps("effort", "knee", 165, 85, "toTurn"),
  hip_hinge: reps("brace", "hip", 170, 95, "toStart", { detect: { hips_not_open: reach("start") } }),
  floor_pull: reps("brace", "hip", 80, 170, "toTurn"),
  rack_pull: reps("brace", "hip", 115, 170, "toTurn"),
  bridge: reps("effort", "hip", 125, 172, "toTurn", { detect: { back_arches: over("bridge_line", "max", 0.07) } }),
  hip_thrust: reps("effort", "hip", 105, 172, "toTurn", { detect: { back_arches: over("bridge_line", "max", 0.07) } }),
  kickback_leg: reps("effort", "leg_tilt", 172, 150, "toTurn"),
  abduction: reps("effort", "knee_spread", 1, 2.4, "toTurn"),
  calf: reps("effort", "heel_lift", -0.1, 0.3, "toTurn", { relative: true }),
  back_extension: reps("effort", "hip", 170, 105, "toStart", {
    detect: { overextends_top: under("hip_line", "min", -0.06), hips_not_open: reach("start") },
  }),
  wall_sit: { mode: "hold", breath: "steady", tempo: "hold", hold: { signal: "knee", min: 80, max: 115 } },

  // Core
  plank: { mode: "hold", breath: "steady", tempo: "hold", hold: { signal: "hip_line", min: -0.08, max: 0.1 } },
  plank_jack: { mode: "steady", breath: "steady", tempo: "rhythm" },
  climber: reps("steady", "hip", 160, 80, "toTurn", {
    tempo: "rhythm",
    alternating: true,
    detect: { hips_high: over("hip_travel", "max", 0.2) },
  }),
  crunch: reps("effort", "torso_tilt", 88, 65, "toTurn"),
  cable_crunch: reps("effort", "shoulder_to_knee", 1.4, 0.8, "toTurn"),
  bicycle: reps("steady", "hip", 160, 75, "toTurn", { tempo: "slow", alternating: true }),
  sit_up: reps("effort", "hip", 130, 70, "toTurn"),
  leg_raise: reps("effort", "hip", 165, 95, "toTurn"),
  hanging_leg_raise: reps("effort", "hip", 170, 85, "toTurn"),
  flutter: { mode: "steady", breath: "steady", tempo: "rhythm" },
  dragon_flag: reps("steady", "leg_tilt", 25, 75, "toStart", { tempo: "slow" }),
  twist: reps("steady", "shoulder_width", 0, -0.25, "toTurn", { tempo: "slow", relative: true, alternating: true }),
  prone_lift: reps("effort", "shoulder_travel", 0, 0.12, "toTurn", { tempo: "slow", relative: true }),
  prone_sweep: reps("steady", "wrist_to_hip", 2, 0.5, "toTurn", { tempo: "slow" }),
  wall_walk: { mode: "steady", breath: "steady", tempo: "climb" },

  // Grip
  carry: { mode: "timer", breath: "steady", tempo: "walk" },
  pinch: { mode: "timer", breath: "steady", tempo: "hold" },
} satisfies Record<string, Pattern>;
