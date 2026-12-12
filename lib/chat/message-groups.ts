export type ChatGroupPosition = {
  /** First message of a run from the same sender (gets group spacing above). */
  first: boolean;
  /** Last message of the run (shows the avatar and the bubble tail). */
  last: boolean;
};

/** Consecutive messages from the same sender form one visual group. */
export function chatGroupPosition<T extends { from: string }>(
  messages: readonly T[],
  index: number,
): ChatGroupPosition {
  const current = messages[index];
  if (!current) return { first: true, last: true };
  const previous = messages[index - 1];
  const next = messages[index + 1];
  return {
    first: !previous || previous.from !== current.from,
    last: !next || next.from !== current.from,
  };
}

const TAIL_RADIUS = "6px";
const JOIN_RADIUS = "6px";
const RADIUS = "18px";

/**
 * Bubble corners. A run from one sender reads as one block: on the avatar
 * side, corners that meet a neighbour in the run are tight, the run's own top
 * stays round, and the last bubble's bottom corner holds the tail.
 */
export function chatBubbleRadius(side: "coach" | "user", last: boolean, first = true): string {
  const top = first ? RADIUS : JOIN_RADIUS;
  const bottom = last ? TAIL_RADIUS : JOIN_RADIUS;
  return side === "coach"
    ? `${top} ${RADIUS} ${RADIUS} ${bottom}`
    : `${RADIUS} ${top} ${bottom} ${RADIUS}`;
}
