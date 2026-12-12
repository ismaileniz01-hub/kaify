"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { Download, Flame, Share2, X } from "lucide-react";
import { toPng } from "html-to-image";
import { KAI_LEVEL_AVATARS, type KaiLevel } from "@/lib/kai-level";
import { useLang } from "@/lib/lang-context";
import { MotionDialog } from "@/components/ui/MotionDialog";
import {
  cardTrail,
  dailyWorkout,
  goalProgress,
  numberSize,
  type ShareStyle,
} from "@/lib/streak/share-card";

type StreakCardProps = {
  open: boolean;
  streak: number;
  longestStreak?: number;
  kaiLevel: KaiLevel;
  /** Today's goal percent, the same number as the home ring's centre. */
  goalPercent?: number | null;
  /** Workouts logged today; the daily target is one. */
  workoutsToday?: number | null;
  userName?: string;
  onClose: () => void;
};

/** The card is drawn at story size / 3 and exported at 3x: 1080 × 1920. */
const CARD_W = 360;
const CARD_H = 640;
const STYLES: ShareStyle[] = ["poster", "kai", "sticker"];

function dataUrlToBlob(dataUrl: string): Blob {
  const [head, body] = dataUrl.split(",");
  const mime = /:(.*?);/.exec(head)?.[1] ?? "image/png";
  const bytes = atob(body);
  const arr = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) arr[i] = bytes.charCodeAt(i);
  return new Blob([arr], { type: mime });
}

function useCardScale(open: boolean) {
  const [scale, setScale] = useState(0.8);
  useEffect(() => {
    if (!open) return;
    const fit = () => {
      const w = Math.min(window.innerWidth - 32, 384) / CARD_W;
      const h = (window.innerHeight - 250) / CARD_H;
      setScale(Math.max(0.4, Math.min(1, w, h)));
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [open]);
  return scale;
}

function Trail({ goalPercent, label, gid }: { goalPercent: number | null; label: string; gid: string }) {
  const trail = useMemo(() => cardTrail(goalProgress(goalPercent)), [goalPercent]);
  const run = `${trail.lit} ${trail.length + 1}`;
  return (
    <div className="ssc__trail">
      <svg viewBox="0 0 312 112" width="312" height="112" aria-hidden="true">
        <defs>
          <linearGradient id={`${gid}-run`} x1="0" y1="1" x2="1" y2="0">
            <stop offset="0" stopColor="#ffd3a8" />
            <stop offset="1" stopColor="#ff8a3d" />
          </linearGradient>
        </defs>
        {/* Presentation attributes, not classes: the PNG export keeps them. */}
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d={trail.path} stroke="rgba(247,244,255,0.16)" strokeWidth={3} strokeDasharray="1 7" />
          <path
            d={trail.path}
            stroke="rgba(255,138,61,0.28)"
            strokeWidth={12}
            strokeDasharray={run}
            className="ssc__trail-run"
          />
          <path
            d={trail.path}
            stroke={`url(#${gid}-run)`}
            strokeWidth={4}
            strokeDasharray={run}
            className="ssc__trail-run"
          />
        </g>
        {trail.ticks.map((p, i) => (
          <circle key={i} cx={p.x} cy={p.y} r={2.2} fill={p.lit ? "#ffffff" : "rgba(247,244,255,0.22)"} />
        ))}
        <circle cx={trail.end.x} cy={trail.end.y} r={5} fill="none" stroke="#ffc861" strokeWidth={2} strokeDasharray="3 3" />
        <g className="ssc__here">
          <circle cx={trail.here.x} cy={trail.here.y} r={11} fill="rgba(255,138,61,0.25)" />
          <circle cx={trail.here.x} cy={trail.here.y} r={6} fill="#ffffff" stroke="#ff8a3d" strokeWidth={3} />
        </g>
      </svg>
      <span className="ssc__trail-from" style={{ left: trail.start.x, top: trail.start.y + 12 }}>
        {label}
      </span>
      {trail.progress < 0.8 ? (
        <span className="ssc__trail-to" style={{ left: trail.end.x, top: trail.end.y - 26 }}>
          100%
        </span>
      ) : null}
      <span className="ssc__trail-here" style={{ left: Math.min(286, Math.max(26, trail.here.x)), top: trail.here.y - 38 }}>
        {goalPercent == null ? "–" : `${Math.round(goalPercent)}%`}
      </span>
    </div>
  );
}

export function StreakCard({
  open,
  streak,
  longestStreak = 0,
  kaiLevel,
  goalPercent = null,
  workoutsToday = null,
  onClose,
}: StreakCardProps) {
  const { lang, t } = useLang();
  const cardRef = useRef<HTMLDivElement>(null);
  const gid = useId().replace(/:/g, "");
  const scale = useCardScale(open);
  const [style, setStyle] = useState<ShareStyle>("poster");
  const [busy, setBusy] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [copied, setCopied] = useState(false);

  const best = Math.max(longestStreak, streak);
  const goalText = goalPercent == null ? "–" : String(Math.round(goalPercent));
  const unit = t("streak.days");
  const date = useMemo(() => {
    try {
      return new Date().toLocaleDateString(lang, { day: "numeric", month: "short", year: "numeric" });
    } catch {
      return new Date().toISOString().slice(0, 10);
    }
  }, [lang]);

  // The export clones the card, and a cloned animation starts over from its
  // first frame; capturing switches them off so the PNG shows the end state.
  const render = useCallback(async () => {
    if (!cardRef.current) return null;
    setCapturing(true);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    try {
      return await toPng(cardRef.current, {
        pixelRatio: 3,
        width: CARD_W,
        height: CARD_H,
        cacheBust: true,
        ...(style === "sticker" ? {} : { backgroundColor: "#07050a" }),
      });
    } finally {
      setCapturing(false);
    }
  }, [style]);

  const fileName = `kaify-streak-${streak}-${style}.png`;

  const handleDownload = useCallback(async () => {
    setBusy(true);
    try {
      const dataUrl = await render();
      if (dataUrl) {
        const link = document.createElement("a");
        link.download = fileName;
        link.href = dataUrl;
        link.click();
      }
    } catch (err) {
      console.error("Failed to capture card:", err);
    }
    setBusy(false);
  }, [render, fileName]);

  const handleShare = useCallback(async () => {
    setBusy(true);
    try {
      const dataUrl = await render();
      if (dataUrl) {
        const blob = dataUrlToBlob(dataUrl);
        const file = new File([blob], fileName, { type: "image/png" });
        if (navigator.canShare?.({ files: [file] })) {
          await navigator.share({ title: `Kaify Ai · ${streak}`, files: [file] });
        } else {
          await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        }
      }
    } catch (err) {
      if (!(err instanceof DOMException && err.name === "AbortError")) {
        console.error("Failed to share:", err);
      }
    }
    setBusy(false);
  }, [render, fileName, streak]);

  const stats = (
    <dl className="ssc__stats">
      <div>
        <dt>{t("streak.card.best")}</dt>
        <dd>
          {best}
          <small> {unit}</small>
        </dd>
      </div>
      <div>
        <dt>Kai</dt>
        <dd>Lv.{kaiLevel}</dd>
      </div>
      {style === "kai" ? (
        <div>
          <dt>{t("streak.card.goal")}</dt>
          <dd>
            {goalText}
            {goalPercent == null ? null : <small>%</small>}
          </dd>
        </div>
      ) : (
        <div>
          <dt>{t("streak.card.workout")}</dt>
          <dd>{dailyWorkout(workoutsToday)}</dd>
        </div>
      )}
    </dl>
  );

  return (
    <MotionDialog
      open={open}
      onClose={onClose}
      labelledBy="streak-card-title"
      className="z-50 bg-black/85"
      panelClassName="relative flex w-full max-w-sm flex-col items-center gap-3"
      footer={
        <div className="flex w-full gap-3 px-1 pb-1">
          <button
            onClick={handleDownload}
            disabled={busy}
            className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full bg-white px-4 text-sm font-semibold text-black transition hover:bg-white/90 disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            {busy ? t("streak.generating") : t("streak.download")}
          </button>
          <button
            onClick={handleShare}
            disabled={busy}
            className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 text-sm font-semibold text-white transition hover:bg-white/10 disabled:opacity-50"
          >
            <Share2 className="h-4 w-4" />
            {copied ? t("common.copied") : t("streak.share")}
          </button>
        </div>
      }
    >
      <div className="flex w-full items-center justify-between gap-3">
        <div className="ssc-styles" role="radiogroup" aria-label={t("streak.card.style_label")}>
          {STYLES.map((s) => (
            <button
              key={s}
              type="button"
              role="radio"
              aria-checked={style === s}
              data-on={style === s || undefined}
              onClick={() => setStyle(s)}
            >
              {s === "kai" ? "Kai" : t(`streak.card.style.${s}`)}
            </button>
          ))}
        </div>
        <button
          onClick={onClose}
          className="touch-44 flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-zinc-400 transition hover:bg-white/20 hover:text-white"
          aria-label={t("common.close")}
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div
        className="ssc-stage"
        data-style={style}
        style={{ width: CARD_W * scale, height: CARD_H * scale }}
      >
        <div style={{ transform: `scale(${scale})`, transformOrigin: "top left", width: CARD_W, height: CARD_H }}>
          <div ref={cardRef} className="ssc" data-style={style} data-capturing={capturing || undefined} style={{ width: CARD_W, height: CARD_H }}>
            {style !== "sticker" ? <div className="ssc__bg" aria-hidden="true" /> : null}

            <header className="ssc__top">
              <span className="ssc__brand">
                <Image src="/kaify-logo.png" alt="" width={22} height={22} unoptimized />
                Kaify Ai
              </span>
              <span className="ssc__date">{date}</span>
            </header>

            {style === "poster" ? (
              <Image
                className="ssc__kai-peek"
                src={KAI_LEVEL_AVATARS[kaiLevel]}
                alt=""
                width={128}
                height={128}
                unoptimized
                priority
              />
            ) : null}

            {style === "kai" ? (
              <div className="ssc__kai-hero" aria-hidden="true">
                <Image src={KAI_LEVEL_AVATARS[kaiLevel]} alt="" width={250} height={250} unoptimized priority />
              </div>
            ) : null}

            <div className="ssc__hero">
              <p id="streak-card-title" className="ssc__kicker">
                <Flame className="h-3.5 w-3.5" fill="currentColor" strokeWidth={0} />
                {t("streak.daily").toLocaleUpperCase(lang)}
              </p>
              <p className="ssc__num" style={{ fontSize: numberSize(streak, style) }}>
                {streak}
                <span>{unit}</span>
              </p>
            </div>

            {style !== "kai" ? (
              <Trail
                goalPercent={goalPercent}
                label={t("streak.card.goal").toLocaleUpperCase(lang)}
                gid={gid}
              />
            ) : null}

            {stats}

            <footer className="ssc__foot">
              <span>kaifyai.org</span>
            </footer>
          </div>
        </div>
      </div>
      {style === "sticker" ? <p className="ssc-hint">{t("streak.card.sticker_hint")}</p> : null}
    </MotionDialog>
  );
}
