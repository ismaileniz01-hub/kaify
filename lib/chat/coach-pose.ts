import type { ContactId } from "@/lib/contacts";

/** What the coach is doing: idle, writing a reply, or just answered. */
export type CoachPose = "idle" | "typing" | "sent";

/*
 * From public/avatars: "1" is the thinking pose (hand on chin, "…" cloud),
 * "2" the presenting pose. alex-typing.png is the arms-crossed idle art
 * despite its name, so Alex thinks in "alex 1". Maya's usual art already
 * carries the thinking cloud, so at rest she presents instead; otherwise
 * every old message would look as if she were still writing.
 */
const POSES: Partial<Record<ContactId, { idle?: string; typing: string; sent: string }>> = {
  alex: { typing: "/avatars/alex 1.webp", sent: "/avatars/alex 2.webp" },
  maya: {
    idle: "/avatars/dr maya 2.webp",
    typing: "/avatars/dr maya 1.webp",
    sent: "/avatars/dr maya 2.webp",
  },
  leo: { typing: "/avatars/leo-1.webp", sent: "/avatars/leo-2.webp" },
};

/**
 * The coach's art for a pose. Kai keeps their unlocked level art
 * (`idleSrc`) throughout.
 */
export function coachPoseSrc(coachId: ContactId, pose: CoachPose, idleSrc: string): string {
  const art = POSES[coachId];
  if (!art) return idleSrc;
  if (pose === "idle") return art.idle ?? idleSrc;
  return art[pose];
}

export function latestCoachMessageId(
  messages: readonly { id: string; from: string }[],
): string | null {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    if (messages[i].from === "coach") return messages[i].id;
  }
  return null;
}

/**
 * The Snapchat-style figure at the bottom left: it pops up in the writing
 * pose while the coach writes, switches to the answered pose when they
 * stop, lingers, then slips away.
 */
export type PresenceState = "hidden" | "typing" | "sent" | "leaving";
export type PresenceEvent = "typing-start" | "typing-stop" | "linger-over" | "left";

export function nextPresence(state: PresenceState, event: PresenceEvent): PresenceState {
  switch (event) {
    case "typing-start":
      return "typing";
    case "typing-stop":
      return state === "typing" ? "sent" : state;
    case "linger-over":
      return state === "sent" ? "leaving" : state;
    case "left":
      return state === "leaving" ? "hidden" : state;
  }
}

type Writing = { from: string; streaming?: boolean; fresh?: boolean; written?: boolean };

/** Waiting for the reply, or still putting its words on the page. */
export function isBeingWritten(m: Writing): boolean {
  return m.from === "coach" && Boolean(m.streaming || (m.fresh && !m.written));
}

export function isCoachWriting(messages: readonly Writing[]): boolean {
  return messages.some(isBeingWritten);
}
