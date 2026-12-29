import type { CoachId } from "../coaches";

type Row = { name: string; before?: string; now: string };

export type DemoScene = {
  id: "knee" | "pizza" | "photo" | "missed";
  /** The coach whose job it is; the other three hear it from this one. */
  lead: CoachId;
  others: CoachId[];
  /** What the answer comes with. Exercise names stay English in every language. */
  plan?: Row[];
  meal?: { kcal: number; protein: number; carbs: number; fat: number };
  scores?: { labelKey: string; before: number; now: number }[];
  minutes?: { nameKey?: string; name?: string; value: string | number }[];
};

export const DEMO_SCENES: DemoScene[] = [
  {
    id: "knee",
    lead: "alex",
    others: ["maya", "leo", "kai"],
    plan: [
      { name: "Glute Bridges", before: "Barbell Squat", now: "4 × 12" },
      { name: "Leg Curl", now: "3 × 12" },
    ],
  },
  {
    id: "pizza",
    lead: "maya",
    others: ["alex", "leo", "kai"],
    meal: { kcal: 570, protein: 24, carbs: 72, fat: 20 },
  },
  {
    id: "photo",
    lead: "leo",
    others: ["alex", "maya", "kai"],
    scores: [
      { labelKey: "exercise.back", before: 67, now: 71 },
      { labelKey: "exercise.legs", before: 65, now: 68 },
      { labelKey: "exercise.chest", before: 56, now: 58 },
    ],
  },
  {
    id: "missed",
    lead: "kai",
    others: ["alex", "maya", "leo"],
    minutes: [
      { nameKey: "site.demo.walk", value: 5 },
      { name: "Push-ups", value: "2 × 8" },
      { name: "Glute Bridges", value: "2 × 12" },
    ],
  },
];
