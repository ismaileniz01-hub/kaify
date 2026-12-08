"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { Check } from "lucide-react";

type WeekDay = { key: string; letter: string; done: boolean; today: boolean; future: boolean };

function dayKey(date: Date): string {
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${m}-${d}`;
}

/** Monday to Sunday of this week, with the days the current streak covers. */
function buildWeek(lang: string, currentStreak: number, lastCheckInDate: string | null): WeekDay[] {
  const today = new Date();
  today.setHours(12, 0, 0, 0);
  const monday = new Date(today);
  monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));

  const done = new Set<string>();
  if (lastCheckInDate && currentStreak > 0) {
    const [y, m, d] = lastCheckInDate.slice(0, 10).split("-").map(Number);
    const last = new Date(y, m - 1, d, 12);
    for (let i = 0; i < Math.min(currentStreak, 14); i++) {
      const day = new Date(last);
      day.setDate(last.getDate() - i);
      done.add(dayKey(day));
    }
  }

  let format: Intl.DateTimeFormat;
  try {
    format = new Intl.DateTimeFormat(lang, { weekday: "narrow" });
  } catch {
    format = new Intl.DateTimeFormat("en", { weekday: "narrow" });
  }

  return Array.from({ length: 7 }, (_, i) => {
    const day = new Date(monday);
    day.setDate(monday.getDate() + i);
    const key = dayKey(day);
    return {
      key,
      letter: format.format(day),
      done: done.has(key),
      today: key === dayKey(today),
      future: day > today,
    };
  });
}

const PLACEHOLDER: WeekDay[] = Array.from({ length: 7 }, (_, i) => ({
  key: `p${i}`,
  letter: "",
  done: false,
  today: false,
  future: true,
}));

type WeekStripProps = {
  lang: string;
  label: string;
  currentStreak: number;
  lastCheckInDate: string | null;
};

/** This week at a glance: seven days, the checked-in ones lit. */
export function WeekStrip({ lang, label, currentStreak, lastCheckInDate }: WeekStripProps) {
  // Built after mount: the week depends on the device clock, not the server's.
  const [days, setDays] = useState<WeekDay[] | null>(null);

  useEffect(() => {
    setDays(buildWeek(lang, currentStreak, lastCheckInDate));
  }, [lang, currentStreak, lastCheckInDate]);

  const count = days?.filter((day) => day.done).length ?? 0;

  return (
    <div className="sk-week">
      <div className="sk-week__head">
        <span className="ink-kicker">{label}</span>
        <span className="sk-week__count">{days ? `${count}/7` : ""}</span>
      </div>
      <ol className="sk-week__days">
        {(days ?? PLACEHOLDER).map(
          (day, i) => (
            <li
              key={day.key}
              data-done={day.done || undefined}
              data-today={day.today || undefined}
              data-future={day.future || undefined}
              style={{ "--i": i } as CSSProperties}
            >
              <span className="sk-week__dot">{day.done ? <Check className="h-3 w-3" strokeWidth={3} /> : null}</span>
              <span className="sk-week__letter">{day.letter}</span>
            </li>
          ),
        )}
      </ol>
    </div>
  );
}
