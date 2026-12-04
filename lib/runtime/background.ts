import { after } from "next/server";
import { logger } from "@/lib/logger";

/**
 * K-099: outbox, usage-ledger and analytics writes were fire-and-forget
 * (`void promise`). On a deploy, Railway sends SIGTERM and Next closes the
 * server once requests finish, so a write still in flight was lost. The write
 * now starts at once as before, but is also handed to Next's `after()`, whose
 * work Next awaits during graceful shutdown. Outside a request scope (cron
 * scripts, tests) `after()` throws and the write simply runs unattached.
 */
export function keepAliveUntilDone(label: string, work: Promise<unknown>): void {
  const guarded = work.then(
    () => undefined,
    (error: unknown) => {
      logger.warn(`${label} failed`, {
        error: error instanceof Error ? error.message : "unknown",
      });
    },
  );
  try {
    after(guarded);
  } catch {
    // Not inside a request: nothing to attach to.
  }
}
