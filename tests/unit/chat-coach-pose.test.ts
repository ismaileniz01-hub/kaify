import { describe, expect, it } from "vitest";
import { coachPoseSrc, latestCoachMessageId, messagePose } from "@/lib/chat/coach-pose";

describe("coach poses", () => {
  it("maps each coach's thinking and presenting art", () => {
    expect(coachPoseSrc("alex", "typing", "/a.webp")).toBe("/avatars/alex 1.webp");
    expect(coachPoseSrc("alex", "sent", "/a.webp")).toBe("/avatars/alex 2.webp");
    expect(coachPoseSrc("maya", "typing", "/m.webp")).toBe("/avatars/dr maya 1.webp");
    expect(coachPoseSrc("leo", "typing", "/l.webp")).toBe("/avatars/leo-1.webp");
    expect(coachPoseSrc("leo", "sent", "/l.webp")).toBe("/avatars/leo-2.webp");
    expect(coachPoseSrc("maya", "idle", "/m.webp")).toBe("/m.webp");
    expect(coachPoseSrc("kai", "typing", "/kai-3.png")).toBe("/kai-3.png");
  });

  it("poses only the newest coach message", () => {
    const rows = [
      { id: "1", from: "coach" },
      { id: "2", from: "user" },
      { id: "3", from: "coach", streaming: true },
      { id: "4", from: "user" },
    ];
    const latest = latestCoachMessageId(rows);
    expect(latest).toBe("3");
    expect(messagePose(rows[2], latest)).toBe("typing");
    expect(messagePose({ ...rows[2], streaming: false }, latest)).toBe("sent");
    expect(messagePose(rows[0], latest)).toBe("idle");
    expect(messagePose(rows[1], latest)).toBe("idle");
    expect(latestCoachMessageId([{ id: "u", from: "user" }])).toBeNull();
  });
});
