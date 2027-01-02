import type { UnitSystem } from "@/lib/lang-context";

/** Everything is stored in kilograms; these turn it into what the member chose in Settings, and back. */
export const KG_PER_LB = 0.45359237;
export const LB_PER_KG = 1 / KG_PER_LB;

export const weightUnit = (unit: UnitSystem): "kg" | "lb" => (unit === "imperial" ? "lb" : "kg");

/** Body weight and totals: the plain figure in the member's unit. */
export const weightIn = (kg: number, unit: UnitSystem): number => (unit === "imperial" ? kg * LB_PER_KG : kg);

/** A load on the bar as it is read: 44 lb, not 44.09; 20.4 kg, not 20.41. */
export const loadIn = (kg: number, unit: UnitSystem): number =>
  unit === "imperial" ? Math.round(kg * LB_PER_KG * 2) / 2 : Math.round(kg * 10) / 10;

/** Two decimals, as the database keeps it, so that 225 lb comes back as 225 lb. */
export const loadToKg = (value: number, unit: UnitSystem): number =>
  unit === "imperial" ? Math.round(value * KG_PER_LB * 100) / 100 : value;

export const formatLoad = (kg: number, unit: UnitSystem): string => `${loadIn(kg, unit)} ${weightUnit(unit)}`;

/** The smallest usual step and the highest load that can be saved (500 kg). */
export const LOAD_STEP: Record<UnitSystem, number> = { metric: 2.5, imperial: 5 };
export const LOAD_MAX: Record<UnitSystem, number> = { metric: 500, imperial: 1100 };

/** The labels are written with "(kg)" in every language. */
export const loadLabel = (label: string, unit: UnitSystem): string =>
  unit === "imperial" ? label.replace(/[(（][^)）]*[)）]/, "(lb)") : label;
