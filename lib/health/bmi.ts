/** Body mass index (WHO adult bands), used for the signup feedback screen. */

export type BmiBand = "very_low" | "low" | "healthy" | "high" | "very_high";
export type BmiTone = "green" | "orange" | "red";

/** kg / m², rounded to one decimal. NaN when the inputs are out of range. */
export function computeBmi(heightCm: number, weightKg: number): number {
  if (!Number.isFinite(heightCm) || !Number.isFinite(weightKg)) return Number.NaN;
  if (heightCm < 50 || heightCm > 280 || weightKg < 20 || weightKg > 500) return Number.NaN;
  const meters = heightCm / 100;
  return Math.round((weightKg / (meters * meters)) * 10) / 10;
}

/** WHO cut-offs: <16 · 16–18.5 · 18.5–25 · 25–30 · ≥30. */
export function bmiBand(bmi: number): BmiBand {
  if (bmi < 16) return "very_low";
  if (bmi < 18.5) return "low";
  if (bmi < 25) return "healthy";
  if (bmi < 30) return "high";
  return "very_high";
}

export function bmiTone(band: BmiBand): BmiTone {
  if (band === "healthy") return "green";
  if (band === "low" || band === "high") return "orange";
  return "red";
}

/** Marker position on a 15–40 scale, as 0–100 %. */
export function bmiScalePercent(bmi: number): number {
  const min = 15;
  const max = 40;
  return Math.min(100, Math.max(0, ((bmi - min) / (max - min)) * 100));
}
