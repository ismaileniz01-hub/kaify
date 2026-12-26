"use client";

import { useEffect, useRef, useState } from "react";
import { demoOf } from "@/lib/exercise-demo";

type Props = { exerciseKey: string; /** What the film shows, for people who cannot see it. Without it the film is decoration. */ label?: string; className?: string };

/** The film of an exercise done right: an athlete with lines on the body, in a loop, without sound. */
export function DemoVideo({ exerciseKey, label, className = "" }: Props) {
  const demo = demoOf(exerciseKey);
  const video = useRef<HTMLVideoElement>(null);
  const [isCalm, setIsCalm] = useState(false);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setIsCalm(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const element = video.current;
    if (!element) return;
    // React does not write the attribute that phones look for before they let a film run by itself.
    element.muted = true;
    // Refused in low power mode: the first picture stays.
    if (!isCalm) void element.play()?.catch(() => undefined);
  }, [demo?.video, isCalm]);

  if (!demo) return null;
  return (
    <video
      key={demo.video}
      ref={video}
      className={`demo-video ${className}`}
      data-wide={demo.isWide}
      src={demo.video}
      poster={demo.poster}
      muted
      loop
      playsInline
      disablePictureInPicture
      // Whoever wants less motion starts the film.
      controls={isCalm}
      preload="metadata"
      aria-label={label}
      aria-hidden={label ? undefined : true}
      tabIndex={isCalm ? undefined : -1}
    />
  );
}
