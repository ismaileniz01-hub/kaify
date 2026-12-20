"use client";

import { useEffect, useLayoutEffect, useState, useRef, type CSSProperties, type ReactNode } from "react";
import { Check, Flame, Gem, Lock } from "lucide-react";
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
import { GemChip, RoadStop, STOP_HEIGHT, stopX, type SceneryItem, type StopKind, type StopState } from "./streak/RoadStop";
import { ZONE_ART } from "./streak/TrailArt";
import { Figure } from "./app-ui/Figure";
import { celebrate } from "./app-ui/celebrate";
import { WeekStrip } from "./streak/WeekStrip";

type StreakRoadProps = {
  currentStreak: number;
  onKaiLevelUp?: (newLevel: KaiLevel) => void;
  /** Goes up by one after each successful check-in, to celebrate that day. */
  claimTick?: number;
  /** Last check-in day (YYYY-MM-DD), to light this week's days. */
  lastCheckInDate?: string | null;
  /** Today is already checked in: the HUD shows a quiet done mark. */
  doneToday?: boolean;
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

const GEM_ICON_STYLE = { color: "var(--accent)" };

type PlannedStop = { day: number; kind: StopKind; segIdx: number; zoneStart: boolean; x: number };

const ROAD_END = SEGMENTS[SEGMENTS.length - 1].end;

/** Every stop of the road, day 1 first. It is drawn bottom-up, like a game map. */
const ROAD_STOPS: PlannedStop[] = Array.from({ length: ROAD_END }, (_, i) => {
  const day = i + 1;
  const segIdx = SEGMENTS.findIndex((s) => day > s.start && day <= s.end);
  const segment = SEGMENTS[segIdx];
  const kind: StopKind =
    day === segment.milestone
      ? segment.kaiLevel
        ? "kai"
        : "trophy"
      : day === SPECIAL_STATION_DAY
        ? "chest"
        : "day";
  return { day, kind, segIdx, zoneStart: day === segment.start + 1, x: stopX(day, kind) };
});

/* Drawings beside the trail, placed from the day number so they never move:
   a large piece on each free side, and a grass tuft by the trail's edge. */
function sceneryFor(stop: PlannedStop, sideTaken: "left" | "right" | null): SceneryItem[] {
  const art = ZONE_ART[stop.segIdx];
  const h = (n: number) => (stop.day * n) % 97;
  const items: SceneryItem[] = [];
  const room = stop.kind === "day" ? 26 : 32;
  if (sideTaken !== "left" && stop.x - room > 14) {
    const kind = art[h(7) % art.length];
    items.push({ kind, x: 6 + (h(13) % 9), size: kind === "mountain" ? 84 : 44 + (h(5) % 22), flip: h(3) % 2 === 0 });
  }
  if (sideTaken !== "right" && stop.x + room < 86) {
    const kind = art[h(11) % art.length];
    items.push({ kind, x: 94 - (h(17) % 9), size: kind === "mountain" ? 84 : 44 + (h(19) % 22), flip: h(23) % 2 === 0 });
  }
  if (stop.kind === "day" && stop.day % 3 === 0) {
    const left = stop.day % 2 === 0;
    if (sideTaken !== (left ? "left" : "right")) {
      items.push({ kind: "grass", x: stop.x + (left ? -17 : 17), size: 22, flip: !left });
    }
  }
  return items;
}

const CLAIM_COLORS = ["#ff8a3d", "#ffc861", "#a98bff", "#f5f3ff", "#3ddc97"];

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

export function StreakRoad({
  currentStreak,
  onKaiLevelUp,
  claimTick = 0,
  lastCheckInDate = null,
  doneToday = false,
}: StreakRoadProps) {
  const { t, lang } = useLang();
  const { isAuthenticated, applyGemBalance } = useSession();
  const { unlockLevel, avatar: kaiAvatar } = useKai();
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
  const anchorRef = useRef<HTMLLIElement>(null);
  const streakRef = useRef(currentStreak);
  const lastTickRef = useRef(claimTick);

  useEffect(() => {
    streakRef.current = currentStreak;
  }, [currentStreak]);

  // Open the map on today's stop instead of scrolling the whole road.
  useLayoutEffect(() => {
    anchorRef.current?.scrollIntoView({ block: "center" });
  }, []);

  // A fresh check-in: glide to the new stop, then burst confetti with a chime.
  useEffect(() => {
    if (claimTick === lastTickRef.current) return;
    lastTickRef.current = claimTick;
    const row = anchorRef.current;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    row?.scrollIntoView({ block: "center", behavior: still ? "auto" : "smooth" });
    window.setTimeout(() => {
      const day = streakRef.current;
      const big = SEGMENTS.some((s) => s.milestone === day) || day === SPECIAL_STATION_DAY;
      play(big ? "milestone" : "claim");
      celebrate(row?.querySelector(".sk-stop__node") ?? row ?? null, {
        colors: CLAIM_COLORS,
        count: big ? 40 : 28,
      });
    }, 420);
  }, [claimTick, play]);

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
          play("milestone");
          celebrate(null, { colors: CLAIM_COLORS, count: 36 });
          setJustClaimed({ type: "milestone", value: currentStreak });
          setTimeout(() => setJustClaimed(null), 2000);
        }
      })
      .catch(() => {
        // Non-fatal — UI still renders; user can retry on next visit.
      })
      .finally(() => setServerRewardsSynced(true));
  }, [hydrated, isAuthenticated, serverRewardsSynced, currentStreak, applyGemBalance, play]);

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

  const anchorDay = Math.min(Math.max(currentStreak, 1), ROAD_END);
  const activeSeg = SEGMENTS[currentSegmentIdx];
  const zoneProgress = getProgressInSegment(currentStreak, activeSeg);

  const kaiCard = (level: KaiLevel, milestone: number) => {
    const unlocked = currentStreak >= milestone;
    const ready = pendingKaiLevel === level;
    return (
      <div key="kai" className="sk-kai" data-ready={ready || undefined}>
        <span className="sk-kai__title">
          {ready ? (
            <>
              <Flame className="h-3.5 w-3.5" />
              {t("streak.kai_level_ready", { level })}
            </>
          ) : unlocked && !pendingKaiLevel ? (
            <>
              <Check className="h-3.5 w-3.5" />
              {t("streak.kai_level", { level })}
            </>
          ) : (
            <>
              <Lock className="h-3.5 w-3.5" />
              {t("streak.kai_level", { level })}
            </>
          )}
        </span>
        <span className="sk-kai__sub">
          {unlocked && !pendingKaiLevel ? t("streak.meet_new_look") : t("streak.unlock_at", { day: milestone })}
        </span>
        {ready && (
          <button
            type="button"
            onClick={handleClaimEvolution}
            className="ink-button ink-button--primary sk-kai__claim touch-44"
          >
            <Flame className="h-3.5 w-3.5" />
            {t("streak.claim", { level })}
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="sk-map">
      <div className="sk-hud">
        <div className="sk-hud__row">
        <span className="sk-hud__flame" aria-hidden>
          <Flame className="h-5 w-5" />
        </span>
        <div className="sk-hud__count">
          <Figure value={currentStreak} format={(n) => String(Math.round(n))} size="lg" />
          <span className="ink-kicker">{t("streak.daily")}</span>
        </div>
        <div
          className="sk-hud__zone"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(zoneProgress * 100)}
          aria-label={t(activeSeg.labelKey)}
        >
          <span className="sk-hud__zone-name">
            {activeSeg.kaiLevel ? (
              <Image
                src={KAI_LEVEL_AVATARS[activeSeg.kaiLevel]}
                alt=""
                width={22}
                height={22}
                className="sk-hud__next"
              />
            ) : null}
            {t(activeSeg.labelKey)}
          </span>
          <span className="ink-meter">
            <span style={{ "--fill": zoneProgress } as CSSProperties} />
          </span>
          {doneToday ? (
            <span className="sk-hud__done">
              <Check className="h-3 w-3" aria-hidden />
              {t("streak.checkin_done")}
            </span>
          ) : (
            <span className="sk-hud__zone-range">
              {Math.min(currentStreak, activeSeg.end)} / {activeSeg.end} {t("streak.day")}
            </span>
          )}
        </div>
        </div>
        <WeekStrip
          lang={lang}
          label={t("home.weekly_review.label")}
          currentStreak={currentStreak}
          lastCheckInDate={lastCheckInDate}
        />
      </div>

      {/* Day 1 sits at the bottom; the road climbs stop by stop. */}
      <ol className="sk-road">
        {ROAD_STOPS.map((stop, i) => {
          const below = i > 0 ? ROAD_STOPS[i - 1] : null;
          const segment = SEGMENTS[stop.segIdx];
          const state: StopState =
            stop.day < currentStreak
              ? "done"
              : stop.day === currentStreak
                ? "current"
                : stop.day === currentStreak + 1
                  ? "next"
                  : "locked";
          const distance = stop.day - anchorDay;
          const isAnchor = stop.day === anchorDay;

          const side: ReactNode[] = [];
          if (stop.kind === "kai" && segment.kaiLevel && segment.milestone) {
            side.push(kaiCard(segment.kaiLevel, segment.milestone));
          } else if (stop.kind === "trophy") {
            side.push(
              <span key="reward" className="sk-side-note">
                <GemChip amount={MILESTONE_GEM_REWARD} />
                {t("streak.day_streak", { day: stop.day })}
              </span>,
            );
          } else if (stop.kind === "chest") {
            side.push(
              <span key="reward" className="sk-side-note">
                <GemChip amount={SPECIAL_STATION_GEM_REWARD} />
                {t("streak.day_reward", { day: stop.day })}
              </span>,
            );
          } else if (state === "current" || state === "next") {
            side.push(<GemChip key="reward" amount={STATION_GEM_REWARD} />);
          }

          return (
            <RoadStop
              key={isAnchor ? `${stop.day}-${claimTick}` : stop.day}
              day={stop.day}
              kind={stop.kind}
              state={state}
              x={stop.x}
              below={below ? { x: below.x, height: STOP_HEIGHT[below.kind] } : null}
              enterIndex={distance >= -6 && distance <= 5 ? distance + 6 : null}
              claimed={isAnchor && claimTick > 0}
              freeze={stop.day % 7 === 0 && stop.kind === "day"}
              label={`${stop.day} ${t("streak.day")}`}
              rowRef={isAnchor ? anchorRef : undefined}
              zone={stop.segIdx}
              zoneStart={stop.zoneStart}
              gate={
                stop.zoneStart ? (
                  <span className="sk-gate">
                    <strong>{t(segment.labelKey)}</strong>
                    <small>
                      {segment.start}–{segment.end} {t("streak.day")}
                    </small>
                  </span>
                ) : undefined
              }
              scenery={sceneryFor(stop, side.length ? (stop.x >= 50 ? "left" : "right") : null)}
              tokenSide={(ROAD_STOPS[stop.day]?.x ?? 0) < stop.x ? "right" : "left"}
              token={
                state === "current" ? (
                  <Image src={kaiAvatar} alt="" width={40} height={40} className="sk-stop__token-img" />
                ) : undefined
              }
              face={
                stop.kind === "kai" && segment.kaiLevel ? (
                  <Image
                    src={KAI_LEVEL_AVATARS[segment.kaiLevel]}
                    alt=""
                    width={64}
                    height={64}
                    className="sk-stop__avatar"
                  />
                ) : undefined
              }
              side={side.length ? side : undefined}
            />
          );
        })}
      </ol>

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
          <div className={`sk-pop rounded-2xl px-6 py-4 text-center backdrop-blur-sm ring-1 ${
            justClaimed.type === "station" && justClaimed.value === SPECIAL_STATION_DAY
              ? "bg-[var(--ink-2)] ring-[var(--accent)]"
              : "bg-[var(--ink-2)] ring-[var(--ink-line-strong)]"
          }`}>
            <Gem className="mx-auto h-8 w-8" style={GEM_ICON_STYLE} />
            <p className="ink-figure mt-1 text-lg font-bold text-[var(--fg-1)]">
              +{justClaimed.type === "milestone" ? MILESTONE_GEM_REWARD : justClaimed.value === SPECIAL_STATION_DAY ? SPECIAL_STATION_GEM_REWARD : STATION_GEM_REWARD}
            </p>
            <p className="text-xs text-[var(--fg-2)]">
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
          <div className="sk-pop rounded-2xl bg-[var(--ink-2)] px-8 py-6 text-center backdrop-blur-sm ring-1 ring-[var(--ink-line-strong)]">
            <Flame className="mx-auto h-10 w-10 text-[var(--accent)]" />
            <p className="mt-2 text-xl font-bold text-[var(--fg-1)]">
              {t("streak.kai_level_up", { level: kaiLevelUp })}
            </p>
            <p className="text-sm text-[var(--fg-2)]">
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
