import { filmsOrigin } from "@/lib/storage/films-origin";
import { signedUrl } from "@/lib/storage/signed-url";

/** Longer than anybody pauses a film of 20 seconds. */
const LINK_SECONDS = 60 * 60;

/** A link to the stored film that works for an hour, or null while no bucket is set. */
export function filmLink(id: string): string | null {
  const origin = filmsOrigin();
  const accessKeyId = process.env.FILMS_BUCKET_ACCESS_KEY_ID;
  const secretAccessKey = process.env.FILMS_BUCKET_SECRET_ACCESS_KEY;
  if (!origin || !accessKeyId || !secretAccessKey) return null;
  return signedUrl({
    origin,
    key: `films/${id}.mp4`,
    region: process.env.FILMS_BUCKET_REGION || "auto",
    accessKeyId,
    secretAccessKey,
    expiresInSeconds: LINK_SECONDS,
  });
}
