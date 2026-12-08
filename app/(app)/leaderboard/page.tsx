"use client";

import type { CSSProperties } from "react";
import { useCallback, useEffect, useState } from "react";
import { Globe } from "lucide-react";
import { InlineAlert } from "@/components/InlineAlert";
import { useLang } from "@/lib/lang-context";
import { formatNumber } from "@/lib/i18n/format";
import { useSession } from "@/lib/session-context";
import { apiGet } from "@/lib/api/client";
import { errorToMessage } from "@/lib/i18n/api-error";
import { useOfflineRetry } from "@/hooks/useOfflineRetry";
import type { UserSettingsDTO } from "@/lib/services/settings.service";
import { getCountryName } from "@/lib/country-names";
import type { CountryLeaderboardDTO } from "@/lib/types/domain.types";
import { AppHeader } from "@/components/navigation/AppHeader";
import { FlagImage } from "@/components/FlagImage";
import { EmptyState } from "@/components/EmptyState";
import { Figure } from "@/components/app-ui/Figure";
import { resolveApiPath } from "@/lib/api/client";
import { Podium } from "@/components/leaderboard/Podium";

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

type Lang = Parameters<typeof formatNumber>[1];

/** The signed-in user's country: its rank and streak total, read at a glance. */
function YourCountry({ data, lang }: { data: CountryLeaderboardData; lang: Lang }) {
  const { t } = useLang();
  const rank = data.userCountryRank;
  const entry = rank ? data.leaderboard[rank - 1] : undefined;
  if (!rank || !entry) return null;
  return (
    <section className="ink-panel lr-you ink-enter" aria-label={t("leaderboard.your_rank", { rank })}>
      <div className="lr-you__flag" aria-hidden>
        <FlagImage flagCode={entry.flagCode} size={44} className="h-full w-full object-cover" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="ink-heading truncate">{entry.countryName}</p>
        <p className="ink-meta mt-0.5">{t("leaderboard.country_users", { count: entry.userCount })}</p>
      </div>
      <div className="lr-you__rank">
        <Figure value={rank} format={(n) => `#${formatNumber(Math.round(n), lang)}`} size="lg" />
        <span className="ink-meta">/ {formatNumber(data.totalCountries, lang)}</span>
      </div>
    </section>
  );
}

function CountryRow({
  entry,
  rank,
  max,
  isUser,
  lang,
}: {
  entry: CountryEntry;
  rank: number;
  max: number;
  isUser: boolean;
  lang: Lang;
}) {
  const { t } = useLang();
  const share = max > 0 ? Math.max(0.02, entry.totalStreak / max) : 0;
  return (
    <li
      className="lr-row"
      data-user={isUser || undefined} data-top={rank <= 3 || undefined}
      data-rank={rank <= 3 ? rank : undefined}
    >
      <span className="lr-row__rank">{String(rank).padStart(2, "0")}</span>
      <span className="lr-row__flag" aria-hidden>
        <FlagImage flagCode={entry.flagCode} size={32} className="h-full w-full object-cover" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="lr-row__name">{entry.countryName}</span>
          {isUser ? <span className="lr-row__you">{t("leaderboard.you")}</span> : null}
        </span>
        <span className="lr-row__bar" style={{ "--share": share } as CSSProperties} aria-hidden />
        <span className="ink-meta block">{t("leaderboard.country_users", { count: entry.userCount })}</span>
      </span>
      <span className="lr-row__streak">{formatNumber(entry.totalStreak, lang)}</span>
    </li>
  );
}

function LoadingRows() {
  const { t } = useLang();
  return (
    <div className="ink-panel lr-list" aria-busy="true">
      <p className="sr-only" role="status">{t("leaderboard.loading")}</p>
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="lr-row" aria-hidden>
          <span className="lr-row__rank">{String(i + 1).padStart(2, "0")}</span>
          <span className="lr-row__flag ink-skeleton" />
          <span className="flex-1">
            <span className="ink-skeleton block h-3 w-28" />
            <span className="ink-skeleton mt-2 block h-2 w-16" />
          </span>
        </div>
      ))}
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

  const max = data?.leaderboard[0]?.totalStreak ?? 0;
  // With three or more countries the top three stand on the podium and the
  // list continues from fourth place.
  const podiumCount = data && data.leaderboard.length >= 3 ? 3 : 0;

  return (
    <div className="phone-shell relative flex flex-col overflow-hidden">
      <AppHeader backHref="/welcome" backLabel={t("nav.back")} title={t("nav.leaderboard")} />

      <main className="lr-board flex min-h-0 flex-1 flex-col overflow-y-auto">
        {leaderboardHidden && isAuthenticated && (
          <InlineAlert
            variant="info"
            message={`${t("leaderboard.hidden_self")} — ${t("leaderboard.hidden_self.desc")}`}
          />
        )}
        {loading ? (
          <LoadingRows />
        ) : loadError ? (
          <div className="ink-panel lr-error">
            <p className="ink-label" role="alert">
              {loadError}
            </p>
            <button type="button" className="ink-button" onClick={bumpRetry}>
              {t("common.retry")}
            </button>
          </div>
        ) : data && data.leaderboard.length > 0 ? (
          <>
            <YourCountry data={data} lang={lang} />

            <Podium top={data.leaderboard.slice(0, podiumCount)} userCountry={data.userCountry} lang={lang} />

            <section className="ink-enter" style={{ "--i": 1 } as CSSProperties} aria-labelledby="lr-list-title">
              <header className="lr-list__head">
                <h2 id="lr-list-title" className="ink-kicker">
                  {t("leaderboard.all_countries")}
                </h2>
                <span className="ink-kicker">{t("leaderboard.streak_column")}</span>
              </header>
              <ol className="ink-panel lr-list" start={podiumCount + 1}>
                {data.leaderboard.slice(podiumCount).map((entry, i) => (
                  <CountryRow
                    key={entry.countryCode}
                    entry={entry}
                    rank={podiumCount + i + 1}
                    max={max}
                    isUser={entry.countryCode === data.userCountry}
                    lang={lang}
                  />
                ))}
              </ol>
              <p className="ink-meta lr-foot">
                {t("leaderboard.countries_competing", { count: data.totalCountries })}
              </p>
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
    </div>
  );
}
