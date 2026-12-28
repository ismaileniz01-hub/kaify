# Exercise films

Every exercise of the library has a film of 20 seconds (1080x1920): the movement, the grip, the usual mistake,
wrong beside right, and the muscles. They were drawn for Kaify in Blender and take the place of the camera check,
which is shelved (`IS_CAMERA_ON` in `lib/form-coach/camera.ts`; its code stays).

## How it works

- `lib/exercise-films.json` links each library key to a film id. Some exercises share a film.
- The opening pictures are in `public/films/<id>.webp`.
- The films (about 0.7 GB) are not in this repository. They belong in a private S3 bucket as `films/<id>.mp4`.
- `GET /api/media/film/<id>` answers signed in people with a redirect to a link that works for one hour.
- Without the switch, in another language than Turkish (the words are drawn into the picture), or when a film
  cannot be loaded, the app shows the short silent loop from `public/demos` as before.

## Switching the films on

1. Create a Railway storage bucket in the project (private, $0.015 per GB and month in December 2026).
2. Upload the compressed films as `films/<id>.mp4` with content type `video/mp4`.
3. Give the web service these variables, with the **read-only** keys of the bucket:
   `FILMS_BUCKET_ENDPOINT`, `FILMS_BUCKET_NAME`, `FILMS_BUCKET_REGION`, `FILMS_BUCKET_ACCESS_KEY_ID`,
   `FILMS_BUCKET_SECRET_ACCESS_KEY`.
4. Set `NEXT_PUBLIC_EXERCISE_FILMS=1` and deploy (it is read when the app is built).
5. Open an exercise in Turkish, tap the picture: the film must start, with sound and controls.

## Credits

The licences of the figure and the shoes ask for the names in `FILM_CREDITS`. The exercise sheet shows them
wherever a film can be opened. Keep that line.
