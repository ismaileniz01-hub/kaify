export type ContactId = "alex" | "maya" | "leo" | "kai";

export type CoachColor = {
  primary: string;
  primaryLight: string;
  secondary: string;
  text: string;
  ring: string;
  shadow: string;
};

export type Contact = {
  id: ContactId;
  name: string;
  /** English role for AI prompts / internal use */
  role: string;
  /** i18n key for UI */
  roleKey: string;
  avatar: string;
  /** English guest preview fallback */
  preview: string;
  /** i18n key for empty-inbox preview */
  previewKey: string;
  time: string;
  badge?: number;
  color: CoachColor;
};

export const CONTACTS: Record<ContactId, Contact> = {
  alex: {
    id: "alex",
    name: "Alex",
    role: "Fitness Coach",
    roleKey: "contact.alex.role",
    avatar: "/avatars/alex.webp",
    preview: "Ready when you are. What shall we train?",
    previewKey: "contact.alex.preview",
    time: "09:32",
    badge: 2,
    color: {
      primary: "#ef4444",
      primaryLight: "#fca5a5",
      secondary: "#dc2626",
      text: "#fef2f2",
      ring: "rgba(239,68,68,0.3)",
      shadow: "rgba(239,68,68,0.4)",
    },
  },
  maya: {
    id: "maya",
    name: "Maya",
    role: "Nutritionist",
    roleKey: "contact.maya.role",
    avatar: "/avatars/maya.webp",
    preview: "Send me a photo of your next meal",
    previewKey: "contact.maya.preview",
    time: "08:15",
    badge: 1,
    color: {
      primary: "#22c55e",
      primaryLight: "#86efac",
      secondary: "#16a34a",
      text: "#f0fdf4",
      ring: "rgba(34,197,94,0.3)",
      shadow: "rgba(34,197,94,0.4)",
    },
  },
  leo: {
    id: "leo",
    name: "Leo",
    role: "Body rater",
    roleKey: "contact.leo.role",
    avatar: "/avatars/leo.webp",
    preview: "Send me a photo and I'll look at your progress",
    previewKey: "contact.leo.preview",
    time: "Yesterday",
    color: {
      primary: "#3b82f6",
      primaryLight: "#93c5fd",
      secondary: "#2563eb",
      text: "#eff6ff",
      ring: "rgba(59,130,246,0.3)",
      shadow: "rgba(59,130,246,0.4)",
    },
  },
  kai: {
    id: "kai",
    name: "Kai",
    role: "Teammate",
    roleKey: "contact.kai.role",
    avatar: "/kai-mascot-v2.png",
    preview: "Hey! How are you feeling today?",
    previewKey: "contact.kai.preview",
    time: "14:04",
    color: {
      primary: "#a855f7",
      primaryLight: "#d8b4fe",
      secondary: "#7c3aed",
      text: "#faf5ff",
      ring: "rgba(168,85,247,0.3)",
      shadow: "rgba(168,85,247,0.4)",
    },
  },
};

export const CONTACT_LIST: ContactId[] = ["alex", "maya", "leo", "kai"];

type AnalysisCategory = {
  key: string;
  score: number;
  maxScore: number;
  color: string;
};

export type { AnalysisCategory };

type Exercise = {
  name: string;
  sets: number;
  reps: string;
  notes: string;
};

type WorkoutDay = {
  dayKey: string;
  focusKey: string;
  exercises: Exercise[];
};

export type WorkoutPlanData = {
  titleKey: string;
  durationKey: string;
  days: WorkoutDay[];
  tips: string[];
};

type MealItem = {
  name: string;
  calories: number;
};

export type MealPlanData = {
  totalCalories: number;
  targetCalories: number;
  macros: {
    protein: { current: number; target: number };
    carbs: { current: number; target: number };
    fat: { current: number; target: number };
  };
  meals: {
    labelKey: string;
    items: MealItem[];
  }[];
  tips: string[];
};

export type DailySummaryData = {
  greeting: string;
  workout: {
    completed: string;
    next: string;
    status: string;
  };
  nutrition: {
    calories: { current: number; target: number };
    protein: { current: number; target: number };
    highlight: string;
  };
  bodyScore: {
    score: number;
    focus: string;
  };
  motivation: string;
};

export function getContact(id: string): Contact | undefined {
  return CONTACTS[id as ContactId];
}