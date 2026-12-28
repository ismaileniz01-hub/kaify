export type DeviceKind = "phone" | "computer" | "unknown";

const SYSTEMS: [RegExp, string, DeviceKind][] = [
  [/iPhone|iPod/, "iPhone", "phone"],
  [/iPad/, "iPad", "phone"],
  [/Android/, "Android", "phone"],
  [/Windows/, "Windows", "computer"],
  [/Mac OS X|Macintosh/, "Mac", "computer"],
  [/CrOS/, "ChromeOS", "computer"],
  [/Linux/, "Linux", "computer"],
];

// Order matters: Edge and Opera also say "Chrome", Chrome also says "Safari".
const BROWSERS: [RegExp, string][] = [
  [/KaifyNative/i, "Kaify"],
  [/Edg(?:e|A|iOS)?\//, "Edge"],
  [/OPR\/|Opera/, "Opera"],
  [/SamsungBrowser\//, "Samsung Internet"],
  [/Firefox\/|FxiOS\//, "Firefox"],
  [/Chrome\/|CriOS\//, "Chrome"],
  [/Safari\//, "Safari"],
];

/** A short name for a signed-in device, from the browser's own description. */
export function describeDevice(userAgent: string | null | undefined): {
  label: string | null;
  kind: DeviceKind;
} {
  const ua = userAgent ?? "";
  const system = SYSTEMS.find(([pattern]) => pattern.test(ua));
  if (!system) return { label: null, kind: "unknown" };
  const browser = BROWSERS.find(([pattern]) => pattern.test(ua));
  return { label: browser ? `${system[1]} · ${browser[1]}` : system[1], kind: system[2] };
}
