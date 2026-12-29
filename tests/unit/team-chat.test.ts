import { describe, expect, it } from "vitest";
import { meetingIsOpen, toTeamMessage } from "@/components/chat/team/use-team-chat";
import { canUseTeamChat } from "@/lib/billing/team-chat-access";
import { lastSevenDaysFacts } from "@/lib/kaios/council/week-facts";
import type { CalorieDayDTO } from "@/lib/services/analytics.service";
import { parseTeamDecisionText, readTeamDecision, teamDecisionText } from "@/lib/team/decision";
import { nextTeamMeetingDate, teamMeetingWeekKey } from "@/lib/team/meeting-week";
import type { ChatMessageDTO } from "@/lib/types/domain.types";

const row = (over: Partial<ChatMessageDTO>) =>
  ({ id: "m1", sender: "coach", coachId: "alex", content: "Hi", createdAt: "2026-12-29T10:00:00Z", payload: null, ...over }) as ChatMessageDTO;

describe("Team Chat", () => {
  it("belongs to Pro and Premium, without any other condition", () => {
    expect(["pro", "premium_max"].map(canUseTeamChat)).toEqual([true, true]);
    expect(["essential", "trial", "", null, undefined].map(canUseTeamChat)).toEqual([false, false, false, false, false]);
  });

  it("reads the decision in every shape the model may answer with", () => {
    expect(readTeamDecision({ summary: "  Sleep first. ", priorities: ["- Bed at 23:00", { text: "Friday: legs" }, "", 4, "third", "fourth"] })).toEqual({
      summary: "Sleep first.",
      priorities: ["Bed at 23:00", "Friday: legs", "third"],
    });
    expect(readTeamDecision("One easy week.")).toEqual({ summary: "One easy week.", priorities: [] });
    expect(readTeamDecision({ priorities: ["Walk daily"] })).toEqual({ summary: "Walk daily", priorities: [] });
    for (const nothing of [null, false, true, "", "  ", {}, [], { summary: 3 }]) expect(readTeamDecision(nothing)).toBeNull();
  });

  it("keeps the decision readable as plain text", () => {
    const decision = { summary: "Sleep first.", priorities: ["Bed at 23:00", "Friday: legs"] };
    expect(teamDecisionText(decision)).toBe("Sleep first.\n• Bed at 23:00\n• Friday: legs");
    expect(parseTeamDecisionText(teamDecisionText(decision))).toEqual(decision);
  });

  it("shows the member's own messages as theirs and the decision as a card", () => {
    expect(toTeamMessage(row({ sender: "user", coachId: "kai" })).from).toBe("user");
    expect(toTeamMessage(row({})).decision).toBeNull();
    const card = toTeamMessage(row({ coachId: "kai", content: "Rest.\n• Walk", payload: { intent: "council_decision" } }));
    expect(card.decision).toEqual({ summary: "Rest.", priorities: ["Walk"] });
  });

  it("knows whether this week's meeting has begun and when the next one opens", () => {
    const tuesday = new Date("2026-12-29T12:00:00Z");
    expect(teamMeetingWeekKey(tuesday)).toBe("2026-12-27");
    expect(nextTeamMeetingDate(tuesday).toISOString()).toBe("2027-01-03T00:00:00.000Z");
    const open = toTeamMessage(row({ createdAt: "2026-12-27T00:00:01Z" }));
    const old = toTeamMessage(row({ createdAt: "2026-12-26T23:59:59Z" }));
    expect(meetingIsOpen([old], tuesday)).toBe(false);
    expect(meetingIsOpen([old, open], tuesday)).toBe(true);
    expect(meetingIsOpen([{ ...open, from: "user" }], tuesday)).toBe(false);
  });

  it("tells the team about the whole week", () => {
    const day = (over: Partial<CalorieDayDTO>) =>
      ({ foodLogged: false, caloriesConsumed: 0, calorieGoal: 2000, proteinG: 0, waterLiters: 0, workoutsCompleted: 0, ...over }) as CalorieDayDTO;
    const month = [
      day({ workoutsCompleted: 5 }), // eight days ago: not part of it
      day({ foodLogged: true, caloriesConsumed: 1800, proteinG: 100, waterLiters: 2, workoutsCompleted: 1 }),
      day({ foodLogged: true, caloriesConsumed: 2200, proteinG: 120, waterLiters: 1 }),
      day({}), day({ workoutsCompleted: 1 }), day({}), day({}), day({}),
    ];
    expect(lastSevenDaysFacts({ monthHistory: month, weightTrendKg: -0.4 })).toBe(
      "last_7_days: workouts 2, food logged 2 of 7 days, average 2000 kcal (goal 2000), average protein 110 g, average water 1.5 L, weight -0.4 kg since the last weigh-in",
    );
    expect(lastSevenDaysFacts({ monthHistory: undefined, weightTrendKg: null })).toBe("");
  });
});
