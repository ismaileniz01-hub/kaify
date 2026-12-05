"use client";

import {
  Globe,
  Flame,
  Crown,
  Medal,
  Award,
  Trophy,
  Sparkles,
  ChevronUp,
  Zap,
  TrendingUp,
} from "lucide-react";
import { useCallback, useEffect, useState, useRef } from "react";
import { InlineAlert } from "@/components/InlineAlert";
import { FitnessWallpaper } from "@/components/FitnessWallpaper";
import { useLang } from "@/lib/lang-context";
import { formatNumber } from "@/lib/i18n/format";
import { useSession } from "@/lib/session-context";
import { prefersReducedMotion } from "@/lib/motion/perf-guards";
import { apiGet } from "@/lib/api/client";
import { errorToMessage } from "@/lib/i18n/api-error";
import { useOfflineRetry } from "@/hooks/useOfflineRetry";
import type { UserSettingsDTO } from "@/lib/services/settings.service";
import { getCountryName } from "@/lib/country-names";
import type { CountryLeaderboardDTO } from "@/lib/types/domain.types";
import { AppHeader } from "@/components/navigation/AppHeader";
import { FlagImage } from "@/components/FlagImage";
import { EmptyState } from "@/components/EmptyState";
import { resolveApiPath } from "@/lib/api/client";

type CountryEntry = {
  countryCode: string;
  countryName: string;
  flagCode: string;
  totalStreak: number;
  userCount: number;
};

type CountryLeaderboardData = {
  leaderboard: CountryEntry[];
  userCountry: string | null;
  userCountryRank: number | null;
  totalCountries: number;
};

// Sayı animasyonu: 0'dan hedef değere yükselme
function formatStreak(value: number, lang: Parameters<typeof formatNumber>[1]): string {
  return formatNumber(value, lang);
}

function AnimatedNumber({
  value,
  lang,
  duration = 1500,
}: {
  value: number;
  lang: Parameters<typeof formatNumber>[1];
  duration?: number;
}) {
  const [display, setDisplay] = useState(0);
  const ref = useRef<HTMLSpanElement>(null);
  const startedRef = useRef(false);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;

    const startTime = Date.now();
    let raf = 0;
    const animate = () => {
      const elapsed = Date.now() - startTime;
      const progress = Math.min(elapsed / duration, 1);
      // easeOutExpo
      const eased = progress === 1 ? 1 : 1 - Math.pow(2, -10 * progress);
      setDisplay(Math.floor(eased * value));
      if (progress < 1) raf = requestAnimationFrame(animate);
    };
    raf = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);

  return <span ref={ref}>{formatNumber(display, lang)}</span>;
}

function PodiumStep({
  entry,
  rank,
  barHeight,
  delay,
  usersLabel,
  lang,
}: {
  entry: CountryEntry;
  rank: number;
  barHeight: string;
  delay: number;
  usersLabel: string;
  lang: Parameters<typeof formatNumber>[1];
}) {
  const colors = [
    {
      ring: "ring-amber-400/70",
      bg: "from-amber-400/30 to-amber-500/20",
      border: "border-amber-400/40",
      text: "text-amber-300",
      shadow: "shadow-amber-400/30",
      icon: Crown,
    },
    {
      ring: "ring-zinc-300/60",
      bg: "from-zinc-300/30 to-zinc-400/20",
      border: "border-zinc-300/40",
      text: "text-zinc-300",
      shadow: "shadow-zinc-300/30",
      icon: Medal,
    },
    {
      ring: "ring-amber-700/60",
      bg: "from-amber-700/30 to-amber-800/20",
      border: "border-amber-700/40",
      text: "text-amber-600",
      shadow: "shadow-amber-700/30",
      icon: Award,
    },
  ];

  const c = colors[rank - 1];
  const Icon = c.icon;

  return (
    <div
      className="group flex min-w-0 flex-1 flex-col items-center gap-2"
      style={
        prefersReducedMotion()
          ? undefined
          : {
              animation: `podiumRise 0.8s ${delay}ms cubic-bezier(0.34, 1.56, 0.64, 1) both`,
            }
      }
    >
      {/* Rozet */}
      <div
        className={`flex h-7 w-7 items-center justify-center rounded-full bg-white/15 ${c.text} ring-2 ${c.ring} transition-all duration-500 group-hover:scale-110 group-hover:shadow-lg ${c.shadow}`}
      >
        <Icon className="h-4 w-4" fill="currentColor" />
      </div>

      {/* Bayrak */}
      <div
        className={`relative flex h-16 w-16 items-center justify-center overflow-hidden rounded-full ring-2 ${c.ring} shadow-xl transition-all duration-500 group-hover:scale-110 group-hover:shadow-2xl ${c.shadow}`}
      >
        <FlagImage flagCode={entry.flagCode} size={64} />
        {/* Parlama efekti */}
        <div className="absolute inset-0 rounded-full bg-gradient-to-tr from-white/0 via-white/15 to-white/0 opacity-0 transition-opacity duration-500 group-hover:opacity-100" />
      </div>

      {/* Ülke adı */}
      <span className="w-full truncate px-1 text-center text-xs font-bold text-white drop-shadow-lg transition-all duration-300 group-hover:text-amber-200 sm:text-sm">
        {entry.countryName}
      </span>

      {/* Kullanıcı sayısı */}
      <span className="text-[10px] text-zinc-500">{usersLabel}</span>

      {/* Streak */}
      <div className="flex items-center gap-1 text-sm text-orange-400">
        <Flame className="h-4 w-4 transition-all duration-300 group-hover:scale-125 group-hover:text-orange-300" />
        <span className="font-extrabold">
          <AnimatedNumber value={entry.totalStreak} lang={lang} duration={2000} />
        </span>
      </div>

      {/* Basamak */}
      <div
        className={`mt-1 w-full max-w-24 rounded-t-lg bg-gradient-to-t ${c.bg} ring-2 ring-white/15 flex items-center justify-center transition-all duration-500 group-hover:shadow-lg ${c.shadow}`}
        style={{ height: barHeight }}
      >
        <span className={`text-lg font-black ${c.text}`}>#{rank}</span>
      </div>
    </div>
  );
}

/** K-071: an error body (429, 5xx) used to be stored as data and crash the render. */
function isCountryLeaderboardData(value: unknown): value is CountryLeaderboardData {
  const v = value as Partial<CountryLeaderboardData> | null;
  return Boolean(v) && Array.isArray(v?.leaderboard);
}

export default function LeaderboardPage() {
  const { t, lang } = useLang();
  const { profile, isAuthenticated, isLoading: sessionLoading } = useSession();
  const [data, setData] = useState<CountryLeaderboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [leaderboardHidden, setLeaderboardHidden] = useState(false);
  const [retryTick, setRetryTick] = useState(0);

  const bumpRetry = useCallback(() => setRetryTick((n) => n + 1), []);
  useOfflineRetry(bumpRetry);

  useEffect(() => {
    // K-071: on a cold load the session is still resolving; fetching the
    // public board first raced the signed-in fetch.
    if (sessionLoading) return;
    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    if (!isAuthenticated) {
      fetch(resolveApiPath("/api/country-leaderboard"), {
        signal:
          typeof AbortSignal.timeout === "function"
            ? AbortSignal.timeout(12_000)
            : undefined,
      })
        .then(async (res) => {
          const json: unknown = await res.json().catch(() => null);
          if (!res.ok || !isCountryLeaderboardData(json)) {
            throw new Error("leaderboard_shape");
          }
          return json;
        })
        .then((json) => {
          if (cancelled) return;
          setData(json);
          setLoading(false);
        })
        .catch(() => {
          if (cancelled) return;
          setLoadError(t("errors.NETWORK"));
          setLoading(false);
        });
      return () => {
        cancelled = true;
      };
    }

    Promise.all([
      apiGet<UserSettingsDTO>("/api/settings"),
      apiGet<{ leaderboard: CountryLeaderboardDTO[] }>("/api/leaderboard/country?limit=100"),
    ])
      .then(([settings, result]) => {
        if (cancelled) return;
        if (!Array.isArray(result?.leaderboard)) throw new Error("leaderboard_shape");
        setLeaderboardHidden(settings.leaderboardOptOut);
        const userCountry = profile?.countryCode?.toLowerCase() ?? null;
        const leaderboard: CountryEntry[] = result.leaderboard.map((row) => ({
          countryCode: row.countryCode,
          countryName: getCountryName(row.countryCode),
          flagCode: row.flagCode,
          totalStreak: row.totalStreak,
          userCount: row.userCount,
        }));
        const userCountryRank = userCountry
          ? leaderboard.findIndex((c) => c.countryCode === userCountry) + 1
          : null;
        setData({
          leaderboard,
          userCountry,
          userCountryRank: userCountryRank && userCountryRank > 0 ? userCountryRank : null,
          totalCountries: leaderboard.length,
        });
        setLoading(false);
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadError(errorToMessage(err, t) || t("errors.NETWORK"));
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [sessionLoading, isAuthenticated, profile?.countryCode, retryTick, t]);

  return (
    <div className="phone-shell relative flex flex-col overflow-hidden">
      <FitnessWallpaper softVignette />

      <AppHeader
        backHref="/welcome"
        backLabel={t("nav.back")}
        title={
          <span className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-full bg-amber-500/20 ring-2 ring-amber-400/30">
            <Globe className="h-3.5 w-3.5 text-amber-400" />
          </div>
            <span>{t("nav.leaderboard")}</span>
          </span>
        }
      />

      <main className="relative z-10 flex min-h-0 flex-1 flex-col overflow-y-auto">
        {leaderboardHidden && isAuthenticated && (
          <div className="px-4 pt-3">
            <InlineAlert
              variant="info"
              message={`${t("leaderboard.hidden_self")} — ${t("leaderboard.hidden_self.desc")}`}
            />
          </div>
        )}
        {loading ? (
          <div className="flex flex-1 items-center justify-center">
            <div className="flex flex-col items-center gap-4">
              <div className="relative h-12 w-12">
                <div className="absolute inset-0 animate-spin rounded-full border-2 border-amber-400/20 border-t-amber-400" />
                <div className="absolute inset-1 animate-spin rounded-full border-2 border-amber-400/10 border-b-amber-400" style={{ animationDirection: "reverse", animationDuration: "1.5s" }} />
              </div>
              <p className="text-sm font-medium text-zinc-500 animate-pulse">{t("leaderboard.loading")}</p>
            </div>
          </div>
        ) : loadError ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
            <p className="text-sm text-zinc-300" role="alert">
              {loadError}
            </p>
            <button
              type="button"
              className="touch-44 rounded-full bg-white/10 px-4 text-sm text-white"
              onClick={bumpRetry}
            >
              {t("common.retry")}
            </button>
          </div>
        ) : data ? (
          <>
            {/* Podyum */}
            <section className="animate-in animate-in--2 mt-4 px-4">
              <div className="relative overflow-hidden rounded-2xl border-2 border-white/[0.12] bg-zinc-900/80 p-4 backdrop-blur-md shadow-2xl shadow-black/30">
                {/* Arka plan ışıltısı */}
                <div className="absolute -right-12 -top-12 h-32 w-32 rounded-full bg-amber-500/10 blur-3xl" />

                {/* Başlık */}
                <div className="relative mb-4 flex items-center justify-center gap-2">
                  <Trophy className="h-5 w-5 text-amber-400" />
                  <h2 className="text-sm font-bold tracking-widest text-zinc-400">
                    {t("leaderboard.top_countries")}
                  </h2>
                  <Sparkles className="h-4 w-4 text-amber-400/60" />
                </div>

                {/* Podyum basamakları */}
                <div className="flex items-end justify-center gap-2 px-1">
                  {data.leaderboard[1] && (
                    <PodiumStep
                      entry={data.leaderboard[1]}
                      rank={2}
                      barHeight="4rem"
                      delay={300}
                      usersLabel={t("leaderboard.country_users", { count: data.leaderboard[1].userCount })}
                      lang={lang}
                    />
                  )}
                  {data.leaderboard[0] && (
                    <PodiumStep
                      entry={data.leaderboard[0]}
                      rank={1}
                      barHeight="6rem"
                      delay={150}
                      usersLabel={t("leaderboard.country_users", { count: data.leaderboard[0].userCount })}
                      lang={lang}
                    />
                  )}
                  {data.leaderboard[2] && (
                    <PodiumStep
                      entry={data.leaderboard[2]}
                      rank={3}
                      barHeight="3rem"
                      delay={450}
                      usersLabel={t("leaderboard.country_users", { count: data.leaderboard[2].userCount })}
                      lang={lang}
                    />
                  )}
                </div>
              </div>
            </section>

            {/* Sıralama listesi */}
            <section className="animate-in animate-in--3 mt-4 flex-1 px-4 pb-8">
              <div className="relative overflow-hidden rounded-2xl border-2 border-white/[0.12] bg-zinc-900/80 p-3 backdrop-blur-md shadow-2xl shadow-black/30">
                {/* Başlık satırı */}
                <div className="mb-3 flex items-center justify-between border-b border-white/[0.08] px-2 pb-2">
                  <div className="flex items-center gap-2">
                    <TrendingUp className="h-3.5 w-3.5 text-zinc-500" />
                    <span className="text-[10px] font-semibold tracking-wider text-zinc-500">
                      {t("leaderboard.all_countries")}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <Zap className="h-3 w-3 text-orange-400/60" />
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                      {t("leaderboard.streak_column")}
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  {data.leaderboard.slice(3).map((entry, i) => {
                    const rank = i + 4;
                    const isUser = entry.countryCode === data.userCountry;
                    return (
                      <div
                        key={entry.countryCode}
                        className={`group relative overflow-hidden rounded-xl border-2 px-3 py-2.5 transition-all duration-300 ${
                          isUser
                            ? "border-purple-500/40 bg-gradient-to-r from-purple-500/15 to-purple-500/5 shadow-lg shadow-purple-500/15"
                            : "border-white/[0.08] bg-white/[0.04] hover:border-white/[0.15] hover:bg-white/[0.08] hover:shadow-lg hover:shadow-black/15"
                        }`}
                      >
                        {/* Hover parlaması */}
                        <div className="absolute -right-8 -top-8 h-16 w-16 rounded-full bg-white/10 opacity-0 transition-opacity duration-500 group-hover:opacity-100 blur-xl" />

                        <div className="relative flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            {/* Sıra numarası */}
                            <div className="flex h-7 w-7 items-center justify-center">
                              <span className="text-xs font-bold text-zinc-500">{rank}</span>
                            </div>

                            {/* Bayrak */}
                            <div className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full ring-2 ring-white/15 transition-all duration-300 group-hover:ring-2 group-hover:ring-amber-400/40">
                              <FlagImage flagCode={entry.flagCode} size={36} />
                            </div>

                            {/* Ülke bilgisi */}
                            <div>
                              <div className="flex items-center gap-1.5">
                                <span className="text-sm font-semibold text-zinc-200 transition-colors duration-300 group-hover:text-white">
                                  {entry.countryName}
                                </span>
                                {isUser && (
                                  <span className="rounded-full bg-purple-500/20 px-1.5 py-0.5 text-[9px] font-bold text-purple-300 ring-1 ring-purple-400/20">
                                    {t("leaderboard.you")}
                                  </span>
                                )}
                              </div>
                              <p className="text-[10px] text-zinc-500">{t("leaderboard.country_users", { count: entry.userCount })}</p>
                            </div>
                          </div>

                          {/* Streak */}
                          <div className="flex items-center gap-1.5">
                            <Flame className="h-3.5 w-3.5 text-orange-400/70 transition-all duration-300 group-hover:scale-125 group-hover:text-orange-300" />
                            <span className="text-sm font-bold text-orange-300">
                              {formatStreak(entry.totalStreak, lang)}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Alt bilgi */}
                <div className="mt-4 flex items-center justify-center gap-2 border-t border-white/[0.08] pt-3">
                  <Globe className="h-3 w-3 text-zinc-600" />
                  <p className="text-[10px] text-zinc-600">
                    {t("leaderboard.countries_competing", { count: data.totalCountries })}
                  </p>
                  <span className="text-zinc-700">·</span>
                  <ChevronUp className="h-3 w-3 text-zinc-600" />
                  <p className="text-[10px] font-medium text-zinc-500">
                    {t("leaderboard.your_rank", { rank: data.userCountryRank ?? "—" })}
                  </p>
                </div>
              </div>
            </section>
          </>
        ) : (
          <div className="flex flex-1 items-center justify-center">
            <EmptyState
              title={t("leaderboard.empty.title")}
              subtitle={t("leaderboard.empty.subtitle")}
              icon={<Globe className="h-5 w-5" aria-hidden />}
            />
          </div>
        )}
      </main>

      {/* Podyum yükselme animasyonu */}
      <style jsx>{`
        @keyframes podiumRise {
          0% {
            opacity: 0;
            transform: translateY(60px) scale(0.8);
          }
          100% {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .group {
            animation: none !important;
          }
        }
      `}</style>
    </div>
  );
}
