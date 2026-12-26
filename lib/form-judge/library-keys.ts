import type { MoveId } from "./moves";

/** Each movement in the exercise library: its first pose and its film are kept there. */
export const LIBRARY_KEYS: Record<MoveId, string> = {
  squat: "gym.barbell_squat", curl: "gym.barbell_curl", press: "gym.dumbbell_shoulder_press", pushup: "home.push_ups",
  rdl: "gym.romanian_deadlift", lunge: "gym.lunge", row: "gym.bent_over_row", raise: "gym.lateral_raise", lat: "gym.lat_pulldown",
  bench: "gym.bench_press", bridge: "home.glute_bridges", thrust: "gym.hip_thrust", pullup: "gym.pull_up", pushdown: "gym.triceps_pushdown",
  deadlift: "gym.deadlift", frontraise: "home.front_raise", upright: "gym.upright_row", situp: "gym.decline_sit_up",
  ohext: "gym.overhead_triceps_extension", legraise: "home.leg_raises", hangraise: "gym.hanging_leg_raise", sidelunge: "home.side_lunges",
  fly: "gym.cable_chest_fly", legext: "gym.leg_extension", legcurl: "gym.leg_curl", legpress: "gym.leg_press",
  abduct: "gym.hip_abduction_machine", seatrow: "gym.seated_cable_row", invrow: "home.inverted_rows", chestpress: "gym.chest_press_machine",
  dips: "home.triceps_dips", trikick: "gym.dumbbell_kickbacks", skull: "gym.skull_crusher", reardelt: "gym.rear_delt_fly", preacher: "gym.preacher_curl",
};
