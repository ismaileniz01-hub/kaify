import { describe, expect, it } from "vitest";
import {
  coachPoseSrc,
  isCoachWriting,
  latestCoachMessageId,
  nextPresence,
} from "@/lib/chat/coach-pose";

describe("coach poses", () => {
  it("maps each coach's thinking and presenting art", () => {
    expect(coachPoseSrc("alex", "typing", "/a.webp")).toBe("/avatars/alex 1.webp");
    expect(coachPoseSrc("alex", "sent", "/a.webp")).toBe("/avatars/alex 2.webp");
    expect(coachPoseSrc("alex", "idle", "/a.webp")).toBe("/a.webp");
    expect(coachPoseSrc("maya", "typing", "/m.webp")).toBe("/avatars/dr maya 1.webp");
    expect(coachPoseSrc("leo", "typing", "/l.webp")).toBe("/avatars/leo-1.webp");
    expect(coachPoseSrc("leo", "sent", "/l.webp")).toBe("/avatars/leo-2.webp");
    expect(coachPoseSrc("kai", "typing", "/kai-3.png")).toBe("/kai-3.png");
  });

  it("rests Maya in the presenting pose, not the thinking cloud", () => {
    expect(coachPoseSrc("maya", "idle", "/avatars/maya.webp")).toBe("/avatars/dr maya 2.webp");
  });

  it("finds the newest coach message", () => {
    expect(latestCoachMessageId([{ id: "1", from: "coach" }, { id: "2", from: "user" }])).toBe("1");
    expect(latestCoachMessageId([{ id: "u", from: "user" }])).toBeNull();
  });
});

describe("coach presence", () => {
  it("pops up writing, switches when the coach stops, lingers, then leaves", () => {
    let s = nextPresence("hidden", "typing-start");
    expect(s).toBe("typing");
    s = nextPresence(s, "typing-stop");
    expect(s).toBe("sent");
    s = nextPresence(s, "linger-over");
    expect(s).toBe("leaving");
    expect(nextPresence(s, "left")).toBe("hidden");
  });

  it("comes back to writing whenever the coach writes again", () => {
    expect(nextPresence("sent", "typing-start")).toBe("typing");
    expect(nextPresence("leaving", "typing-start")).toBe("typing");
  });

  it("ignores events that do not apply", () => {
    expect(nextPresence("hidden", "typing-stop")).toBe("hidden");
    expect(nextPresence("typing", "linger-over")).toBe("typing");
    expect(nextPresence("sent", "left")).toBe("sent");
  });

  it("knows when the coach is writing", () => {
    expect(isCoachWriting([{ from: "coach", streaming: true }])).toBe(true);
    expect(isCoachWriting([{ from: "coach", fresh: true }])).toBe(true);
    expect(isCoachWriting([{ from: "coach", fresh: true, written: true }])).toBe(false);
    expect(isCoachWriting([{ from: "coach" }, { from: "user", streaming: true }])).toBe(false);
  });
});
