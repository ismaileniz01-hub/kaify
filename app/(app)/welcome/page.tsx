"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import type { CSSProperties } from "react";
import { Flame, Settings, Trophy, User } from "lucide-react";
import { BalanceChip } from "@/components/navigation/BalanceChip";
import { HeaderMenu } from "@/components/navigation/HeaderMenu";
import { CoachRow, HomeLinks, TodayFigures, TodayJobCard } from "@/components/welcome/home/HomeBlocks";
import { KaiSays, QuickLog, useCoachInbox, useDaypart } from "@/components/welcome/home/HomeExtras";
import { todayChecklist, weekStrip } from "@/lib/home/home-day";
import { celebrate } from "@/components/app-ui/celebrate";
import { useToast } from "@/components/ui/ToastProvider";
import { StreakAtRiskBanner } from "@/components/streak/StreakAtRiskBanner";
import { DailyMotivationQuote } from "@/components/welcome/DailyMotivationQuote";
import { useSession } from "@/lib/session-context";
import { useCallback, useLayoutEffect, useState, useEffect } from "react";
import { ArrivalIntro, claimArrival } from "@/components/app-ui/ArrivalIntro";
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
  const coachLines = useCoachInbox(isAuthenticated || isPreviewMode);
  const [flameBurst, setFlameBurst] = useState(0);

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
  // Before first paint, so held entrances never flash in early.
  useLayoutEffect(() => {
    if (claimArrival()) {
      setArriving(true);
      setHolding(true);
    }
  }, []);
  const endArrival = useCallback(() => setHolding(false), []);
  useEffect(() => {
    setToday(formatDate(new Date(), lang, { weekday: "long", day: "numeric", month: "long" }));
  }, [lang]);

  // Kai's level follows the server; unlocking it here keeps the avatar current.
  const { unlockedLevel, unlockLevel, avatar: kaiAvatar } = useKai();
  useEffect(() => {
    if (home?.kaiLevel && home.kaiLevel > unlockedLevel) {
      unlockLevel(home.kaiLevel as 1 | 2 | 3 | 4);
    }
  }, [home?.kaiLevel, unlockedLevel, unlockLevel]);

  const initial = (displayName || "").trim().charAt(0).toUpperCase();
  const tip = home?.dailyTip?.trim() || t("home.tip.text");
  // Name and the time of day only after mount: the server has neither, and a
  // mismatch would make React rebuild the page.
  const greeting = daypart
    ? t(`home.greeting.${daypart}`, { name: displayName || "" })
    : t("welcome.title", { name: "" });
  const now = daypart ? new Date() : null;
  const localToday = now
    ? `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`
    : null;
  const week = now ? weekStrip(now, streak.lastCheckInDate, streak.currentStreak) : undefined;
  const checklist =
    home && now
      ? todayChecklist({ checkedIn: streak.lastCheckInDate === localToday, today: home.today })
      : undefined;

  const checkInHere = async () => {
    try {
      const result = await checkIn();
      setFlameBurst((n) => n + 1);
      celebrate(document.querySelector(".sk-risk__cta, .hm-pulse__flame"), {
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

      {arriving ? (
        <ArrivalIntro greeting={t("welcome.title", { name: displayName || "" }).replace(/[\s,]+$/, "")} tapHint={t("arrival.tapToStart")} onReveal={endArrival} />
      ) : null}
      <main className={`hm-board relative z-10 flex min-h-0 flex-1 flex-col overflow-y-auto${holding ? " is-holding" : arriving ? " is-arriving" : ""}`}>
        <section className="hm-intro ink-enter">
          <p className="ink-meta hm-intro__date">{today ?? "\u00a0"}</p>
          <h1 className="ink-title hm-greeting" key={daypart ?? "ssr"}>
            {greeting.replace(/[\s,]+$/, "")}
          </h1>
          <p className="hm-intro__quote">
            <DailyMotivationQuote serverQuote={home?.motivation} fallback={t("welcome.subtitle")} />
          </p>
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
        </section>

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

        <QuickLog />

        {home ? (
          <TodayJobCard job={home.todayJob} onSetGoals={() => setGoalsOpen(true)} checklist={checklist} />
        ) : null}

        <TodayFigures
          stats={home?.stats ?? null}
          steps={todaySteps}
          today={home?.today}
          week={week}
          weekWorkouts={home?.weeklyReview.workouts}
          flameBurst={flameBurst}
        />

        {isAuthenticated && (
          <StreakAtRiskBanner
            currentStreak={streak.currentStreak}
            lastCheckInDate={streak.lastCheckInDate}
            freezieBalance={streak.freezieBalance}
            onCheckIn={checkInHere}
          />
        )}

        <CoachRow lines={coachLines} />

        <section className="ink-panel hm-notes ink-enter" style={{ "--i": 4 } as CSSProperties}>
          <div className="hm-note">
            <KaiSays avatar={kaiAvatar} label={t("home.tip")} text={tip} />
          </div>
          {home?.kaiFoodInsight ? (
            <div className="hm-note">
              <p className="ink-kicker an-tag">
                <span className="ink-dot" data-coach="kai" />
                {t("home.kai_food_title")}
              </p>
              <p className="hm-note__text">{home.kaiFoodInsight}</p>
            </div>
          ) : null}
        </section>

        <HomeLinks
          links={[
            {
              href: "/analytics",
              title: t("analytics.weekly_score.label"),
              sub: t("analytics.weekly_score.goal_hint"),
            },
            { href: "/library", title: t("home.exercise_library"), sub: t("home.explore_exercises") },
          ]}
        />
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
