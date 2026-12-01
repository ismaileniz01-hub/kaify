"use client";

import { useEffect, useRef, useState } from "react";
import { bmiBand, bmiScalePercent, bmiTone, type BmiBand } from "@/lib/health/bmi";
import { useLang } from "@/lib/lang-context";
import styles from "./BmiFlash.module.css";

const EMOJI: Record<BmiBand, string> = {
  very_low: "🚨",
  low: "⚠️",
  healthy: "💪",
  high: "⚠️",
  very_high: "🚨",
};

/** How long the result stays on screen before the wizard moves on. */
export const BMI_FLASH_MS = 2600;
const COUNT_UP_MS = 900;
const SCALE_TICKS = [18.5, 25, 30] as const;

type Props = {
  bmi: number;
  onDone: () => void;
};

/** Short animated BMI result between the body step and the next one. Tap to skip. */
export function BmiFlash({ bmi, onDone }: Props) {
  const { t } = useLang();
  const band = bmiBand(bmi);
  const tone = bmiTone(band);
  const [shown, setShown] = useState(0);
  const [marker, setMarker] = useState(0);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  useEffect(() => {
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      setShown(bmi);
      setMarker(bmiScalePercent(bmi));
    } else {
      const start = performance.now();
      let frame = 0;
      const tick = (now: number) => {
        const p = Math.min(1, (now - start) / COUNT_UP_MS);
        const eased = 1 - Math.pow(1 - p, 3);
        setShown(Math.round(bmi * eased * 10) / 10);
        if (p < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
      const markerTimer = window.setTimeout(() => setMarker(bmiScalePercent(bmi)), 60);
      const doneTimer = window.setTimeout(() => doneRef.current(), BMI_FLASH_MS);
      return () => {
        cancelAnimationFrame(frame);
        window.clearTimeout(markerTimer);
        window.clearTimeout(doneTimer);
      };
    }
    const doneTimer = window.setTimeout(() => doneRef.current(), BMI_FLASH_MS);
    return () => window.clearTimeout(doneTimer);
  }, [bmi]);

  return (
    <button
      type="button"
      className={`${styles.flash} ${styles[tone]}`}
      onClick={() => doneRef.current()}
      aria-live="polite"
      aria-label={`${t("signup.bmi.label")} ${bmi.toFixed(1)}. ${t(`signup.bmi.band.${band}` as "signup.bmi.band.healthy")}`}
    >
      <span className={styles.halo} aria-hidden />
      <span className={styles.label}>{t("signup.bmi.label")}</span>
      <span className={styles.value}>{shown.toFixed(1)}</span>
      <span className={styles.badge}>
        <span className={styles.emoji} aria-hidden>
          {EMOJI[band]}
        </span>
        {t(`signup.bmi.band.${band}` as "signup.bmi.band.healthy")}
      </span>
      <span className={styles.scale} aria-hidden>
        <span className={styles.marker} style={{ left: `${marker}%` }} />
      </span>
      <span className={styles.scaleLabels} aria-hidden>
        {SCALE_TICKS.map((tick) => (
          <span key={tick} style={{ left: `${bmiScalePercent(tick)}%` }}>
            {tick}
          </span>
        ))}
      </span>
      <span className={styles.note}>{t(`signup.bmi.note.${tone}` as "signup.bmi.note.green")}</span>
      <span className={styles.progress} aria-hidden>
        <span className={styles.progressFill} style={{ animationDuration: `${BMI_FLASH_MS}ms` }} />
      </span>
    </button>
  );
}
