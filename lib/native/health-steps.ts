"use client";

import { apiDelete, apiPost } from "@/lib/api/client";
import { notifyAnalyticsUpdated } from "@/lib/analytics-client-cache";
import {
  aggregatedBucketSteps,
  largestSourcePerDay,
  localDateKeyFromIso,
  localDayWindows,
  type LocalDayWindow,
} from "@/lib/health/aggregate-samples";
import { getNativePlatform, isNativePlatform } from "@/lib/native/platform";

/**
 * Step sync with Apple Health (iOS) and Health Connect (Android).
 *
 * - The permission sheet opens only from the Connect tap, never on launch.
 * - Once the user grants access the device stays connected until they tap
 *   Disconnect, or Android reports that the permission was turned off.
 * - Each local day is read on its own from the platform's de-duplicated
 *   statistics, so an iPhone and a Watch never add up and a DST day is cut at
 *   the real midnight.
 * - The open app syncs on launch, on return to the foreground and every 15
 *   minutes. The native KaifyHealthSync plugin keeps syncing in the background
 *   (HealthKit background delivery, Android WorkManager) with a device token.
 */

const CONNECTED_KEY = "kaify:health-steps-connected";
const BACKGROUND_KEY = "kaify:health-steps-background-at";
const LAST_SYNC_KEY = "kaify:health-steps-last-sync";
export const HEALTH_STEPS_SYNCED_EVENT = "kaify:health-steps-synced";
export const FOREGROUND_SYNC_INTERVAL_MS = 15 * 60 * 1000;
/** Launch, the welcome page and the analytics page all ask at once. */
const MIN_SYNC_GAP_MS = 30 * 1000;
const HEALTH_CALL_MS = 12_000;
/** The Health sheet waits on the person, so it gets far longer than a read. */
export const PERMISSION_SHEET_MS = 120_000;
/** A new background token is fetched at most once a week per device. */
const BACKGROUND_REFRESH_MS = 7 * 24 * 60 * 60 * 1000;

export type HealthStepsStatus =
  | "web"
  | "unavailable"
  | "needs_install"
  | "denied"
  | "connected"
  | "disconnected";

export type StepSyncResult = {
  /** Days written to the server. */
  days: number;
  todaySteps: number;
};

export class StepSyncError extends Error {
  constructor(readonly reason: "read_failed" | "save_failed") {
    super(reason);
    this.name = "StepSyncError";
  }
}

// ---------------------------------------------------------------------------
// Local flags
// ---------------------------------------------------------------------------

function storage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

function writeConnectedFlag(connected: boolean): void {
  const s = storage();
  if (!s) return;
  if (connected) s.setItem(CONNECTED_KEY, "1");
  else s.removeItem(CONNECTED_KEY);
}

export function isHealthStepsConnected(): boolean {
  return storage()?.getItem(CONNECTED_KEY) === "1";
}

export function lastStepSyncAt(): number | null {
  const raw = storage()?.getItem(LAST_SYNC_KEY);
  const value = raw ? Number(raw) : NaN;
  return Number.isFinite(value) ? value : null;
}

// ---------------------------------------------------------------------------
// Plugins
// ---------------------------------------------------------------------------

async function loadHealthPlugin() {
  const { Health } = await import("@capgo/capacitor-health");
  return Health;
}

type HealthPlugin = Awaited<ReturnType<typeof loadHealthPlugin>>;

let healthPluginPromise: Promise<HealthPlugin> | null = null;
let healthPluginSync: HealthPlugin | null = null;
let pendingAuthorization: Promise<unknown> | null = null;

function loadHealthPluginCached() {
  healthPluginPromise ??= loadHealthPlugin().then((plugin) => {
    healthPluginSync = plugin;
    return plugin;
  });
  return healthPluginPromise;
}

type PermissionState = { steps: boolean; history: boolean; background: boolean };

/** Native bridge in ios/App/App and android/app (KaifyHealthSync). */
type KaifyHealthSyncPlugin = {
  /** Android: one Health Connect sheet for steps, history and background reads. */
  requestStepPermissions(): Promise<PermissionState>;
  /** Android: which of those are granted now. */
  permissionStatus(): Promise<PermissionState>;
  configure(options: { token: string }): Promise<{ background: boolean }>;
  disable(): Promise<void>;
  status(): Promise<{ configured: boolean; background: boolean }>;
  /** Android: Health Connect permissions; iOS: the Health app. */
  openSettings(): Promise<void>;
  /** Android: Health Connect in Google Play. */
  openInstall(): Promise<void>;
};

let kaifySyncPromise: Promise<KaifyHealthSyncPlugin | null> | null = null;

/** Null on builds without the native plugin (store builds before Dec 22). */
function loadKaifyHealthSync(): Promise<KaifyHealthSyncPlugin | null> {
  kaifySyncPromise ??= (async () => {
    try {
      const { Capacitor, registerPlugin } = await import("@capacitor/core");
      if (!Capacitor.isNativePlatform()) return null;
      if (!Capacitor.isPluginAvailable("KaifyHealthSync")) return null;
      return registerPlugin<KaifyHealthSyncPlugin>("KaifyHealthSync");
    } catch {
      return null;
    }
  })();
  return kaifySyncPromise;
}

const STEP_READ = {
  read: ["steps"] as ["steps"],
  write: [] as [],
  requestHistoryAccess: true,
};

function looksLikeAndroid(): boolean {
  return typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent);
}

/** Call inside the click, before any await, so iOS still presents the Health sheet. */
export function requestStepAccessNow(): void {
  const Health = healthPluginSync;
  if (!Health || pendingAuthorization || looksLikeAndroid()) return;
  pendingAuthorization = Health.requestAuthorization(STEP_READ);
}

/** Warm the native bridge so Connect does not spend the tap on a dynamic import. */
export function preloadHealthPlugin(): void {
  void loadHealthPluginCached().catch(() => {
    healthPluginPromise = null;
  });
}

/**
 * `true` granted, `false` denied, `null` not known.
 * Health Connect reports grants exactly. HealthKit never says whether reading
 * was allowed (Apple hides it), so on iOS this only means "asked".
 */
export function interpretStepAuthorization(
  auth: { readAuthorized?: readonly string[] | null; readDenied?: readonly string[] | null },
): boolean | null {
  if (auth.readDenied?.includes("steps") === true) return false;
  if (auth.readAuthorized?.includes("steps") === true) return true;
  return null;
}

/** Plugin sheets and reads must settle. A hung native call must not freeze Connect. */
function settleWithin<T>(promise: Promise<T>, ms: number): Promise<T | undefined> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(undefined), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      () => {
        clearTimeout(timer);
        resolve(undefined);
      },
    );
  });
}

type Availability = { available: boolean; reason?: string };

async function availability(Health: HealthPlugin): Promise<Availability | undefined> {
  return settleWithin(Health.isAvailable() as Promise<Availability>, 3_000);
}

/** Android without Health Connect, or with an old one, can install it from Play. */
export function availabilityStatus(
  platform: "ios" | "android",
  result: Availability | undefined,
): "ok" | "unavailable" | "needs_install" | "unknown" {
  if (!result) return "unknown";
  if (result.available) return "ok";
  if (platform === "android") return "needs_install";
  return "unavailable";
}

async function androidStepsGranted(): Promise<boolean | null> {
  const sync = await loadKaifyHealthSync();
  if (sync) {
    const status = await settleWithin(sync.permissionStatus(), HEALTH_CALL_MS);
    if (status) return status.steps;
  }
  const Health = await settleWithin(loadHealthPluginCached(), 4_000);
  if (!Health) return null;
  const auth = await settleWithin(Health.checkAuthorization({ read: ["steps"] }), HEALTH_CALL_MS);
  return auth ? interpretStepAuthorization(auth) : null;
}

// ---------------------------------------------------------------------------
// Status, connect, disconnect
// ---------------------------------------------------------------------------

export async function getHealthStepsStatus(): Promise<HealthStepsStatus> {
  if (!(await settleWithin(isNativePlatform(), 2_000))) return "web";
  const platform = await getNativePlatform();
  if (platform === "web") return "web";
  const Health = await settleWithin(loadHealthPluginCached(), 4_000);
  if (!Health) return isHealthStepsConnected() ? "connected" : "unavailable";
  const avail = availabilityStatus(platform, await availability(Health));
  if (avail === "unavailable" || avail === "needs_install") return avail;
  if (!isHealthStepsConnected()) return "disconnected";
  if (platform === "android") {
    // The user can turn the permission off in Health Connect at any time.
    if ((await androidStepsGranted()) === false) return "denied";
  }
  return "connected";
}

/**
 * Connect from the button. Resolves within PERMISSION_SHEET_MS whatever the
 * native side does, so the button can never stay disabled.
 */
export async function connectHealthSteps(): Promise<HealthStepsStatus> {
  if (!(await settleWithin(isNativePlatform(), 2_000))) return "web";
  const platform = await getNativePlatform();
  if (platform === "web") return "web";
  const Health = await settleWithin(loadHealthPluginCached(), 4_000);
  if (!Health) return "unavailable";

  if (platform === "ios") {
    // Ask on the tap. Waiting for isAvailable first drops the user gesture and
    // the Health sheet never opens.
    pendingAuthorization ??= Health.requestAuthorization(STEP_READ);
    const [sheet, avail] = await Promise.all([
      settleWithin(pendingAuthorization, PERMISSION_SHEET_MS).finally(() => {
        pendingAuthorization = null;
      }),
      availability(Health),
    ]);
    if (avail && !avail.available) {
      writeConnectedFlag(false);
      return "unavailable";
    }
    if (sheet === undefined) {
      // The sheet failed to open or the call hung; nothing was granted.
      return isHealthStepsConnected() ? "connected" : "disconnected";
    }
    // Apple never says whether reading was allowed. After the sheet the
    // device counts as connected; a refusal simply reads zero steps.
    writeConnectedFlag(true);
    void enableBackgroundSync("ios", { force: true });
    return "connected";
  }

  // Android
  const avail = availabilityStatus("android", await availability(Health));
  if (avail === "needs_install") return "needs_install";

  const sync = await loadKaifyHealthSync();
  let granted: boolean | null = null;
  if (sync) {
    const result = await settleWithin(sync.requestStepPermissions(), PERMISSION_SHEET_MS);
    granted = result ? result.steps : null;
  } else {
    // Older store build without the native plugin: foreground reads only.
    const result = await settleWithin(Health.requestAuthorization(STEP_READ), PERMISSION_SHEET_MS);
    granted = result ? interpretStepAuthorization(result) : null;
  }
  if (granted === null) granted = await androidStepsGranted();
  if (granted === true) {
    writeConnectedFlag(true);
    void enableBackgroundSync("android", { force: true });
    return "connected";
  }
  if (granted === false) {
    writeConnectedFlag(false);
    return "denied";
  }
  return isHealthStepsConnected() ? "connected" : "disconnected";
}

export async function disconnectHealthSteps(): Promise<HealthStepsStatus> {
  writeConnectedFlag(false);
  storage()?.removeItem(BACKGROUND_KEY);
  storage()?.removeItem(LAST_SYNC_KEY);
  const sync = await loadKaifyHealthSync();
  if (sync) await settleWithin(sync.disable(), 4_000);
  await settleWithin(apiDelete("/api/health/sync-token"), HEALTH_CALL_MS);
  return "disconnected";
}

/** Health Connect permissions (Android) or the Health app (iOS). */
export async function openHealthSettings(): Promise<boolean> {
  const sync = await loadKaifyHealthSync();
  if (sync && (await settleWithin(sync.openSettings().then(() => true), 4_000))) return true;
  const Health = await settleWithin(loadHealthPluginCached(), 4_000);
  if (!Health) return false;
  return Boolean(
    await settleWithin(Health.openHealthConnectSettings().then(() => true), 4_000),
  );
}

const HEALTH_CONNECT_PLAY_URL =
  "https://play.google.com/store/apps/details?id=com.google.android.apps.healthdata";

export async function openHealthConnectInstall(): Promise<void> {
  const sync = await loadKaifyHealthSync();
  if (sync && (await settleWithin(sync.openInstall().then(() => true), 4_000))) return;
  try {
    const { Browser } = await import("@capacitor/browser");
    await Browser.open({ url: HEALTH_CONNECT_PLAY_URL });
  } catch {
    window.open(HEALTH_CONNECT_PLAY_URL, "_blank", "noopener");
  }
}

// ---------------------------------------------------------------------------
// Background sync (native)
// ---------------------------------------------------------------------------

let backgroundInFlight: Promise<boolean> | null = null;

/**
 * Give the native side a device token so it can upload steps while the app is
 * closed. Runs after Connect, and again weekly or when the native side lost
 * its token (reinstall, sign-out).
 */
export function enableBackgroundSync(
  platform: "ios" | "android",
  options: { force?: boolean } = {},
): Promise<boolean> {
  if (backgroundInFlight) return backgroundInFlight;
  backgroundInFlight = (async () => {
    const sync = await loadKaifyHealthSync();
    if (!sync) return false;
    const status = await settleWithin(sync.status(), 4_000);
    const lastAt = Number(storage()?.getItem(BACKGROUND_KEY) ?? 0);
    const fresh = Date.now() - lastAt < BACKGROUND_REFRESH_MS;
    if (!options.force && status?.configured && fresh) return status.background;
    try {
      const { token } = await apiPost<{ token: string }>("/api/health/sync-token", { platform });
      const result = await settleWithin(sync.configure({ token }), 6_000);
      storage()?.setItem(BACKGROUND_KEY, String(Date.now()));
      return Boolean(result?.background);
    } catch {
      return false;
    }
  })().finally(() => {
    backgroundInFlight = null;
  });
  return backgroundInFlight;
}

// ---------------------------------------------------------------------------
// Reading and saving
// ---------------------------------------------------------------------------

type DayRead = { date: string; steps: number | null };

async function readDayAggregated(Health: HealthPlugin, day: LocalDayWindow): Promise<DayRead> {
  try {
    const result = await settleWithin(
      Health.queryAggregated({
        dataType: "steps",
        startDate: day.startIso,
        endDate: day.endIso,
        bucket: "day",
        aggregation: "sum",
      }),
      HEALTH_CALL_MS,
    );
    return { date: day.date, steps: aggregatedBucketSteps(result?.samples) };
  } catch {
    return { date: day.date, steps: null };
  }
}

/** Raw samples, used only for days whose statistics read failed. */
async function readRawFallback(
  Health: HealthPlugin,
  days: LocalDayWindow[],
  timeZone: string,
): Promise<Map<string, number>> {
  if (days.length === 0) return new Map();
  try {
    const result = await settleWithin(
      Health.readSamples({
        dataType: "steps",
        startDate: days[0]!.startIso,
        endDate: days[days.length - 1]!.endIso,
        limit: 10_000,
        ascending: true,
      }),
      HEALTH_CALL_MS,
    );
    const samples = (result?.samples ?? []).map((sample) => {
      const s = sample as {
        startDate?: string;
        value?: number;
        sourceId?: string;
        sourceName?: string;
      };
      return {
        startDate: s.startDate ?? "",
        value: Number(s.value) || 0,
        sourceId: s.sourceId ?? s.sourceName,
      };
    });
    const wanted = new Set(days.map((d) => d.date));
    return new Map(
      largestSourcePerDay(samples, timeZone)
        .filter((row) => wanted.has(row.date))
        .map((row) => [row.date, row.steps]),
    );
  } catch {
    return new Map();
  }
}

/** Last 7 local days, one de-duplicated total per day. */
export async function readLocalStepDays(
  Health: Pick<HealthPlugin, "queryAggregated" | "readSamples">,
  now: Date,
  timeZone: string,
): Promise<Array<{ date: string; steps: number }>> {
  const windows = localDayWindows(now, timeZone, 7);
  const reads = await Promise.all(
    windows.map((day) => readDayAggregated(Health as HealthPlugin, day)),
  );
  const failed = windows.filter((_, i) => reads[i]!.steps === null);
  const fallback = await readRawFallback(Health as HealthPlugin, failed, timeZone);
  const out: Array<{ date: string; steps: number }> = [];
  for (const read of reads) {
    const steps = read.steps ?? fallback.get(read.date) ?? null;
    if (steps !== null) out.push({ date: read.date, steps });
  }
  return out;
}

let syncInFlight: Promise<StepSyncResult> | null = null;
let lastSyncStartedAt = 0;

/**
 * Read and save. Returns `{ days: 0 }` when not connected or throttled.
 * Throws StepSyncError when the device read or the server save failed, so the
 * screen never claims a sync that did not happen.
 */
export function syncNativeHealthSteps(
  options: { force?: boolean } = {},
): Promise<StepSyncResult> {
  if (syncInFlight) return syncInFlight;
  if (!options.force && Date.now() - lastSyncStartedAt < MIN_SYNC_GAP_MS) {
    return Promise.resolve({ days: 0, todaySteps: 0 });
  }
  lastSyncStartedAt = Date.now();
  syncInFlight = syncNativeHealthStepsOnce().finally(() => {
    syncInFlight = null;
  });
  return syncInFlight;
}

async function syncNativeHealthStepsOnce(): Promise<StepSyncResult> {
  const none = { days: 0, todaySteps: 0 };
  if (!(await settleWithin(isNativePlatform(), 2_000))) return none;
  // Never ask for permission here: this runs on launch and on a timer.
  if (!isHealthStepsConnected()) return none;
  const platform = await getNativePlatform();
  if (platform === "web") return none;

  const Health = await settleWithin(loadHealthPluginCached(), 4_000);
  if (!Health) return none;
  const avail = await availability(Health);
  if (avail && !avail.available) return none;
  if (platform === "android" && (await androidStepsGranted()) === false) return none;

  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const days = await readLocalStepDays(Health, new Date(), timeZone);
  if (days.length === 0) throw new StepSyncError("read_failed");

  const source = platform === "ios" ? "healthkit" : "health_connect";
  const entries = days.map((day) => ({ ...day, source, timeZone }));
  try {
    await apiPost("/api/health/steps", { entries });
  } catch {
    throw new StepSyncError("save_failed");
  }

  storage()?.setItem(LAST_SYNC_KEY, String(Date.now()));
  const todayKey = localDateKeyFromIso(new Date().toISOString(), timeZone);
  const todaySteps = days.find((day) => day.date === todayKey)?.steps ?? 0;
  notifyAnalyticsUpdated();
  dispatchStepsSynced(todaySteps);
  // Keep the background token alive (reinstall, sign-out, weekly refresh).
  void enableBackgroundSync(platform);
  return { days: entries.length, todaySteps };
}

function dispatchStepsSynced(todaySteps: number): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent(HEALTH_STEPS_SYNCED_EVENT, { detail: { todaySteps } }),
  );
}
