/**
 * K-045: PostgREST puts `.in()` filters in the URL. A page of 500–1000 UUIDs
 * is 19–37 KB of query string, past the gateway's URL limit, so the request
 * failed and callers silently used defaults (e.g. reminders "on" for users who
 * had turned them off). Lists are split into chunks small enough for any URL
 * limit; a failed chunk throws instead of looking like "no rows".
 */
export const IN_LIST_CHUNK = 100;

export function chunkList<T>(items: readonly T[], size = IN_LIST_CHUNK): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

type Result<R> = { data: R[] | null; error: { message: string } | null };

/** Runs one query per chunk of ids and concatenates the rows. */
export async function selectInChunks<R>(
  label: string,
  ids: readonly string[],
  run: (chunk: string[]) => PromiseLike<Result<R>>,
): Promise<R[]> {
  const rows: R[] = [];
  for (const chunk of chunkList(ids)) {
    const { data, error } = await run(chunk);
    if (error) throw new Error(`${label}: ${error.message}`);
    if (data) rows.push(...data);
  }
  return rows;
}
