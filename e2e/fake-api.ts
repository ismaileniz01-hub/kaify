import type { Page } from "@playwright/test";

/**
 * A signed-in member without an account: every /api answer is given in the
 * browser, and writes are remembered so a test can ask what was sent.
 */
type Json = Record<string, unknown>;

const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();

const node = (used: number, limit: number) => ({
  used,
  limit,
  remaining: limit - used,
  percent: (used / limit) * 100,
  warning: null,
  resetsAt: inDays(4),
});

export type FakeWrite = { key: string; body: Json };

export type FakeApi = {
  writes: FakeWrite[];
  settings: Json;
  profile: Json;
  /** Answer these ("PATCH /api/settings") with a server error. */
  failing: Set<string>;
  /** Extra or replaced answers. */
  answers: Record<string, (body: Json) => unknown>;
};

export async function fakeSignedIn(page: Page, options: { lang?: string; admin?: boolean } = {}): Promise<FakeApi> {
  const api: FakeApi = {
    writes: [],
    failing: new Set(),
    profile: {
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
      locale: options.lang ?? "en",
      timezone: "UTC",
      role: options.admin ? "admin" : "user",
      onboardingStatus: "ACTIVE",
      tier: "pro",
      tierStartedAt: inDays(-50),
      billingCycle: "monthly",
      referralCode: "DENIZ7",
      teamChatUnlocked: true,
      healthNotes: { allergies: "", healthConditions: "Old knee injury", dislikedFoods: "" },
      trainingSetup: {
        trainingHistory: "1_3y",
        trainingDaysPerWeek: 4,
        activityLevel: "moderately_active",
        dietaryPreference: "omnivore",
      },
      createdAt: inDays(-90),
      updatedAt: inDays(-1),
    },
    settings: {
      workoutReminders: true,
      streakRiskReminders: true,
      waterReminder: true,
      notifyWeekly: true,
      notifyPraise: true,
      notifyCoachFirst: true,
      quietHoursStart: null,
      quietHoursEnd: null,
      dailyPushCap: 8,
      soundEffects: true,
      chatSounds: true,
      unitSystem: "metric",
      leaderboardOptOut: false,
      marketingEmails: false,
      primaryGoal: "lose_weight",
      goalsConfigured: true,
    },
    answers: {},
  };

  const session = () => ({
    profile: api.profile,
    gems: { balance: 1240, lifetimeEarned: 0, lifetimeSpent: 0 },
    streak: { currentStreak: 12, longestStreak: 20, freezieBalance: 2 },
    referral: { referralCode: "DENIZ7" },
    isAdmin: Boolean(options.admin),
  });

  const defaults: Record<string, (body: Json) => unknown> = {
    "GET /api/session": session,
    "GET /api/profile": () => api.profile,
    "PATCH /api/profile": (body) => {
      const { allergies, healthConditions, dislikedFoods, ...rest } = body;
      const notes = Object.fromEntries(
        Object.entries({ allergies, healthConditions, dislikedFoods }).filter(([, value]) => value !== undefined),
      );
      Object.assign(api.profile, rest, { healthNotes: { ...(api.profile.healthNotes as Json), ...notes } });
      return api.profile;
    },
    "GET /api/settings": () => api.settings,
    "PATCH /api/settings": (body) => Object.assign(api.settings, body),
    "GET /api/usage": () => ({
      tier: "pro",
      textTokens: node(410_000, 1_000_000),
      textWeek: node(85_000, 250_000),
      textDay: null,
      mayaPhoto: node(38, 90),
      leoPhoto: node(3, 10),
    }),
    "GET /api/consent": () => ({ termsPrivacy: true, aiHealth: true, photoAnalysis: true, pushNotifications: false }),
    "GET /api/session/devices": () => ({ available: false, devices: [] }),
  };

  await page.context().addCookies(
    ["127.0.0.1", "localhost"].map((domain) => ({
      name: "sb-ci-stub-auth-token",
      value: "x",
      domain,
      path: "/",
    })),
  );
  await page.addInitScript((lang) => {
    if (!localStorage.getItem("kaify-lang")) localStorage.setItem("kaify-lang", lang);
    localStorage.setItem("kaify.intro.v1", "1");
  }, options.lang ?? "en");

  await page.route(/\/api\//, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const key = `${request.method()} ${url.pathname.replace("/api/v1/", "/api/")}`;
    let body: Json = {};
    try {
      body = (request.postDataJSON() as Json | null) ?? {};
    } catch {
      // Beacons and uploads are not JSON.
    }
    if (request.method() !== "GET") api.writes.push({ key, body });
    const fail = (status: number, code: string) =>
      route.fulfill({ status, json: { success: false, error: { code, message: code } } });
    if (api.failing.has(key)) return fail(500, "INTERNAL_ERROR");
    const answer = api.answers[key] ?? defaults[key];
    if (answer) {
      const data = answer(body);
      if (data instanceof Error) return fail(403, data.message);
      return route.fulfill({ json: { success: true, data } });
    }
    return request.method() === "GET" ? fail(404, "NOT_FOUND") : route.fulfill({ json: { success: true, data: {} } });
  });

  return api;
}

/** The bodies sent to one endpoint, oldest first. */
export function sent(api: FakeApi, key: string): Json[] {
  return api.writes.filter((write) => write.key === key).map((write) => write.body);
}

export async function dismissCookies(page: Page): Promise<void> {
  await page
    .getByRole("dialog", { name: /cookie|çerez/i })
    .getByRole("button", { name: /reject|reddet/i })
    .click();
}
