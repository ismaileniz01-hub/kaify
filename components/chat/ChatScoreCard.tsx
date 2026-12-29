"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import { celebrate } from "@/components/app-ui/celebrate";
import { ScoreRadar } from "@/components/chat/ScoreRadar";
import type { MuscleRadar } from "@/lib/chat/muscle-radar";
import { useLang } from "@/lib/lang-context";

export type ScoreCategory = { key: string; score: number; maxScore: number; color: string };

/**
 * Leo's physique score: the ring fills and the muscles open as a shape over the
 * last scan (bars when the photo shows too few for a shape). When the score is
 * up on the last scan a chip says by how much, with confetti if this reply just
 * arrived.
 */
export function ChatScoreCard({
  overallScore,
  categories,
  radar,
  previousScore,
  fresh = false,
  primary,
  primaryLight,
}: {
  overallScore: number;
  categories: ScoreCategory[];
  radar: MuscleRadar | null;
  previousScore: number | null;
  fresh?: boolean;
  primary: string;
  primaryLight: string;
}) {
  const { t } = useLang();
  const ref = useRef<HTMLDivElement>(null);
  const delta = previousScore == null ? null : overallScore - previousScore;

  useEffect(() => {
    if (!fresh || delta == null || delta <= 0) return;
    const timer = window.setTimeout(
      () => celebrate(ref.current, { colors: [primary, primaryLight, "#ffffff", "#ffc861"] }),
      700,
    );
    return () => window.clearTimeout(timer);
    // Once, for the reply that just landed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      ref={ref}
      className="chat-card-unfold chat-score mt-2 overflow-hidden rounded-2xl"
      style={{ backgroundColor: "var(--ink-1)", border: "1px solid var(--ink-line)" }}
    >
      <div className="flex items-center gap-3 p-3" style={{ borderBottom: "1px solid var(--ink-line)" }}>
        <div
          className="chat-score__ring flex h-14 w-14 items-center justify-center rounded-full text-lg font-semibold text-white"
          style={{ "--score": overallScore, "--ring": primary } as CSSProperties}
        >
          {overallScore}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-white">{t("analysis.score")}</p>
          <p className="text-xs text-zinc-400">{t("analysis.overall")}</p>
        </div>
        {delta != null && delta !== 0 ? (
          <span
            className="chat-score__delta"
            data-trend={delta > 0 ? "up" : "down"}
            aria-label={t("chat.score.change", { delta: delta > 0 ? `+${delta}` : `${delta}` })}
          >
            {delta > 0 ? `▲ +${delta}` : `▼ ${delta}`}
          </span>
        ) : null}
      </div>
      {radar ? <ScoreRadar radar={radar} /> : <div className="flex flex-col gap-2 p-3">
        {categories.map((cat, i) => (
          <div key={cat.key} className="flex items-center gap-2">
            <span className="w-24 truncate text-[11px] text-zinc-400">{t(cat.key)}</span>
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-zinc-800">
              <div
                className="chat-score__bar h-full rounded-full"
                style={
                  {
                    width: `${(cat.score / cat.maxScore) * 100}%`,
                    backgroundColor: cat.color,
                    "--i": i,
                  } as CSSProperties
                }
              />
            </div>
            <span className="w-10 text-end text-[11px] font-bold" style={{ color: cat.color }}>
              {cat.score}
            </span>
          </div>
        ))}
      </div>}
    </div>
  );
}
