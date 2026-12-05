import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { logger } from "@/lib/logger";

/**
 * K-069: personal data that outlived account deletion. FK cascades remove the
 * user's own rows, but these kept identifying data:
 *  - paddle_customers / creem_customers keep the row for billing
 *    reconciliation (user_id SET NULL) but also kept the email;
 *  - cost_alerts named the user in metadata (no FK);
 *  - Sender.net kept waitlist / newsletter subscribers.
 * Run before auth.users is deleted (afterwards user_id is already NULL).
 * Each step is best effort: a failure is logged and returned, it does not
 * stop the deletion the user asked for.
 */
export type ErasureFailure = { step: string; message: string };

export async function eraseResidualPersonalData(
  userId: string,
  email: string | null,
): Promise<ErasureFailure[]> {
  const db = createAdminSupabaseClient() as unknown as SupabaseClient;
  const failures: ErasureFailure[] = [];
  const fail = (step: string, message: string) => {
    failures.push({ step, message });
    logger.error("account.erasure step failed", { userId, step, error: message });
  };

  for (const table of ["paddle_customers", "creem_customers"]) {
    const { error } = await db.from(table).update({ email: "" }).eq("user_id", userId);
    if (error) fail(`${table}.email`, error.message);
  }

  const { error: alertsError } = await db
    .from("cost_alerts")
    .delete()
    .eq("metadata->>userId", userId);
  if (alertsError) fail("cost_alerts", alertsError.message);

  if (email) {
    const message = await removeSenderSubscriber(email);
    if (message) fail("sender.net", message);
  }

  return failures;
}

/** Deletes the address from Sender.net. Returns an error message, or null. */
async function removeSenderSubscriber(email: string): Promise<string | null> {
  const apiKey = process.env.SENDER_API_KEY;
  if (!apiKey || apiKey.includes("YOUR_") || apiKey.includes("_here")) return null;
  try {
    const res = await fetch("https://api.sender.net/v2/subscribers", {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({ subscribers: [email] }),
      signal: AbortSignal.timeout(5_000),
    });
    // 404: the address was never subscribed.
    if (res.ok || res.status === 404) return null;
    return `HTTP ${res.status}`;
  } catch (error) {
    return error instanceof Error ? error.message : "unknown";
  }
}
