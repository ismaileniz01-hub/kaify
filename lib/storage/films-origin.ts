/** Address of the bucket with the exercise films: its name is a part of the host. Null while no bucket is set. */
export function filmsOrigin(): string | null {
  const endpoint = process.env.FILMS_BUCKET_ENDPOINT;
  const bucket = process.env.FILMS_BUCKET_NAME;
  if (!endpoint || !bucket) return null;
  try {
    return `https://${bucket}.${new URL(endpoint).host}`;
  } catch {
    return null;
  }
}
