import { z } from "zod";
import { STEP_SOURCES } from "@/lib/health/step-merge";

/** An IANA zone name such as Europe/Istanbul, checked by Intl. */
export const timeZoneSchema = z
  .string()
  .min(1)
  .max(64)
  .refine((value) => {
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: value });
      return true;
    } catch {
      return false;
    }
  }, "Unknown time zone");

export const stepEntriesBodySchema = z.object({
  entries: z
    .array(
      z.object({
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        steps: z.number().int().min(0).max(100_000),
        source: z.enum(STEP_SOURCES).default("manual"),
        timeZone: timeZoneSchema.optional(),
      }),
    )
    .min(1)
    .max(31),
});

export type StepEntriesBody = z.infer<typeof stepEntriesBodySchema>;
