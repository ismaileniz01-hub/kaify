import films from "./exercise-films.json";

/** Every film is stored twice: with the Turkish words in the picture, and without any words for all other languages. */
const WORDS_IN_PICTURE = "tr";
const CLEAN = "-clean";

export type ExerciseFilm = {
  /** Signed in people are sent on to the stored file. */
  video: string;
  poster: string;
  /** The film has no words of its own: `FilmWords` writes those of this film id over it. */
  words: string | null;
};

const IDS = new Set<string>(Object.values(films));

export function isFilmId(id: string): boolean {
  return IDS.has(id.endsWith(CLEAN) ? id.slice(0, -CLEAN.length) : id);
}

/** The long film of an exercise: the movement, the grip, the usual mistake and the muscles. `key` is that of the library, with or without its prefix. */
export function filmOf(key: string, lang: string): ExerciseFilm | null {
  // Off until the files are in the storage bucket.
  if (process.env.NEXT_PUBLIC_EXERCISE_FILMS !== "1") return null;
  const id = (films as Record<string, string>)[key.replace(/^library\.ex\./, "")];
  if (!id) return null;
  const isClean = lang !== WORDS_IN_PICTURE;
  return { video: `/api/media/film/${id}${isClean ? CLEAN : ""}`, poster: `/films/${id}.webp`, words: isClean ? id : null };
}

/** The licences ask for these names wherever the films are shown. */
export const FILM_CREDITS =
  "human-muscle-rig © 2026 Robin Neubauer, licensed under CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Adapted from BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International (https://dbarchive.biosciencedbc.jp/en/bodyparts3d/). Shoes: punkduck, CC BY 3.0 (https://creativecommons.org/licenses/by/3.0/). Shape and colours were changed for these films.";
