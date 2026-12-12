"use client";

import { useLang } from "@/lib/lang-context";
import { AppHeader } from "@/components/navigation/AppHeader";
import { ExerciseGroupList } from "@/components/library/ExerciseGroupList";
import { HOME_EXERCISE_GROUPS } from "@/lib/exercise-library";

export default function HomeLibraryPage() {
  const { t } = useLang();
  return (
    <div className="phone-shell relative flex flex-col overflow-hidden">
      <AppHeader
        titleAs="p"
        backHref="/library"
        backLabel={t("nav.back")}
        title={t("library.home")}
      />

      <main className="lb-board flex min-h-0 flex-1 flex-col overflow-y-auto">
        <header className="lb-intro ink-enter">
          <h1 className="ink-title">{t("library.home.title")}</h1>
          <p className="ink-label mt-1.5">{t("library.home.subtitle")}</p>
        </header>
        <ExerciseGroupList groups={HOME_EXERCISE_GROUPS} place="home" />
      </main>
    </div>
  );
}
