"use client";

import { Flame, Image as ImageIcon } from "lucide-react";
import { StreakRoad } from "@/components/StreakRoad";
import { StreakAtRiskBanner } from "@/components/streak/StreakAtRiskBanner";
import { StreakCard } from "@/components/StreakCard";
import { InlineAlert } from "@/components/InlineAlert";
import { BalanceChip } from "@/components/navigation/BalanceChip";
import { useGem } from "@/lib/gem-context";
import { useKai } from "@/lib/kai-context";
import { useLang } from "@/lib/lang-context";
import { useSession } from "@/lib/session-context";
import { useEffect, useState } from "react";
import { AppHeader } from "@/components/navigation/AppHeader";
import { alreadyCheckedInOnLocalDay } from "@/lib/check-in-gate";
import { hapticNotification, hapticSelection } from "@/lib/native/haptics";

export default function StreakPage() {
  const { gemState } = useGem();
  const { unlockedLevel, unlockLevel } = useKai();
  const { t } = useLang();
  const { streak, isAuthenticated, isLoading, checkIn, profile, home } = useSession();
  const [showCard, setShowCard] = useState(false);
  const [checkingIn, setCheckingIn] = useState(false);
  const [claimTick, setClaimTick] = useState(0);
  const [checkInMsg, setCheckInMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    if (streak.kaiUnlockedLevel > unlockedLevel) {
      unlockLevel(streak.kaiUnlockedLevel as 1 | 2 | 3 | 4);
    }
  }, [streak.kaiUnlockedLevel, unlockedLevel, unlockLevel]);

  const alreadyToday = alreadyCheckedInOnLocalDay(
    streak.lastCheckInDate,
    profile?.timezone ?? "UTC",
  );

  const handleCheckIn = async () => {
    if (!isAuthenticated || checkingIn || alreadyToday) return;
    void hapticSelection();
    setCheckingIn(true);
    setCheckInMsg(null);
    try {
      const result = await checkIn();
      setCheckInMsg({
        kind: "ok",
        text: t("streak.checkin_success", { streak: result.currentStreak }),
      });
      setClaimTick((n) => n + 1);
      void hapticNotification("success");
    } catch (error) {
      console.error("[streak] check-in failed:", error);
      const already =
        error instanceof Error && /already|zaten|bugün|today/i.test(error.message);
      setCheckInMsg({
        kind: already ? "ok" : "err",
        text: already
          ? t("streak.checkin_already")
          : t("streak.checkin_error"),
      });
      if (!already) void hapticNotification("error");
      else void hapticNotification("warning");
    } finally {
      setCheckingIn(false);
      setTimeout(() => setCheckInMsg(null), 4000);
    }
  };

  const currentStreak = streak.currentStreak;

  if (isLoading && isAuthenticated) {
    return (
      <div className="phone-shell flex flex-col px-4 pt-16">
        <div className="premium-skeleton h-8 w-32 rounded-lg" />
        <div className="premium-skeleton mt-6 h-64 rounded-2xl" />
        <p className="sr-only">{t("common.loading")}</p>
      </div>
    );
  }

  return (
    <div className="phone-shell streak-page relative flex h-dvh max-h-dvh flex-col overflow-x-hidden">
      <AppHeader
        title={t("nav.streak")}
        trailing={
          <>
            <button
              onClick={() => {
                void hapticSelection();
                setShowCard(true);
              }}
              className="app-header__action"
              aria-label={t("streak.get_card")}
            >
              <ImageIcon className="h-4 w-4" />
            </button>
            <BalanceChip
              gems={gemState.balance}
              freezies={isAuthenticated ? streak.freezieBalance : null}
            />
          </>
        }
      />

      {isAuthenticated && (
        <div className="sk-top">
          <StreakAtRiskBanner
            currentStreak={streak.currentStreak}
            lastCheckInDate={streak.lastCheckInDate}
            freezieBalance={streak.freezieBalance}
          />
          {checkInMsg && (
            <InlineAlert
              variant={checkInMsg.kind === "ok" ? "success" : "error"}
              message={checkInMsg.text}
              dismissLabel={t("common.dismiss")}
              onDismiss={() => setCheckInMsg(null)}
            />
          )}
        </div>
      )}

      <main tabIndex={0} className="flex min-h-0 flex-1 flex-col overflow-y-auto pb-8">
        <StreakRoad
          currentStreak={currentStreak}
          claimTick={claimTick}
          lastCheckInDate={streak.lastCheckInDate}
          doneToday={isAuthenticated && alreadyToday}
        />
        {/* The day's action sits in the thumb zone; once done, the HUD says so. */}
        {isAuthenticated && !alreadyToday ? (
          <div className="sk-dock">
            <button
              type="button"
              onClick={() => void handleCheckIn()}
              disabled={checkingIn}
              className="ink-button ink-button--primary sk-checkin"
            >
              <Flame className="h-4 w-4" aria-hidden />
              {checkingIn ? t("common.loading") : t("streak.checkin_button")}
            </button>
          </div>
        ) : null}
      </main>

      <StreakCard
        open={showCard}
        streak={currentStreak}
        longestStreak={streak.longestStreak}
        goalPercent={home?.stats.goalPercent ?? null}
        workoutsToday={home?.today?.workouts ?? null}
        kaiLevel={unlockedLevel}
        onClose={() => setShowCard(false)}
      />
    </div>
  );
}
