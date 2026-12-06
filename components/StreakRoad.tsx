"use client";

import { useEffect, useState, useRef } from "react";
import { Flame, Gem, Lock, Snowflake } from "lucide-react";
import Image from "next/image";
import { useKai } from "@/lib/kai-context";
import { useSound } from "@/lib/use-sound";
import { useSession } from "@/lib/session-context";
import { apiPost } from "@/lib/api/client";
import { getKaiLevel, KAI_LEVEL_THRESHOLDS, KAI_LEVEL_AVATARS, type KaiLevel } from "@/lib/kai-level";
import { useLang } from "@/lib/lang-context";
import {
  MILESTONE_GEM_REWARD,
  SPECIAL_STATION_DAY,
  SPECIAL_STATION_GEM_REWARD,
  STATION_GEM_REWARD,
} from "@/lib/streak-rewards.constants";
import { hapticSelection } from "@/lib/native/haptics";
import { KaiEvolutionOverlay } from "./streak/KaiEvolutionOverlay";

type StreakRoadProps = {
  currentStreak: number;
  onKaiLevelUp?: (newLevel: KaiLevel) => void;
};

type RoadSegment = {
  start: number;
  end: number;
  labelKey: string;
  milestone?: number;
  kaiLevel?: KaiLevel;
};

const SEGMENTS: RoadSegment[] = [
  { start: 0, end: 7, labelKey: "streak.segment.beginner", milestone: 7 },
  { start: 7, end: 31, labelKey: "streak.segment.novice", milestone: 31, kaiLevel: 2 },
  { start: 31, end: 61, labelKey: "streak.segment.veteran", milestone: 61, kaiLevel: 3 },
  { start: 61, end: 120, labelKey: "streak.segment.legend", milestone: 120, kaiLevel: 4 },
];

const GEM_ICON_STYLE = {
  color: "#a855f7",
  filter: "drop-shadow(0 0 6px rgba(168,85,247,0.5))",
};

function getSegmentIndex(streak: number): number {
  if (streak < 7) return 0;
  if (streak < 31) return 1;
  if (streak < 61) return 2;
  return 3;
}

function getProgressInSegment(streak: number, segment: RoadSegment): number {
  const clamped = Math.min(Math.max(streak, segment.start), segment.end);
  const range = segment.end - segment.start;
  if (range === 0) return 1;
  return (clamped - segment.start) / range;
}

export function StreakRoad({ currentStreak, onKaiLevelUp }: StreakRoadProps) {
  const { t } = useLang();
  const { isAuthenticated, applyGemBalance } = useSession();
  const { unlockLevel } = useKai();
  const { play } = useSound();
  const [claimedMilestones, setClaimedMilestones] = useState<Set<number>>(new Set());
  const [claimedStations, setClaimedStations] = useState<Set<number>>(new Set());
  const [hydrated, setHydrated] = useState(false);
  const [serverRewardsSynced, setServerRewardsSynced] = useState(false);
  const [justClaimed, setJustClaimed] = useState<{
    type: "milestone" | "station";
    value: number;
  } | null>(null);
  const [kaiLevelUp, setKaiLevelUp] = useState<KaiLevel | null>(null);
  const [pendingKaiLevel, setPendingKaiLevel] = useState<KaiLevel | null>(null);
  const [showEvolution, setShowEvolution] = useState(false);
  const [evolutionPhase, setEvolutionPhase] = useState<"idle" | "burning" | "evolving" | "done">("idle");
  const claimedRef = useRef(false);

  // Hydration sonrası localStorage'dan oku
  useEffect(() => {
    const savedMilestones = localStorage.getItem("streak_claimed_milestones");
    if (savedMilestones) {
      setClaimedMilestones(new Set(JSON.parse(savedMilestones)));
    }
    const savedStations = localStorage.getItem("streak_claimed_stations");
    if (savedStations) {
      setClaimedStations(new Set(JSON.parse(savedStations)));
    }
    setHydrated(true);
  }, []);

  const currentSegmentIdx = getSegmentIndex(currentStreak);

  // Kai level atlama kontrolü - hydration sonrası çalışır
  useEffect(() => {
    if (!hydrated) return;

    const level = getKaiLevel(currentStreak);
    const savedLevel = localStorage.getItem("kai_level");
    const prevLevel = savedLevel ? (Number(savedLevel) as KaiLevel) : 1;

    // Eğer level 1'den büyükse ve prevLevel geçerli değilse veya level > prevLevel ise pending'e ekle
    if (level > 1 && (!savedLevel || level > prevLevel)) {
      setPendingKaiLevel((prev) => {
        if (prev === null || level > prev) {
          return level;
        }
        return prev;
      });
    }
  }, [currentStreak, hydrated]);

  // Claim butonuna tıklandığında evrim animasyonunu başlat
  const handleClaimEvolution = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!pendingKaiLevel) return;
    void hapticSelection();

    setShowEvolution(true);
    setEvolutionPhase("burning");
    play("whoosh"); // Modern enerji patlaması — ilk ses
    
    // Önce yanma efekti
    setTimeout(() => {
      setEvolutionPhase("evolving");
      play("levelup"); // Dönüşüm sesi — ikinci ses
      
      // Sonra dönüşüm
      setTimeout(() => {
        setEvolutionPhase("done");
        play("transform"); // Başarı/zafer sesi — üçüncü ses
        
        // Animasyon bitince state'i güncelle
        setTimeout(() => {
          const level = pendingKaiLevel;
          unlockLevel(level);
          setKaiLevelUp(level);
          onKaiLevelUp?.(level);
          setPendingKaiLevel(null);
          setShowEvolution(false);
          setEvolutionPhase("idle");
          
          // Level up animasyonunu 3 saniye göster
          setTimeout(() => setKaiLevelUp(null), 3000);
        }, 1500);
      }, 2000);
    }, 2000);
  };

  // Server-authoritative streak gem rewards (replaces client-only earn).
  useEffect(() => {
    if (!hydrated || !isAuthenticated || serverRewardsSynced) return;
    if (currentStreak <= 0) {
      setServerRewardsSynced(true);
      return;
    }

    void apiPost<{ totalAwarded: number; gemBalance: number }>("/api/streak/rewards", {})
      .then((result) => {
        if (typeof result.gemBalance === "number") {
          applyGemBalance(result.gemBalance);
        }
        if (result.totalAwarded > 0) {
          setJustClaimed({ type: "milestone", value: currentStreak });
          setTimeout(() => setJustClaimed(null), 2000);
        }
      })
      .catch(() => {
        // Non-fatal — UI still renders; user can retry on next visit.
      })
      .finally(() => setServerRewardsSynced(true));
  }, [hydrated, isAuthenticated, serverRewardsSynced, currentStreak, applyGemBalance]);

  // Milestone / station UI state from localStorage (display only).
  useEffect(() => {
    if (claimedRef.current) return;
    claimedRef.current = true;

    SEGMENTS.forEach((segment) => {
      if (
        segment.milestone &&
        currentStreak >= segment.milestone &&
        !claimedMilestones.has(segment.milestone)
      ) {
        const newClaimed = new Set(claimedMilestones);
        newClaimed.add(segment.milestone);
        setClaimedMilestones(newClaimed);
        localStorage.setItem(
          "streak_claimed_milestones",
          JSON.stringify([...newClaimed]),
        );
      }
    });

    for (let day = 1; day <= currentStreak; day++) {
      if (!claimedStations.has(day)) {
        const newClaimed = new Set(claimedStations);
        newClaimed.add(day);
        setClaimedStations(newClaimed);
        localStorage.setItem(
          "streak_claimed_stations",
          JSON.stringify([...newClaimed]),
        );
      }
    }
  }, [currentStreak, claimedMilestones, claimedStations]);

  return (
    <div className="flex flex-col gap-6 px-4 py-6">
      {/* Başlık - glow efektli */}
      <div className="relative flex items-center justify-center gap-3">
        {/* Glow efekti */}
        <div className="absolute w-64 h-64 rounded-full blur-3xl opacity-20" style={{ background: `radial-gradient(circle, rgba(251,146,60,0.8), transparent 70%)`, animation: "pulse 3s ease-in-out infinite" }} />
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-orange-500/20 to-amber-600/10 ring-1 ring-orange-500/30" style={{ boxShadow: "0 0 30px rgba(251,146,60,0.3), inset 0 0 20px rgba(251,146,60,0.1)" }}>
          <Flame className="h-7 w-7 text-orange-300" style={{ filter: "drop-shadow(0 0 10px rgba(251,146,60,0.6))", animation: "streakFlameDance 2s ease-in-out infinite" }} />
        </div>
        <div className="text-center">
          <p className="text-3xl font-bold text-white" style={{ textShadow: "0 0 20px rgba(251,146,60,0.5), 0 0 40px rgba(251,146,60,0.3)" }}>{currentStreak}</p>
          <p className="text-xs text-zinc-500">{t("streak.daily")}</p>
        </div>
      </div>

      {/* Yol */}
      <div className="relative">
        {/* Dikey yol çizgisi */}
        <div className="absolute start-[18px] top-0 bottom-0 w-0.5 bg-gradient-to-b from-orange-500/40 via-amber-500/30 to-zinc-700/20" />

        <div className="flex flex-col gap-0">
          {SEGMENTS.map((segment, segIdx) => {
            const isActive = segIdx === currentSegmentIdx;
            const isCompleted = segIdx < currentSegmentIdx;
            const progress = isActive
              ? getProgressInSegment(currentStreak, segment)
              : isCompleted
                ? 1
                : 0;

            const range = segment.end - segment.start;
            const dots = range;
            const isMilestoneReached =
              segment.milestone && currentStreak >= segment.milestone;
            const isMilestoneClaimed =
              segment.milestone && claimedMilestones.has(segment.milestone);

            // Kai level durumu
            const kaiLevel = segment.kaiLevel;
            const isKaiUnlocked = kaiLevel ? currentStreak >= segment.milestone! : false;

            return (
              <div key={segIdx} className="relative">
                {/* Segment başlığı */}
                <div className="flex items-center gap-3 py-3">
                  <div
                    className={`relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold transition-all duration-500 ${
                      isCompleted
                        ? "bg-gradient-to-br from-orange-500 to-amber-600 text-white shadow-lg shadow-orange-500/30"
                        : isActive
                          ? "bg-gradient-to-br from-orange-500/80 to-amber-600/70 text-white ring-2 ring-orange-400/50 shadow-lg shadow-orange-500/20"
                          : "bg-zinc-800 text-zinc-600 ring-1 ring-zinc-700"
                    }`}
                  >
                    {isCompleted ? "✓" : segIdx + 1}
                  </div>
                  <div className="flex flex-col">
                    <span
                      className={`text-sm font-semibold ${
                        isCompleted || isActive ? "text-orange-200" : "text-zinc-500"
                      }`}
                    >
                      {t(segment.labelKey)}
                    </span>
                    <span className="text-[10px] text-zinc-600">
                      {segment.start} - {segment.end} {t("streak.day")}
                    </span>
                  </div>

                  {/* Kai level rozeti */}
                  {kaiLevel && (
                    <div className="ms-auto flex items-center gap-1">
                      {pendingKaiLevel === kaiLevel ? (
                        <button
                          onClick={handleClaimEvolution}
                          className="touch-44 flex min-h-11 items-center gap-1 rounded-full bg-gradient-to-r from-orange-500 to-amber-500 px-3 py-2 text-xs font-bold text-white shadow-lg shadow-orange-500/30 transition-all hover:from-orange-400 hover:to-amber-400 active:scale-95"
                        >
                          <Flame className="h-3 w-3" />
                          {t("streak.claim")} Lv.{kaiLevel}
                        </button>
                      ) : isKaiUnlocked ? (
                        <div className="flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] text-amber-400">
                          <div className="relative h-4 w-4">
                            <Image
                              src={KAI_LEVEL_AVATARS[kaiLevel]}
              alt={t("streak.kai_level", { level: kaiLevel })}
                              width={16}
                              height={16}
                              className="h-full w-full object-contain"
                            />
                          </div>
                          Lv.{kaiLevel}
                        </div>
                      ) : (
                        <div className="flex items-center gap-1 rounded-full bg-zinc-800 px-2 py-0.5 text-[10px] text-zinc-500">
                          <Lock className="h-3 w-3" />
                          Lv.{kaiLevel}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Milestone gem ödülü */}
                  {segment.milestone && isMilestoneReached && !kaiLevel && (
                    <div className="ms-auto flex items-center gap-1">
                      {isMilestoneClaimed ? (
                        <div className="flex items-center gap-1 rounded-full bg-purple-500/15 px-2 py-0.5 text-[10px] text-purple-400">
                          <Gem size={12} style={GEM_ICON_STYLE} />
                          +{MILESTONE_GEM_REWARD}
                        </div>
                      ) : (
                        <div className="flex items-center gap-1 rounded-full bg-purple-500/20 px-2 py-0.5 text-[10px] text-purple-400 animate-pulse">
                          <Gem size={12} style={GEM_ICON_STYLE} />
                          +{MILESTONE_GEM_REWARD}
                        </div>
                      )}
                    </div>
                  )}

                  {isActive && !segment.milestone && (
                    <span className="ms-auto text-[10px] font-medium text-orange-400">
                      %{Math.round(progress * 100)}
                    </span>
                  )}
                </div>

                {/* Segment içi noktalar (duraklar/istasyonlar) */}
                <div className="relative ms-[18px] ps-9">
                  <div
                    className="absolute start-0 top-0 bottom-0 w-0.5 bg-zinc-800/50"
                    role={isActive ? "progressbar" : undefined}
                    aria-valuemin={isActive ? 0 : undefined}
                    aria-valuemax={isActive ? 100 : undefined}
                    aria-valuenow={isActive ? Math.round(progress * 100) : undefined}
                    aria-label={isActive ? t("streak.daily") : undefined}
                  >
                    <div
                      className="w-full bg-gradient-to-b from-orange-500 to-amber-500 transition-all duration-700 ease-out"
                      style={{ height: `${progress * 100}%` }}
                    />
                  </div>

                  <div className="flex flex-col">
                    {Array.from({ length: dots }, (_, i) => {
                      const dotStreak = segment.start + i + 1;
                      const isReached = currentStreak >= dotStreak;
                      const isCurrent = currentStreak === dotStreak;
                      const isMilestoneDot =
                        segment.milestone === dotStreak;
                      const isSpecialStation =
                        dotStreak === SPECIAL_STATION_DAY;
                      const isStationClaimed =
                        claimedStations.has(dotStreak);

                      return (
                        <div
                          key={i}
                          className={`flex items-center gap-2 py-[3px] transition-all duration-300 ${
                            isCurrent ? "scale-105" : ""
                          }`}
                        >
                          <div
                            className={`relative z-10 shrink-0 rounded-full transition-all duration-500 ${
                              isMilestoneDot
                                ? isReached
                                  ? "h-3 w-3 bg-amber-400 shadow-[0_0_8px_3px_rgba(251,191,36,0.5)] ring-1 ring-amber-300/50"
                                  : "h-3 w-3 bg-zinc-700 ring-1 ring-zinc-600"
                                : isSpecialStation
                                  ? isReached
                                    ? "h-4 w-4 bg-purple-400 shadow-[0_0_12px_4px_rgba(168,85,247,0.6)] ring-2 ring-purple-300/60"
                                    : "h-4 w-4 bg-zinc-700 ring-2 ring-zinc-600"
                                  : isReached
                                    ? "h-2 w-2 bg-orange-400 shadow-[0_0_6px_2px_rgba(251,146,60,0.4)]"
                                    : "h-2 w-2 bg-zinc-700"
                            } ${isCurrent && !isMilestoneDot && !isSpecialStation ? "h-3 w-3 ring-2 ring-orange-300/50" : ""}`}
                          />
                          <span
                            className={`flex items-center gap-1 text-[10px] transition-all duration-300 ${
                              isReached
                                ? "font-medium text-orange-200/80"
                                : "text-zinc-600"
                            } ${isCurrent ? "font-bold text-orange-200" : ""} ${isMilestoneDot ? "font-bold" : ""} ${isSpecialStation ? "font-bold text-purple-300" : ""}`}
                          >
                            {dotStreak % 7 === 0 ? (
                              <span className="inline-flex items-center gap-0.5">
                                {dotStreak}
                                <Snowflake className="h-2.5 w-2.5" style={{ color: "#38bdf8", filter: "drop-shadow(0 0 3px rgba(56,189,248,0.5))" }} />
                              </span>
                            ) : dotStreak}
                            {isReached && (
                              <span className="inline-flex items-center">
                                {isStationClaimed ? (
                                  <span className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0 text-[8px] ${isSpecialStation ? "bg-purple-500/20 text-purple-300" : "bg-purple-500/15 text-purple-400"}`}>
                                    <Gem size={isSpecialStation ? 10 : 8} style={GEM_ICON_STYLE} />
                                    {isSpecialStation ? SPECIAL_STATION_GEM_REWARD : STATION_GEM_REWARD}
                                  </span>
                                ) : (
                                  <span className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0 text-[8px] animate-pulse ${isSpecialStation ? "bg-purple-500/30 text-purple-300" : "bg-purple-500/20 text-purple-400"}`}>
                                    <Gem size={isSpecialStation ? 10 : 8} style={GEM_ICON_STYLE} />
                                    {isSpecialStation ? SPECIAL_STATION_GEM_REWARD : STATION_GEM_REWARD}
                                  </span>
                                )}
                              </span>
                            )}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Kai Level görseli - segmentin sonunda (milestone noktasından sonra) */}
                {kaiLevel && (
                  <div className="ms-[18px] ps-9 pt-4 pb-2">
                    <div className={`flex items-center gap-4 rounded-xl border p-4 transition-all duration-500 ${
                      isKaiUnlocked && !pendingKaiLevel
                        ? "border-amber-500/30 bg-gradient-to-br from-amber-500/10 to-orange-600/5"
                        : "border-zinc-700/50 bg-zinc-900/50"
                    }`}>
                      {/* Kai avatar */}
                      <div className={`relative h-16 w-16 shrink-0 transition-all duration-500 ${
                        isKaiUnlocked ? "opacity-100" : "opacity-40"
                      }`}>
                        <Image
                          src={KAI_LEVEL_AVATARS[kaiLevel]}
                          alt={t("streak.kai_level", { level: kaiLevel })}
                          width={64}
                          height={64}
                          className="h-full w-full object-contain"
                        />
                      </div>

                      {/* Level bilgisi */}
                      <div className="flex flex-col">
                        <div className="flex items-center gap-2">
                          {isKaiUnlocked && !pendingKaiLevel ? (
                            <span className="text-sm font-bold text-amber-300">
                              ✓ {t("streak.kai_level", { level: kaiLevel })}
                            </span>
                          ) : pendingKaiLevel === kaiLevel ? (
                            <span className="flex items-center gap-1.5 text-sm font-bold text-amber-400">
                              <Flame className="h-4 w-4 text-orange-400 animate-pulse" />
                              {t("streak.kai_level_ready", { level: kaiLevel })}
                            </span>
                          ) : (
                            <span className="flex items-center gap-1.5 text-sm font-bold text-zinc-500">
                              <Lock className="h-4 w-4" />
                              {t("streak.kai_level", { level: kaiLevel })}
                            </span>
                          )}
                        </div>
                        <span className={`text-xs ${
                          isKaiUnlocked ? "text-amber-400/70" : "text-zinc-600"
                        }`}>
                          {t("streak.unlock_at", { day: segment.milestone! })}
                        </span>
                        {isKaiUnlocked && !pendingKaiLevel && (
                          <span className="mt-1 text-[10px] text-amber-400/50">
                            {t("streak.meet_new_look")}
                          </span>
                        )}
                        {pendingKaiLevel === kaiLevel && (
                          <button
                            onClick={handleClaimEvolution}
                            className="touch-44 mt-2 flex min-h-11 items-center gap-1.5 rounded-lg bg-gradient-to-r from-orange-500 to-amber-500 px-3 py-2 text-xs font-bold text-white shadow-lg shadow-orange-500/30 transition-all hover:from-orange-400 hover:to-amber-400 active:scale-95"
                          >
                            <Flame className="h-3.5 w-3.5" />
                            {t("streak.claim")}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* 120 hedefi - Kai Level 4 burada unlock olur, ayrıca gösterilmesine gerek yok çünkü Efsane segmentinde zaten var */}
      </div>

      {/* Evrim animasyonu - Dinamik (her level geçişi için) */}
      {showEvolution && pendingKaiLevel && (
        <KaiEvolutionOverlay
          pendingKaiLevel={pendingKaiLevel}
          evolutionPhase={evolutionPhase}
          t={t}
        />
      )}

      {/* Just claimed animasyonu */}
      {justClaimed && (
        <div className="fixed inset-0 z-50 flex items-center justify-center pointer-events-none">
          <div className={`animate-bounce rounded-2xl px-6 py-4 text-center backdrop-blur-sm ring-1 ${
            justClaimed.type === "station" && justClaimed.value === SPECIAL_STATION_DAY
              ? "bg-gradient-to-br from-purple-500/40 to-violet-600/30 ring-purple-400/50"
              : "bg-gradient-to-br from-purple-500/30 to-violet-600/20 ring-purple-400/30"
          }`}>
            <Gem className="mx-auto h-8 w-8" style={GEM_ICON_STYLE} />
            <p className="mt-1 text-lg font-bold text-purple-200">
              +{justClaimed.type === "milestone" ? MILESTONE_GEM_REWARD : justClaimed.value === SPECIAL_STATION_DAY ? SPECIAL_STATION_GEM_REWARD : STATION_GEM_REWARD} 💎
            </p>
            <p className="text-xs text-purple-300/70">
              {justClaimed.type === "milestone"
                ? t("streak.day_streak", { day: justClaimed.value })
                : justClaimed.value === SPECIAL_STATION_DAY
                  ? t("streak.mega_reward", { day: justClaimed.value })
                  : t("streak.day_reward", { day: justClaimed.value })}
            </p>
          </div>
        </div>
      )}

      {/* Kai level up animasyonu */}
      {kaiLevelUp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center pointer-events-none">
          <div className="animate-bounce rounded-2xl bg-gradient-to-br from-amber-500/30 to-orange-600/20 px-8 py-6 text-center backdrop-blur-sm ring-1 ring-amber-400/30">
            <Flame className="mx-auto h-10 w-10 text-orange-400" />
            <p className="mt-2 text-xl font-bold text-orange-200">
              {t("streak.kai_level_up", { level: kaiLevelUp })}
            </p>
            <p className="text-sm text-orange-300/70">
              {(() => {
                const info = KAI_LEVEL_THRESHOLDS.find((row) => row.level === kaiLevelUp);
                return info ? t(info.labelKey) : "";
              })()}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
