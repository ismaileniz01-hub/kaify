import type { CSSProperties } from "react";
import { EMBLEM_PARTS, EMBLEM_VIEW_BOX } from "./emblem-shape";

/** The brand emblem: Kai as a flexed arm, the other three coaches on his back. Decorative by default. */
export function KaifyEmblem({
  size = 28,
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
      viewBox={EMBLEM_VIEW_BOX}
      width={size}
      height={size}
      className={className}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
      style={{ overflow: "visible", flex: "none" }}
    >
      {EMBLEM_PARTS.map(({ fill, d }) => (
        <path key={fill} fill={fill} fillRule="evenodd" d={d} />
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
  /** Hide the emblem where the emblem already stands next to the word. */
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
        gap: "0.6em",
        lineHeight: 1,
        whiteSpace: "nowrap",
        // The name reads left to right in every language.
        direction: "ltr",
        fontSize: size,
        ...style,
      }}
    >
      {emblem && <KaifyEmblem size="2em" />}
      <span aria-hidden className="kaify-mark__word" style={{ display: "inline-flex", alignItems: "baseline" }}>
        <b style={{ fontWeight: 640, letterSpacing: "0.3em", marginRight: "-0.3em" }}>KAIFY</b>
        <em style={AI_GRADIENT}>AI</em>
      </span>
    </span>
  );
}
