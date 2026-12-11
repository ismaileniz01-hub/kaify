import type { ContactId } from "@/lib/contacts";

/** What the coach is doing: idle, preparing a reply, or just answered. */
export type CoachPose = "idle" | "typing" | "sent";

/*
 * From public/avatars: "1" is the thinking pose (hand on chin, "…" cloud),
 * "2" the presenting pose. alex-typing.png is the arms-crossed idle art
 * despite its name, so Alex thinks in "alex 1".
 */
const POSES: Partial<Record<ContactId, { typing: string; sent: string }>> = {
  alex: { typing: "/avatars/alex 1.webp", sent: "/avatars/alex 2.webp" },
  maya: { typing: "/avatars/dr maya 1.webp", sent: "/avatars/dr maya 2.webp" },
  leo: { typing: "/avatars/leo-1.webp", sent: "/avatars/leo-2.webp" },
};

/**
 * The coach's art for a pose. Alex, Maya and Leo have a thinking pose while
 * they prepare a reply and a presenting pose once it lands; Kai keeps their
 * unlocked level art (`idleSrc`) throughout.
 */
export function coachPoseSrc(coachId: ContactId, pose: CoachPose, idleSrc: string): string {
  const art = POSES[coachId];
  if (!art || pose === "idle") return idleSrc;
  return art[pose];
}

/** Coach bubbles show their pose only beside the newest coach message. */
export function messagePose(
  msg: { id: string; from: string; streaming?: boolean },
  latestCoachId: string | null,
): CoachPose {
  if (msg.from !== "coach" || msg.id !== latestCoachId) return "idle";
  return msg.streaming ? "typing" : "sent";
}

export function latestCoachMessageId(
  messages: readonly { id: string; from: string }[],
): string | null {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    if (messages[i].from === "coach") return messages[i].id;
  }
  return null;
}
