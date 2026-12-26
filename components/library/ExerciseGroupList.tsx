"use client";

import { useState } from "react";
import Image from "next/image";
import { ChevronRight } from "lucide-react";
import { ExerciseDetailSheet } from "@/components/library/ExerciseDetailSheet";
import { demoOf } from "@/lib/exercise-demo";
import { useLang } from "@/lib/lang-context";
import { hapticSelection } from "@/lib/native/haptics";
import type { ExerciseGroup, ExerciseGroupId } from "@/lib/exercise-library";

type Place = "gym" | "home";

type Props = {
  groups: ExerciseGroup[];
  place: Place;
};

export function ExerciseGroupList({ groups, place }: Props) {
  const { t } = useLang();
  const [selected, setSelected] = useState<{
    key: string;
    groupId: ExerciseGroupId;
  } | null>(null);

  const jumpTo = (id: ExerciseGroupId) => {
    void hapticSelection();
    document
      .getElementById(`lb-group-${place}-${id}`)
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <>
      <nav className="lb-rail ink-enter" aria-label={t("library.detail.muscle")}>
        {groups.map((group) => (
          <button
            key={group.id}
            type="button"
            className="lb-rail__chip"
            onClick={() => jumpTo(group.id)}
          >
            {t(`exercise.${group.id}`)}
          </button>
        ))}
      </nav>

      {groups.map((group) => (
        <section
          key={group.id}
          id={`lb-group-${place}-${group.id}`}
          className="ink-panel lb-group"
          aria-labelledby={`lb-group-${place}-${group.id}-title`}
        >
          <header className="lb-group__head">
            <h2 id={`lb-group-${place}-${group.id}-title`} className="ink-heading">
              {t(`exercise.${group.id}`)}
            </h2>
            <span className="lb-count" aria-hidden>
              {group.exercises.length}
            </span>
          </header>
          <ol className="lb-group__list">
            {group.exercises.map((exercise, ei) => {
              const demo = demoOf(exercise.key);
              return (
              <li key={exercise.key}>
                <button
                  type="button"
                  onClick={() => setSelected({ key: exercise.key, groupId: group.id })}
                  className="ink-row lb-exercise"
                >
                  {demo ? (
                    <Image className="lb-exercise__picture" src={demo.poster} alt="" width={56} height={56} loading="lazy" unoptimized />
                  ) : (
                    <span className="lb-exercise__index" aria-hidden>
                      {String(ei + 1).padStart(2, "0")}
                    </span>
                  )}
                  <span className="lb-exercise__name">{t(exercise.key)}</span>
                  <ChevronRight className="lb-chevron h-4 w-4 rtl:rotate-180" aria-hidden />
                </button>
              </li>
              );
            })}
          </ol>
        </section>
      ))}
      {selected ? (
        <ExerciseDetailSheet
          exerciseKey={selected.key}
          groupId={selected.groupId}
          place={place}
          onClose={() => setSelected(null)}
        />
      ) : null}
    </>
  );
}
