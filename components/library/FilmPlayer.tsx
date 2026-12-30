"use client";

import { useEffect, useRef, useState } from "react";
import { DemoVideo } from "@/components/library/DemoVideo";
import { FilmWords } from "@/components/library/FilmWords";
import type { ExerciseFilm } from "@/lib/exercise-films";

type Props = { film: ExerciseFilm; exerciseKey: string; label: string };

/** The long film of an exercise with its music. When it cannot be loaded, the short loop takes its place. */
export function FilmPlayer({ film, exerciseKey, label }: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const [isMissing, setIsMissing] = useState(false);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // Refused in low power mode: the play button is there.
    void video.current?.play()?.catch(() => undefined);
  }, [film.video]);

  if (isMissing) return <DemoVideo exerciseKey={exerciseKey} label={label} />;
  return (
    <>
    <video
      ref={video}
      className="demo-video lb-film"
      data-wide={false}
      src={film.video}
      poster={film.poster}
      controls
      // Over the whole screen the browser shows the film alone, without the words of this page.
      controlsList={film.words ? "nofullscreen nodownload" : undefined}
      disablePictureInPicture={Boolean(film.words)}
      loop
      playsInline
      preload="metadata"
      aria-label={label}
      onError={() => setIsMissing(true)}
    />
    {film.words ? <FilmWords id={film.words} name={label} video={video} /> : null}
    </>
  );
}
