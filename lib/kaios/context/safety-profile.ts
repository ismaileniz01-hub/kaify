import { ApiError } from "@/lib/api/errors";
import { logger } from "@/lib/logger";

type ReadResult<T> = {
  data: T;
  error: { message: string; code?: string } | null;
};

/**
 * K-043: the profile row carries allergies and health conditions. Prompt
 * builders used to ignore the read's error, so a database hiccup made both
 * fields silently vanish from the prompt and the coach answered as if the
 * user had none. Such reads go through here: one retry for a transient
 * failure, then the request fails instead of answering without them.
 *
 * A missing row is not an error (use maybeSingle): there is nothing to drop.
 */
export async function readSafetyProfile<T>(
  label: string,
  run: () => PromiseLike<ReadResult<T>>,
): Promise<T> {
  let res = await run();
  if (res.error) {
    logger.warn("[safety-profile] read failed; retrying", {
      label,
      code: res.error.code,
      error: res.error.message,
    });
    res = await run();
  }
  if (res.error) {
    logger.error("[safety-profile] read failed twice; refusing to answer without it", {
      label,
      code: res.error.code,
      error: res.error.message,
    });
    throw new ApiError(
      "SERVICE_UNAVAILABLE",
      "Your profile could not be loaded. Please try again in a moment.",
    );
  }
  return res.data;
}
