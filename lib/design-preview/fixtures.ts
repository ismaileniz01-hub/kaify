/**
 * Sample data for the local design preview (KAIFY_DESIGN_PREVIEW). Typed
 * against the real DTOs so a schema change breaks the build instead of the
 * preview. Plausible numbers for one person's week; nothing here reaches a
 * server.
 */
import { resolveTodayJob } from "@/lib/activation/today-job";
import { previewChats, previewInbox, previewTeam, type PreviewLang } from "./fixtures-chat";
import { resolveWeeklyReview } from "@/lib/activation/weekly-review";
import type { ProfileDTO, UsageStatusDTO } from "@/lib/types/domain.types";
import type { SessionDevicesDTO } from "@/lib/services/session-devices.service";
import type { SupportTicketDTO } from "@/lib/services/support.service";
import type { SessionBundleDTO } from "@/lib/services/session.service";
import type { HomeDTO } from "@/lib/services/home.service";
import { homeToday } from "@/lib/home/today";
// Only the preview user's language: the catalog of all 56 would add ~500 KB
// to the app shell, because the bundler cannot prove this module unused.
import trQuotes from "@/lib/motivation-quotes/tr.json";
import type {
  AnalyticsBundleDTO,
  AnalyticsDailyDTO,
  CalorieDayDTO,
} from "@/lib/services/analytics.service";

function isoDay(offset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return d.toISOString().slice(0, 10);
}

const NOW = new Date().toISOString();

export const PREVIEW_PROFILE: ProfileDTO = {
  id: "00000000-0000-4000-8000-000000000001",
  displayName: "Deniz",
  avatarUrl: null,
  gender: "female",
  heightCm: 171,
  weightKg: 66.4,
  experienceLevel: "intermediate",
  equipmentAccess: "gym",
  isNatural: true,
  bio: null,
  countryCode: "TR",
  cityName: "İzmir",
  locale: "tr",
  timezone: "Europe/Istanbul",
  role: "user",
  onboardingStatus: "ACTIVE",
  tier: "pro",
  tierStartedAt: NOW,
  billingCycle: "monthly",
  referralCode: "DENIZ7",
  referredByCode: null,
  healthNotes: { allergies: "Fıstık", healthConditions: "Sol dizde eski sakatlık", dislikedFoods: "" },
  trainingSetup: {
    trainingHistory: "1_3y",
    trainingDaysPerWeek: 4,
    activityLevel: "moderately_active",
    dietaryPreference: "omnivore",
  },
  createdAt: NOW,
  updatedAt: NOW,
};

/** Seven days, oldest first: a real-looking week with one rest day and one over-goal day. */
type FixtureDay = Pick<CalorieDayDTO, "caloriesConsumed" | "caloriesBurned" | "foodLogged" | "workoutsCompleted">;

const WEEK: FixtureDay[] = [
  { caloriesConsumed: 1840, caloriesBurned: 410, foodLogged: true, workoutsCompleted: 1 },
  { caloriesConsumed: 2010, caloriesBurned: 0, foodLogged: true, workoutsCompleted: 0 },
  { caloriesConsumed: 1765, caloriesBurned: 520, foodLogged: true, workoutsCompleted: 1 },
  { caloriesConsumed: 2290, caloriesBurned: 180, foodLogged: true, workoutsCompleted: 0 },
  { caloriesConsumed: 1920, caloriesBurned: 465, foodLogged: true, workoutsCompleted: 1 },
  { caloriesConsumed: 1680, caloriesBurned: 0, foodLogged: false, workoutsCompleted: 0 },
  { caloriesConsumed: 1395, caloriesBurned: 330, foodLogged: true, workoutsCompleted: 1 },
];

const CALORIE_GOAL = 1950;
const MAINTENANCE = 2250;
const WATER_GOAL = 2.5;

/** Water and macros that follow the day's calories, so the totals look real. */
function dayExtras(consumed: number, logged: boolean, i: number) {
  if (!logged) return { waterLiters: 0.75, waterGoalLiters: WATER_GOAL, proteinG: 0, carbsG: 0, fatG: 0 };
  return {
    waterLiters: Math.round((1.6 + ((i * 7) % 11) / 10) * 4) / 4,
    waterGoalLiters: WATER_GOAL,
    proteinG: Math.round((consumed * 0.27) / 4),
    carbsG: Math.round((consumed * 0.45) / 4),
    fatG: Math.round((consumed * 0.28) / 9),
  };
}

/** Sixty days of steps, oldest first, ending with the week below. */
const STEPS = Array.from({ length: 60 }, (_, i) =>
  i >= 53
    ? [6120, 9840, 5230, 11280, 8015, 3460, 7412][i - 53]
    : Math.round(7600 + Math.sin(i * 0.7) * 2600 + Math.cos(i * 1.9) * 1300),
);

export const PREVIEW_TODAY: AnalyticsDailyDTO = {
  entryDate: isoDay(0),
  weightKg: 66.4,
  caloriesConsumed: 1395,
  caloriesBurned: 330,
  maintenanceCalories: MAINTENANCE,
  calorieGoal: CALORIE_GOAL,
  workoutsCompleted: 1,
  workoutsTarget: 4,
  waterLiters: 1.75,
  waterGoalLiters: 2.5,
  steps: 7412,
  proteinG: 96,
  carbsG: 142,
  fatG: 41,
  proteinGoalG: 130,
  carbsGoalG: 210,
  fatGoalG: 62,
};

export const PREVIEW_ANALYTICS: AnalyticsBundleDTO = {
  today: PREVIEW_TODAY,
  weeklySteps: STEPS.map((steps, i) => ({ date: isoDay(i - 59), steps })),
  calorieHistory: WEEK.map((day, i) => ({
    ...day,
    ...(i === 6
      ? { waterLiters: 1.75, waterGoalLiters: WATER_GOAL, proteinG: 96, carbsG: 142, fatG: 41 }
      : dayExtras(day.caloriesConsumed, day.foodLogged, i + 53)),
    date: isoDay(i - 6),
    calorieGoal: CALORIE_GOAL,
    maintenanceCalories: MAINTENANCE,
  })),
  monthHistory: Array.from({ length: 60 }, (_, i) => {
    const offset = i - 59;
    const week = offset >= -6 ? WEEK[offset + 6] : null;
    const consumed = week?.caloriesConsumed ?? Math.round(1950 + Math.sin(i * 0.9) * 230 + Math.cos(i * 2.3) * 120);
    const logged = week?.foodLogged ?? i % 9 !== 4;
    return {
      ...(offset === 0
        ? { waterLiters: 1.75, waterGoalLiters: WATER_GOAL, proteinG: 96, carbsG: 142, fatG: 41 }
        : dayExtras(consumed, logged, i)),
      date: isoDay(offset),
      caloriesConsumed: consumed,
      caloriesBurned: week?.caloriesBurned ?? (i % 3 === 0 ? 0 : 280 + ((i * 53) % 260)),
      calorieGoal: CALORIE_GOAL,
      maintenanceCalories: MAINTENANCE,
      foodLogged: logged,
      workoutsCompleted: week?.workoutsCompleted ?? (i % 3 === 0 ? 0 : 1),
    };
  }),
  weightTrendKg: -0.6,
  weeklyScore: {
    foodScore: 78,
    bodyScore: 64,
    combinedScore: 72,
    foodDaysLogged: 6,
    bodyScansCount: 1,
    weeklyGoalPercent: 75,
  },
  weekWorkoutsCompleted: 4,
};

const STREAK = 23;

export const PREVIEW_HOME: HomeDTO = {
  displayName: PREVIEW_PROFILE.displayName,
  motivation: trQuotes[Math.floor(Date.now() / 86_400_000) % trQuotes.length] ?? "",
  dailyTip: "",
  kaiFoodInsight: null,
  stats: { steps: PREVIEW_TODAY.steps, streak: STREAK, goalPercent: 72 },
  today: homeToday(PREVIEW_TODAY),
  kaiLevel: 3,
  todayJob: resolveTodayJob({
    checkedInToday: true,
    goalsConfigured: true,
    mealLogged: true,
    workoutLogged: true,
    calorieShare: PREVIEW_TODAY.caloriesConsumed / PREVIEW_TODAY.calorieGoal,
  }),
  weeklyReview: resolveWeeklyReview({
    workouts: 4,
    meals: 17,
    waterDays: 5,
    streak: STREAK,
    workoutsTarget: 4,
  }),
  firstTask: { checkInDone: true, goalsDone: true, chatDone: true },
  goals: {
    configured: true,
    primaryGoal: "recomposition",
    calorieGoal: CALORIE_GOAL,
    workoutsTarget: 4,
    waterGoalLiters: 2.5,
  },
};

export const PREVIEW_SESSION: SessionBundleDTO = {
  profile: PREVIEW_PROFILE,
  isAdmin: false,
  gems: { balance: 1240, totalEarned: 3860, totalSpent: 2620 },
  streak: {
    currentStreak: STREAK,
    longestStreak: 41,
    freezieBalance: 2,
    lastCheckInDate: isoDay(0),
    kaiUnlockedLevel: 3,
  },
  referral: { referralCode: PREVIEW_PROFILE.referralCode },
  home: PREVIEW_HOME,
  kai: { unlockedLevel: 3, activeAura: "none", ownedEffectIds: [] },
};

/** GET responses by path (query string ignored). Screens add theirs as they are redesigned. */
const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();

const usageNode = (used: number, limit: number, days: number) => ({
  used,
  limit,
  remaining: limit - used,
  percent: (used / limit) * 100,
  warning: null,
  resetsAt: new Date(Date.now() + days * 86_400_000).toISOString(),
});

/** The Pro plan's allowances: 25M tokens a month, 3 meal photos a day, 2 body photos a week. */
const PREVIEW_USAGE: UsageStatusDTO = {
  tier: "pro",
  textWeek: usageNode(2_100_000, 6_250_000, 3),
  textTokens: usageNode(9_400_000, 25_000_000, 17),
  textDay: null,
  mayaPhoto: usageNode(1, 3, 1),
  leoPhoto: usageNode(1, 2, 3),
};

const PREVIEW_DEVICES: SessionDevicesDTO = {
  available: true,
  devices: [
    { id: "00000000-0000-4000-8000-0000000000a1", label: "iPhone · Kaify", kind: "phone", current: true, lastSeenAt: NOW },
    { id: "00000000-0000-4000-8000-0000000000a2", label: "Windows · Chrome", kind: "computer", current: false, lastSeenAt: hoursAgo(26) },
  ],
};

const PREVIEW_SUPPORT: SupportTicketDTO = {
  id: "00000000-0000-4000-8000-0000000000b1",
  subject: "Support request",
  status: "open",
  updatedAt: hoursAgo(2),
  messages: [
    { id: "s1", sender: "user", body: "Merhaba, faturamı nereden indirebilirim?", createdAt: hoursAgo(5) },
    { id: "s2", sender: "admin", body: "Merhaba Deniz! Ayarlar > Üyelik sayfasının altında tüm faturaların var.", createdAt: hoursAgo(2) },
  ],
};

const PREVIEW_GET: Record<string, unknown> = {
  "/api/session": PREVIEW_SESSION,
  "/api/profile": PREVIEW_PROFILE,
  "/api/home": PREVIEW_HOME,
  "/api/analytics": PREVIEW_ANALYTICS,
  "/api/gems": PREVIEW_SESSION.gems,
  "/api/kai": PREVIEW_SESSION.kai,
  "/api/market": { items: [], activeAura: "none", ownedIds: ["blue"], ownedIcons: ["alex"] },
  "/api/market/chest": {
    canClaim: false,
    nextClaimAt: new Date(Date.now() + 5 * 3_600_000).toISOString(),
    utcDate: isoDay(0),
  },
  "/api/settings": {
    workoutReminders: true,
    streakRiskReminders: true,
    waterReminder: true,
    notifyWeekly: true,
    notifyPraise: true,
    notifyCoachFirst: true,
    quietHoursStart: 23,
    quietHoursEnd: 8,
    dailyPushCap: 8,
    soundEffects: true,
    chatSounds: true,
    unitSystem: "metric",
    leaderboardOptOut: false,
    marketingEmails: false,
    primaryGoal: "lose_weight",
    goalsConfigured: true,
  },
  "/api/usage": PREVIEW_USAGE,
  "/api/consent": { termsPrivacy: true, aiHealth: true, photoAnalysis: true, pushNotifications: false },
  "/api/session/devices": PREVIEW_DEVICES,
  "/api/support": PREVIEW_SUPPORT,
  "/api/leaderboard/country": {
    leaderboard: [
      ["de", 18_420, 612],
      ["us", 16_905, 588],
      ["gb", 12_310, 401],
      ["tr", 11_874, 377],
      ["fr", 9_102, 310],
      ["nl", 7_455, 221],
      ["br", 6_980, 254],
      ["es", 5_210, 188],
      ["it", 4_870, 170],
      ["pl", 3_115, 102],
    ].map(([code, totalStreak, userCount], i) => ({
      rank: i + 1,
      countryCode: code,
      flagCode: code,
      totalStreak,
      userCount,
      avgStreak: Math.round(Number(totalStreak) / Number(userCount)),
    })),
  },
  "/api/workout/plan": {
    plan: {
      id: "preview-plan",
      templateSlug: "gym-full-3",
      titleKey: "workout.template.gym_full",
      place: "gym",
      version: 1,
      status: "active",
      today: [
        ["library.ex.gym.bench_press", "upper", 3, 8, 60],
        ["library.ex.gym.overhead_press", "upper", 3, 8, 35],
        ["library.ex.gym.triceps_pushdown", "upper", 3, 10, 25],
      ].map(([exerciseKey, movement, targetSets, targetReps, loadKg], sortOrder) => ({
        exerciseKey,
        movement,
        targetSets,
        targetReps,
        loadKg,
        dayIndex: 0,
        sortOrder,
        labelKey: "workout.day.push",
        substitutes: sortOrder === 0 ? ["library.ex.gym.incline_bench_press"] : [],
      })),
      templates: [{ slug: "home-full-3", titleKey: "workout.template.home_full", place: "home" }],
      available: true,
    },
  },
};

/** One plain English line, so the picture of the English home screen has no Turkish in it. */
const EN_MOTIVATION = "Small steps count when you take them every day.";

/**
 * The samples in the reader's language. Two switches in localStorage show the
 * other states: `kaify-preview-tier` (a plan's name) and `kaify-preview-team`
 * ("empty" or "open").
 */
export function previewGet(lang: PreviewLang, tier: string | null, team: string | null): Record<string, unknown> {
  const profile = {
    ...PREVIEW_PROFILE,
    locale: lang,
    tier: (tier ?? PREVIEW_PROFILE.tier) as ProfileDTO["tier"],
    healthNotes:
      lang === "tr"
        ? PREVIEW_PROFILE.healthNotes
        : { allergies: "Peanuts", healthConditions: "Old injury, left knee", dislikedFoods: "" },
  };
  const home = lang === "tr" ? PREVIEW_HOME : { ...PREVIEW_HOME, motivation: EN_MOTIVATION };
  return {
    ...PREVIEW_GET,
    "/api/profile": profile,
    "/api/home": home,
    "/api/session": { ...PREVIEW_SESSION, profile, home },
    "/api/messages": previewInbox(lang),
    "/api/chat/team": previewTeam(lang, team),
    ...Object.fromEntries(Object.entries(previewChats(lang)).map(([id, rows]) => [`/api/chat/${id}`, rows])),
  };
}
