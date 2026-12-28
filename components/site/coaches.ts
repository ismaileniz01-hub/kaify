/** The four coaches, in the order the site always shows them. */
export const COACHES = [
  { id: "alex", name: "Alex" },
  { id: "maya", name: "Maya" },
  { id: "leo", name: "Leo" },
  { id: "kai", name: "Kai" },
] as const;

export type CoachId = (typeof COACHES)[number]["id"];

export const coachName = (id: CoachId) => COACHES.find((coach) => coach.id === id)!.name;
