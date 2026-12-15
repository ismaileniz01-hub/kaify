import type { CSSProperties } from "react";

/** The four coaches, in emblem order: top, right, bottom, left. */
export const KAIFY_COACH_COLORS = ["#ff5c61", "#3ddc97", "#5aa9ff", "#a98bff"] as const;

const DOTS: ReadonlyArray<readonly [number, number]> = [
  [10, 3.4],
  [16.6, 10],
  [10, 16.6],
  [3.4, 10],
];

/** The brand emblem: four coach dots in a diamond. Decorative by default. */
export function KaifyEmblem({
  size = 20,
  className,
  title,
}: {
  size?: number | string;
  className?: string;
  /** Give a title only where the emblem stands alone and carries meaning. */
  title?: string;
}) {
  return (
    <svg
      viewBox="0 0 20 20"
      width={size}
      height={size}
      className={className}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
      style={{ overflow: "visible", flex: "none" }}
    >
      {DOTS.map(([cx, cy], i) => (
        <circle key={i} cx={cx} cy={cy} r={2.7} fill={KAIFY_COACH_COLORS[i]} />
      ))}
    </svg>
  );
}

const AI_GRADIENT: CSSProperties = {
  fontStyle: "normal",
  fontWeight: 700,
  letterSpacing: "0.14em",
  marginLeft: "0.42em",
  background: "linear-gradient(100deg,#d9ccff,#a98bff 45%,#7cc0ff)",
  WebkitBackgroundClip: "text",
  backgroundClip: "text",
  color: "transparent",
};

/**
 * Emblem + "KAIFY AI" wordmark. Sized by font-size: pass `size` in px or set
 * font-size on the parent. The accessible name is always "Kaify AI".
 */
export function KaifyMark({
  size,
  className,
  emblem = true,
  style,
}: {
  size?: number;
  className?: string;
  /** Hide the dots where the emblem already stands next to the word. */
  emblem?: boolean;
  style?: CSSProperties;
}) {
  return (
    <span
      className={className}
      role="img"
      aria-label="Kaify AI"
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: "0.7em",
        lineHeight: 1,
        whiteSpace: "nowrap",
        // The name reads left to right in every language.
        direction: "ltr",
        fontSize: size,
        ...style,
      }}
    >
      {emblem && <KaifyEmblem size="1.45em" />}
      <span aria-hidden className="kaify-mark__word" style={{ display: "inline-flex", alignItems: "baseline" }}>
        <b style={{ fontWeight: 640, letterSpacing: "0.3em", marginRight: "-0.3em" }}>KAIFY</b>
        <em style={AI_GRADIENT}>AI</em>
      </span>
    </span>
  );
}
