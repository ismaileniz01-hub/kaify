"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { FILM_HEIGHT, FILM_WIDTH, FilmWordsPainter } from "@/lib/film-words/draw";
import { loadFilmWords } from "@/lib/film-words/load";
import type { FilmText } from "@/lib/film-words/types";
import { useLang } from "@/lib/lang-context";

type Props = { id: string; name: string; video: RefObject<HTMLVideoElement | null> };

/** Writes the words over a film that has none, in the language of the reader and in time with the picture. */
export function FilmWords({ id, name, video }: Props) {
  const { lang } = useLang();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [text, setText] = useState<FilmText | null>(null);

  useEffect(() => {
    const film = video.current;
    const surface = canvas.current;
    const context = surface?.getContext("2d");
    if (!film || !surface || !context) return;
    let isOver = false;
    let frame = 0;
    let painter: FilmWordsPainter | null = null;

    const paint = () => {
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      const [width, height] = [film.clientWidth, film.clientHeight];
      const size = [Math.round(width * ratio), Math.round(height * ratio)] as const;
      if (surface.width !== size[0] || surface.height !== size[1]) [surface.width, surface.height] = size;
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.clearRect(0, 0, surface.width, surface.height);
      if (!painter || !film.readyState) return;
      // The film keeps its shape inside the player.
      const scale = Math.min(width / FILM_WIDTH, height / FILM_HEIGHT) * ratio;
      context.setTransform(scale, 0, 0, scale, (surface.width - FILM_WIDTH * scale) / 2, (surface.height - FILM_HEIGHT * scale) / 2);
      painter.draw(film.currentTime);
    };
    const run = () => {
      cancelAnimationFrame(frame);
      paint();
      if (!film.paused && !film.ended) frame = requestAnimationFrame(run);
    };
    const events = ["play", "pause", "seeked", "loadeddata", "timeupdate"] as const;
    for (const event of events) film.addEventListener(event, run);
    const resize = new ResizeObserver(run);
    resize.observe(film);

    loadFilmWords(id, lang, name)
      .then(async ({ script, text: words }) => {
        if (isOver) return;
        setText(words);
        const family = getComputedStyle(surface).fontFamily;
        painter = new FilmWordsPainter(context, script, words, family);
        run();
        const letters = [words.wrong, words.right, words.strain, ...words.badge, ...words.pins, ...words.captions.flatMap(({ tag, big, small }) => [tag, big, small])].join("");
        await Promise.allSettled([600, 700, 800].map((weight) => document.fonts.load(`${weight} 40px ${family}`, letters)));
        painter.forgetSizes();
        if (!isOver) run();
      })
      // Without the words the film still shows the movement.
      .catch(() => undefined);

    return () => {
      isOver = true;
      cancelAnimationFrame(frame);
      resize.disconnect();
      for (const event of events) film.removeEventListener(event, run);
    };
  }, [id, lang, name, video]);

  return (
    <>
      <canvas ref={canvas} className="lb-film-words" aria-hidden />
      <ul className="sr-only">
        {text?.captions.map(({ tag, big, small }) => <li key={tag + big}>{`${tag}: ${big}. ${small}.`}</li>)}
      </ul>
    </>
  );
}
