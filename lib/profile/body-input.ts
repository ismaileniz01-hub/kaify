import type { UnitSystem } from "@/lib/lang-context";
import { KG_PER_LB } from "@/lib/units";

/** Same limits as profileUpdateSchema. */
const HEIGHT_CM = { min: 50, max: 280 };
const WEIGHT_KG = { min: 20, max: 500 };
const CM_PER_INCH = 2.54;

const within = (value: number, { min, max }: { min: number; max: number }) =>
  Number.isFinite(value) && value >= min && value <= max ? value : null;

const number = (raw: string) => Number.parseFloat(raw.replace(",", "."));

/** "171" in centimetres, `5'7"` in feet and inches. */
export function formatHeight(cm: number | null, unit: UnitSystem): string {
  if (!cm) return "";
  if (unit === "metric") return String(cm);
  const inches = Math.round(cm / CM_PER_INCH);
  return `${Math.floor(inches / 12)}'${inches % 12}"`;
}

/** One decimal at most, written with the language's own decimal mark. */
export function formatWeight(kg: number | null, unit: UnitSystem, locale: string): string {
  if (!kg) return "";
  const value = unit === "metric" ? kg : kg / KG_PER_LB;
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 1, useGrouping: false }).format(value);
}

/** Whole centimetres, or null when the text is not a height we can store. */
export function parseHeight(raw: string, unit: UnitSystem): number | null {
  const text = raw.trim();
  if (unit === "metric") {
    if (!/^\d+([.,]\d+)?\s*(cm)?$/i.test(text)) return null;
    // "1.71" is a height in metres.
    const value = number(text);
    return within(Math.round(value < 3 ? value * 100 : value), HEIGHT_CM);
  }
  const match = text.match(/^(\d+)\s*(?:'|’|′|ft|feet|\s)\s*(?:(\d+(?:[.,]\d+)?)\s*(?:"|”|″|''|in|inches)?)?$/i) ?? text.match(/^(\d)$/);
  if (!match) return null;
  const inches = match[2] ? number(match[2]) : 0;
  if (inches >= 12) return null;
  return within(Math.round((Number(match[1]) * 12 + inches) * CM_PER_INCH), HEIGHT_CM);
}

/** Kilograms with one decimal, or null when the text is not a weight. */
export function parseWeight(raw: string, unit: UnitSystem): number | null {
  const text = raw.trim();
  if (!/^\d+([.,]\d+)?\s*(kg|lbs?)?$/i.test(text)) return null;
  const value = number(text);
  const kg = unit === "metric" ? value : value * KG_PER_LB;
  return within(Math.round(kg * 10) / 10, WEIGHT_KG);
}
