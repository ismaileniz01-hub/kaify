/**
 * Phones with little memory or few cores get a lighter set of decorative
 * loops (the styles key off html[data-perf="lite"]). Everything that carries
 * meaning still moves the same; only extras such as drifting glows, the grid
 * drift and the chart's travelling light are left out, so these phones keep
 * a steady frame rate.
 *
 * Browsers report memory rounded (0.5, 1, 2, 4, 8 GB) and only some report
 * it at all; iPhones report neither low value, and they run all of it.
 */
export type DeviceHints = {
  deviceMemory?: number;
  hardwareConcurrency?: number;
};

export function isLowEndDevice(hints: DeviceHints): boolean {
  const memory = hints.deviceMemory;
  const cores = hints.hardwareConcurrency;
  if (typeof memory === "number" && memory > 0 && memory <= 2) return true;
  if (typeof cores === "number" && cores > 0 && cores <= 4) return true;
  return false;
}

/** Marks the page lite on a low-end phone. Safe to call more than once. */
export function applyPerfTier(): void {
  if (typeof window === "undefined" || typeof navigator === "undefined") return;
  if (isLowEndDevice(navigator as Navigator & DeviceHints)) {
    document.documentElement.dataset.perf = "lite";
  }
}
