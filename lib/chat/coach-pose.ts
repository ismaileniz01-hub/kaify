import type { ContactId } from "@/lib/contacts";

/** What the coach is doing: idle, preparing a reply, or just answered. */
export type CoachPose = "idle" | "typing" | "sent";

const POSES: Partial<Record<ContactId, { typing: string; sent: string }>> = {
  alex: { typing: "/avatars/alex-typing.png", sent: "/avatars/alex-sent.png" },
  maya: { typing: "/avatars/dr maya 1.png", sent: "/avatars/dr maya 2.png" },
  leo: { typing: "/avatars/leo-1.png", sent: "/avatars/leo-2.png" },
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
