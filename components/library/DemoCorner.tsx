"use client";

import { useEffect, useState } from "react";
import { Maximize2, Minimize2 } from "lucide-react";
import { DemoVideo } from "@/components/library/DemoVideo";
import { demoOf } from "@/lib/exercise-demo";

type Props = {
  exerciseKey: string;
  label: string;
  /** Every new rep makes room for the picture of the person again. */
  reps: number;
};

/** The right way in a corner of the camera picture. A tap makes it larger, but never so large that it hides the counter. */
export function DemoCorner({ exerciseKey, label, reps }: Props) {
  const [isLarge, setIsLarge] = useState(false);
  useEffect(() => setIsLarge(false), [reps]);
  if (!demoOf(exerciseKey)) return null;
  const Icon = isLarge ? Minimize2 : Maximize2;
  return (
    <button
      type="button"
      className="fc-demo"
      data-large={isLarge}
      aria-label={label}
      aria-expanded={isLarge}
      onClick={(event) => {
        // Not a tap on a person in the picture.
        event.stopPropagation();
        setIsLarge(!isLarge);
      }}
    >
      <DemoVideo exerciseKey={exerciseKey} />
      <Icon aria-hidden />
    </button>
  );
}
