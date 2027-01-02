# Exercise films

Every exercise of the library has a film of 20 seconds (1080x1920): the movement, the grip, the usual mistake,
wrong beside right, and the muscles. They were drawn for Kaify in Blender and take the place of the camera check,
which is shelved (`IS_CAMERA_ON` in `lib/form-coach/camera.ts`; its code stays).

## How it works

- `lib/exercise-films.json` links each library key to a film id. Some exercises share a film.
- The opening pictures are in `public/films/<id>.webp`.
- Every film exists twice: `films/<id>.mp4` has the Turkish words in the picture, `films/<id>-clean.mp4` has no words
  and serves all other languages. The files (about 1.2 GB) are not in this repository; they belong in a private S3 bucket.
- `components/library/FilmWords.tsx` writes the words over the film without words, in time with it:
  - `lib/film-words/films/<id>.json` says which lines a film uses and where its marks are, ten times a second;
  - `lib/film-words/text/<lang>.json` holds the 465 lines of that language, in the order of `en.json`;
  - names of muscles and headings come from `lib/form-coach/text`, the name of the exercise from `lib/lang`.
- These films have no full-screen button: a browser would show the film there without the words. The sheet fills the
  screen already. (iPhone keeps its own button.)
- `GET /api/media/film/<id>` answers signed in people with a redirect to a link that works for one hour.
- Without the switch, or when a film cannot be loaded, the app shows the short silent loop from `public/demos` as before.

## Switching the films on

1. Create a Railway storage bucket in the project (private, $0.015 per GB and month in December 2026).
2. Upload the compressed films as `films/<id>.mp4` and `films/<id>-clean.mp4` with content type `video/mp4`.
3. Give the web service these variables, with the **read-only** keys of the bucket:
   `FILMS_BUCKET_ENDPOINT`, `FILMS_BUCKET_NAME`, `FILMS_BUCKET_REGION`, `FILMS_BUCKET_ACCESS_KEY_ID`,
   `FILMS_BUCKET_SECRET_ACCESS_KEY`.
4. Set `NEXT_PUBLIC_EXERCISE_FILMS=1` and deploy (it is read when the app is built).
5. Open an exercise in Turkish and in another language, tap the picture: the film must start, with sound and controls.

## Credits

The licences of the figure and the shoes ask for the names in `FILM_CREDITS`. The exercise sheet shows them
wherever a film can be opened. Keep that line.
