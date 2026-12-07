"use client";

import type { CSSProperties } from "react";
import Link from "next/link";
import { ChevronRight, Dumbbell, Home } from "lucide-react";
import { useLang } from "@/lib/lang-context";
import { AppHeader } from "@/components/navigation/AppHeader";
import { WorkoutPlanCard } from "@/components/library/WorkoutPlanCard";
import { GYM_EXERCISE_GROUPS, HOME_EXERCISE_GROUPS } from "@/lib/exercise-library";

const PLACES = [
  { href: "/library/gym", icon: Dumbbell, key: "gym" as const, groups: GYM_EXERCISE_GROUPS },
  { href: "/library/home", icon: Home, key: "home" as const, groups: HOME_EXERCISE_GROUPS },
];

export default function LibraryPage() {
  const { t } = useLang();
  return (
    <div className="phone-shell relative flex flex-col overflow-hidden">
      <AppHeader titleAs="p" title={t("library.title")} />

      <main className="lb-board flex min-h-0 flex-1 flex-col overflow-y-auto">
        <h1 className="sr-only">{t("library.title")}</h1>
        <p className="ink-label lb-intro ink-enter">{t("library.subtitle")}</p>

        <nav
          className="ink-panel lb-places ink-enter"
          style={{ "--i": 1 } as CSSProperties}
          aria-label={t("library.title")}
        >
          {PLACES.map(({ href, icon: Icon, key, groups }) => {
            const count = groups.reduce((sum, group) => sum + group.exercises.length, 0);
            return (
              <Link key={key} href={href} prefetch className="ink-row lb-place">
                <span className="lb-place__icon" aria-hidden>
                  <Icon className="h-5 w-5" strokeWidth={1.75} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="ink-heading block">{t(`library.${key}`)}</span>
                  <span className="ink-meta mt-0.5 block">{t(`library.${key}.desc`)}</span>
                </span>
                <span className="lb-count" aria-hidden>
                  {count}
                </span>
                <ChevronRight className="lb-chevron h-4 w-4 rtl:rotate-180" aria-hidden />
              </Link>
            );
          })}
        </nav>

        <WorkoutPlanCard />
      </main>
    </div>
  );
}
