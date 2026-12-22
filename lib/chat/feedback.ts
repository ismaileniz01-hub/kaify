export const FEEDBACK_REASONS = ["robotic", "missed_point", "wrong_info", "too_long"] as const;
export type FeedbackReason = (typeof FEEDBACK_REASONS)[number];
