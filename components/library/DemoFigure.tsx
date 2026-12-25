import type { ReactNode } from "react";
import { DemoVideo } from "@/components/library/DemoVideo";
import { demoOf } from "@/lib/exercise-demo";

/** The film of an exercise as a large picture, with room for words on it. Nothing for an exercise without a film. */
export function DemoFigure({ exerciseKey, label, children }: { exerciseKey: string; label: string; children?: ReactNode }) {
  if (!demoOf(exerciseKey)) return null;
  return (
    <figure className="fj__hero">
      <DemoVideo exerciseKey={exerciseKey} label={label} />
      {children ? <figcaption>{children}</figcaption> : null}
    </figure>
  );
}
