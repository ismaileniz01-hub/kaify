"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { Flame, Settings, Trophy, User } from "lucide-react";
import { BalanceChip } from "@/components/navigation/BalanceChip";
import { HeaderMenu } from "@/components/navigation/HeaderMenu";
import {
  BodyCard,
  CalorieCard,
  CoachCard,
  HomeHero,
  WeekCard,
  WeekCardPlaceholder,
  splitGreeting,
  useDaypart,
  useHomeAnalytics,
} from "@/components/welcome/home/HomeBoard";
import { celebrate } from "@/components/app-ui/celebrate";
import { useToast } from "@/components/ui/ToastProvider";
import { StreakAtRiskBanner } from "@/components/streak/StreakAtRiskBanner";
import { useSession } from "@/lib/session-context";
import { useCallback, useLayoutEffect, useState, useEffect } from "react";
import { ArrivalIntro, claimArrival } from "@/components/app-ui/ArrivalIntro";
import { applyPerfTier } from "@/lib/perf-tier";
import { homePaintIsFromToday } from "@/lib/session/home-paint-cache";
import { useLang, LANG_OPTIONS, hasStoredLangPreference } from "@/lib/lang-context";
import { captureReferralFromUrl, getPendingReferral } from "@/lib/referral";
import { InlineAlert } from "@/components/InlineAlert";
import { AppHeader } from "@/components/navigation/AppHeader";
import { hapticSelection } from "@/lib/native/haptics";
import { FirstTaskChecklist } from "@/components/welcome/FirstTaskChecklist";
import { GoalsEditor } from "@/components/goals/GoalsEditor";
import { formatDate } from "@/lib/i18n/format";
import { useKai } from "@/lib/kai-context";
import {
  HEALTH_STEPS_SYNCED_EVENT,
  syncNativeHealthSteps,
} from "@/lib/native/health-steps";
import { hasNativeHandoffClient } from "@/lib/native/native-entry-boot";
import {
  looksLikeNativeWebView,
  returnToNativeLoginShell,
} from "@/lib/native/sign-out-native";

const ProfileModal = dynamic(
  () =>
    import("@/components/ProfileModal").then((m) => ({ default: m.ProfileModal })),
  { ssr: false },
);
const NotificationCenter = dynamic(
  () =>
    import("@/components/notifications/NotificationCenter").then((m) => ({
      default: m.NotificationCenter,
    })),
  { ssr: false },
);
const PendingGiftCard = dynamic(
  () =>
    import("@/components/gifts/PendingGiftCard").then((m) => ({
      default: m.PendingGiftCard,
    })),
  { ssr: false },
);
function WelcomeContent() {
  const [profileOpen, setProfileOpen] = useState(false);
  const [goalsOpen, setGoalsOpen] = useState(false);
  const [pendingReferral, setPendingReferral] = useState<string | null>(null);
  const [nativeHandoff, setNativeHandoff] = useState(false);
  const [todaySteps, setTodaySteps] = useState<number | null>(null);
  const { t, setLang, lang } = useLang();
  const {
    displayName,
    userProfile,
    home,
    gemBalance,
    streak,
    isPreviewMode,
    updateProfile,
    profile,
    isAuthenticated,
    isLoading,
    sessionError,
    clearSessionError,
    refreshSession,
    refreshHome,
    checkIn,
  } = useSession();
  const { toast } = useToast();
  const daypart = useDaypart();
  const analytics = useHomeAnalytics(isAuthenticated);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("native_handoff") === "1") {
      setNativeHandoff(true);
      // Keep ?native_handoff=1 until session authenticates — SessionProvider
      // and middleware both need it; stripping early races child effects.
    }
    if (params.get("profile") === "1") {
      setProfileOpen(true);
    }
    if (params.get("goals") === "1") {
      setGoalsOpen(true);
    }
    const code = captureReferralFromUrl(params);
    setPendingReferral(code ?? getPendingReferral());
  }, []);

  useEffect(() => {
    if (!isAuthenticated || !nativeHandoff) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("native_handoff") !== "1") return;
    params.delete("native_handoff");
    const next = `${window.location.pathname}${params.toString() ? `?${params}` : ""}${window.location.hash}`;
    window.history.replaceState(null, "", next);
    setNativeHandoff(false);
  }, [isAuthenticated, nativeHandoff]);

  useEffect(() => {
    // Kullanıcı cihazda açıkça bir dil seçtiyse, bayat profil locale'i
    // o seçimi ezmemeli (aksi halde diğer sayfaya geçince dil geri döner).
    if (hasStoredLangPreference()) return;
    if (!isAuthenticated || !profile?.locale) return;
    const base = profile.locale.split("-")[0].toLowerCase();
    const match = LANG_OPTIONS.find((opt) => opt.code === base);
    if (match) setLang(match.code);
  }, [isAuthenticated, profile?.locale, setLang]);

  useEffect(() => {
    if (isLoading) return;
    if (isAuthenticated) return;
    // Transient /api/session failures must not kick a fresh OTP handoff to login.
    if (sessionError) return;
    if (nativeHandoff || hasNativeHandoffClient()) return;
    if (looksLikeNativeWebView()) {
      void returnToNativeLoginShell();
    }
  }, [isLoading, isAuthenticated, nativeHandoff, sessionError]);

  useEffect(() => {
    // /api/session already returns home. Starting /api/home while that
    // bundle is in flight recomputes the same data and keeps the
    // placeholder (0 gems, "—") on screen for seconds.
    if (!isAuthenticated || isLoading) return;
    void refreshHome(lang);
  }, [lang, isAuthenticated, isLoading, refreshHome]);

  useEffect(() => {
    if (!isAuthenticated) return;
    const onSynced = (event: Event) => {
      const detail = (event as CustomEvent<{ todaySteps?: number }>).detail;
      if (typeof detail?.todaySteps === "number") setTodaySteps(detail.todaySteps);
    };
    window.addEventListener(HEALTH_STEPS_SYNCED_EVENT, onSynced);
    void syncNativeHealthSteps().catch(() => undefined);
    return () => window.removeEventListener(HEALTH_STEPS_SYNCED_EVENT, onSynced);
  }, [isAuthenticated]);

  const [today, setToday] = useState<string | null>(null);
  // `arriving`: the intro is on screen; `holding`: home entrances wait for it.
  const [arriving, setArriving] = useState(false);
  const [holding, setHolding] = useState(false);
  // The server draws the intro's backdrop, so a cold start never shows an
  // empty home before the intro mounts. Taken away before the first client
  // paint: the intro (same backdrop) or home replaces it in the same frame.
  const [preVeil, setPreVeil] = useState(true);
  // The device painted home earlier today: the intro can open onto that at
  // once while the fresh session loads behind, instead of waiting on it.
  const [paintedToday, setPaintedToday] = useState(false);
  // Before first paint, so held entrances never flash in early.
  useLayoutEffect(() => {
    applyPerfTier();
    setPaintedToday(homePaintIsFromToday());
    if (claimArrival()) {
      setArriving(true);
      setHolding(true);
    }
    setPreVeil(false);
  }, []);
  const endArrival = useCallback(() => setHolding(false), []);
  // While the intro plays, warm what the first taps open, so the tabs and
  // the home pop-ups come up ready instead of loading.
  const router = useRouter();
  useEffect(() => {
    if (!arriving || !isAuthenticated) return;
    for (const href of ["/messages", "/analytics", "/library", "/trophy-road"]) {
      try {
        router.prefetch(href);
      } catch {
        // Prefetch is a hint only.
      }
    }
    void import("@/components/notifications/NotificationCenter").catch(() => undefined);
    void import("@/components/ProfileModal").catch(() => undefined);
  }, [arriving, isAuthenticated, router]);
  useEffect(() => {
    setToday(formatDate(new Date(), lang, { weekday: "long", day: "numeric", month: "long" }));
  }, [lang]);

  // Kai's level follows the server; unlocking it here keeps the avatar current.
  const { unlockedLevel, unlockLevel } = useKai();
  useEffect(() => {
    if (home?.kaiLevel && home.kaiLevel > unlockedLevel) {
      unlockLevel(home.kaiLevel as 1 | 2 | 3 | 4);
    }
  }, [home?.kaiLevel, unlockedLevel, unlockLevel]);

  const initial = (displayName || "").trim().charAt(0).toUpperCase();
  const tip = home?.dailyTip?.trim() || t("home.tip.text");
  // Name and the time of day only after mount: the server has neither, and a
  // mismatch would make React rebuild the page.
  const greeting = splitGreeting(
    daypart
      ? t(`home.greeting.${daypart}`, { name: "{name}" })
      : t("welcome.title", { name: "{name}" }),
    daypart ? displayName || "" : "",
  );

  // The intro opens onto a finished home: session settled and, when signed
  // in, home's data and today's figures in (ArrivalIntro caps the wait).
  // A home painted earlier today counts as ready, so a returning member
  // never waits on the network behind the intro.
  const homeReady =
    (!isLoading && (!isAuthenticated || Boolean(home))) ||
    (paintedToday && isAuthenticated && Boolean(home));

  // Today's figures: the analysis bundle when it is in, home's own until then.
  const day = analytics?.today ?? null;
  const calorieGoal = day?.calorieGoal || home?.today?.calorieGoal || home?.goals.calorieGoal || 0;
  const eaten = day?.caloriesConsumed ?? home?.today?.calories ?? 0;
  const proteinG = day?.proteinG ?? home?.today?.proteinG ?? 0;
  const proteinGoalG = day?.proteinGoalG ?? home?.today?.proteinGoalG ?? 0;
  const proteinLeft = Math.max(Math.round(proteinGoalG - proteinG), 0);
  const coachText =
    proteinGoalG > 0 && (day || home?.today)
      ? proteinLeft > 0
        ? t("home.v2.protein_left", { value: proteinLeft })
        : t("home.v2.protein_done")
      : tip;
  const waterGoal = day?.waterGoalLiters ?? home?.today?.waterGoalLiters ?? 0;
  const workoutsTarget = day?.workoutsTarget ?? home?.goals.workoutsTarget ?? 0;

  const checkInHere = async () => {
    try {
      const result = await checkIn();
      celebrate(document.querySelector(".sk-risk__cta"), {
        colors: ["#ff8a3d", "#ffc861", "#ff5c61", "#ffffff"],
      });
      toast({ title: t("streak.checkin_success", { streak: result.currentStreak }), tone: "success" });
    } catch {
      toast({ title: t("streak.checkin_error"), tone: "error" });
    }
  };

  return (
    <div
      className="phone-shell welcome-page relative flex h-dvh max-h-dvh flex-col overflow-x-hidden"
      data-daypart={daypart ?? undefined}
    >
      <AppHeader
        leading={
          <button
            type="button"
            onClick={() => {
              void hapticSelection();
              setProfileOpen(true);
            }}
            className="app-header__action hm-avatar"
            aria-label={t("profile.title")}
          >
            {initial && today ? <span aria-hidden>{initial}</span> : <User className="h-4 w-4" strokeWidth={2} />}
          </button>
        }
        trailing={
          <>
            <BalanceChip gems={gemBalance.balance} freezies={streak.freezieBalance} />
            <Link
              href="/streak"
              prefetch
              className="app-header__action app-header__action--streak"
              aria-label={t("nav.streak")}
              onClick={() => {
                void hapticSelection();
              }}
            >
              <Flame className="h-4 w-4" />
            </Link>
            <Link
              href="/leaderboard"
              prefetch
              className="app-header__action"
              aria-label={t("nav.leaderboard")}
              onClick={() => {
                void hapticSelection();
              }}
            >
              <Trophy className="h-4 w-4" />
            </Link>
            <NotificationCenter />
            <HeaderMenu
              items={[
                {
                  href: "/settings",
                  label: t("nav.settings"),
                  icon: <Settings className="h-4 w-4" />,
                },
              ]}
            />
          </>
        }
      />

      {preVeil ? <div className="arrival-pre" aria-hidden /> : null}
      {arriving ? (
        <ArrivalIntro
          greeting={t("welcome.title", { name: displayName || "" }).replace(/[\s,]+$/, "")}
          tapHint={t("arrival.tapToStart")}
          onReveal={endArrival}
          ready={homeReady}
        />
      ) : null}
      <main className={`hm-board relative z-10 flex min-h-0 flex-1 flex-col overflow-y-auto${holding ? " is-holding" : arriving ? " is-arriving" : ""}`}>
        <HomeHero greeting={greeting} quote={home?.motivation?.trim() || t("welcome.subtitle")}>
          {isPreviewMode &&
            !isLoading &&
            !nativeHandoff &&
            !hasNativeHandoffClient() && (
            <div className="hm-intro__notice">
              <p className="ink-meta">{t("welcome.preview_mode")}</p>
              <Link href="/login" className="ink-button">
                {t("welcome.sign_in_cta")}
              </Link>
            </div>
          )}
          {sessionError && !isAuthenticated && (
            <InlineAlert
              variant="error"
              className="mt-3"
              message={t("session.error")}
              onRetry={() => {
                clearSessionError();
                void refreshSession();
              }}
            />
          )}
          {!isAuthenticated && pendingReferral && (
            <InlineAlert
              variant="info"
              className="mt-3"
              message={t("referral.welcome_banner", { code: pendingReferral })}
            />
          )}
        </HomeHero>

        {isAuthenticated && <PendingGiftCard />}

        {isAuthenticated &&
          home &&
          (goalsOpen ||
            !(
              home.firstTask.checkInDone &&
              home.firstTask.goalsDone &&
              home.firstTask.chatDone
            )) && (
          <section className="hm-setup">
            {goalsOpen ? (
              <div className="ink-panel ink-panel--pad">
                <GoalsEditor
                  initial={{
                    primaryGoal: home.goals.primaryGoal,
                    calorieGoal: home.goals.calorieGoal,
                    workoutsTarget: home.goals.workoutsTarget,
                    waterGoalLiters: home.goals.waterGoalLiters,
                  }}
                  onCancel={() => setGoalsOpen(false)}
                  onSaved={async () => {
                    setGoalsOpen(false);
                    await refreshHome(lang);
                  }}
                />
              </div>
            ) : null}
            <FirstTaskChecklist
              progress={{
                checkInDone: home.firstTask.checkInDone,
                goalsDone: home.firstTask.goalsDone,
                chatDone: home.firstTask.chatDone,
              }}
              onGoalsClick={() => setGoalsOpen(true)}
            />
          </section>
        )}

        {isAuthenticated && (
          <StreakAtRiskBanner
            currentStreak={streak.currentStreak}
            lastCheckInDate={streak.lastCheckInDate}
            freezieBalance={streak.freezieBalance}
            onCheckIn={checkInHere}
          />
        )}

        {home ? (
          <CalorieCard
            eaten={eaten}
            goal={calorieGoal}
            macros={{
              protein: proteinG,
              carbs: day?.carbsG ?? home.today?.carbsG ?? 0,
              fat: day?.fatG ?? home.today?.fatG ?? 0,
            }}
            macroGoals={{
              protein: proteinGoalG,
              carbs: day?.carbsGoalG ?? home.today?.carbsGoalG ?? 0,
              fat: day?.fatGoalG ?? home.today?.fatGoalG ?? 0,
            }}
            ready={!holding}
          />
        ) : null}

        {analytics && analytics.calorieHistory.length > 0 ? (
          <WeekCard days={analytics.calorieHistory} todayIso={analytics.today.entryDate} />
        ) : home && !analytics ? (
          // Holds the week card's place so the cards below never jump.
          <WeekCardPlaceholder />
        ) : null}

        {home ? (
          <div className="hb-pair">
            <BodyCard
              weightKg={day?.weightKg != null ? Number(day.weightKg) : null}
              weightChangeKg={analytics?.weightTrendKg ?? null}
              primaryGoal={analytics?.primaryGoal ?? null}
              steps={todaySteps ?? home.stats.steps}
              water={waterGoal > 0 ? { liters: day?.waterLiters ?? home.today?.waterLiters ?? 0, goal: waterGoal } : null}
              workouts={
                workoutsTarget > 0
                  ? { done: analytics?.weekWorkoutsCompleted ?? home.weeklyReview.workouts, target: workoutsTarget }
                  : null
              }
            />
            <CoachCard text={coachText} />
          </div>
        ) : null}
        <div className="hb-end" aria-hidden />
      </main>

      {/* Profil Modal */}
      <ProfileModal
        isOpen={profileOpen}
        onClose={() => setProfileOpen(false)}
        profile={userProfile}
        onSave={updateProfile}
      />
    </div>
  );
}

export default function WelcomePage() {
  return <WelcomeContent />;
}
