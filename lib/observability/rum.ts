import { z } from "zod";

/**
 * K-117: after leaving Vercel (and its Speed Insights) there was no real-user
 * performance data. Browsers now send sampled Core Web Vitals to /api/rum,
 * which writes them as structured `rum.vital` log lines (Railway logs). No
 * user id, cookie or IP is stored; the path is reduced to a route shape.
 */

export const RUM_SAMPLE_RATE = 0.1;
export const RUM_MAX_BODY_BYTES = 2 * 1024;

export const rumVitalSchema = z.object({
  name: z.enum(["LCP", "INP", "CLS", "FCP", "TTFB"]),
  value: z.number().finite().min(0).max(600_000),
  rating: z.enum(["good", "needs-improvement", "poor"]),
  path: z.string().min(1).max(300),
  navigationType: z.string().max(40).optional(),
});

export type RumVital = z.infer<typeof rumVitalSchema>;

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

/** "/u/1234/chat?x=1" → "/u/:id/chat": no query, no ids, no emails. */
export function routeShape(path: string): string {
  const bare = path.split(/[?#]/)[0] ?? "/";
  return (
    bare
      .replace(UUID, ":id")
      .split("/")
      .map((segment) => (/\d/.test(segment) || segment.includes("@") || segment.length > 40 ? ":id" : segment))
      .join("/")
      .slice(0, 120) || "/"
  );
}
