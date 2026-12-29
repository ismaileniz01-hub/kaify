"use client";

import Image from "next/image";
import type { CSSProperties } from "react";
import { Check } from "lucide-react";
import { SignupKai, useKaiGrowth, type KaiMood } from "@/components/auth/SignupKai";
import { COACH_ROSTER, type CoachArt, type CoachId } from "@/components/landing/coach-roster";
import { useLang } from "@/lib/lang-context";
import { publicAssetUrl } from "@/lib/public-asset-url";

/** Who asks: the coach who will use the answer. */
const ASKED_BY: Record<string, CoachId> = {
  email: "kai",
  verify: "kai",
  about: "kai",
  body: "leo",
  goal: "alex",
  activity: "alex",
  background: "alex",
  nutrition: "maya",
};

export function coachForStep(step: string): CoachArt {
  const id = ASKED_BY[step] ?? "kai";
  return COACH_ROSTER.find((coach) => coach.id === id)!;
}

function Face({ coach }: { coach: CoachArt }) {
  return (
    <span className="join-face" style={{ "--c": coach.color } as CSSProperties} aria-hidden>
      <Image
        src={publicAssetUrl(coach.face)}
        alt=""
        width={96}
        height={96}
        data-cropped={coach.faceIsCropped}
        style={{ objectPosition: coach.facePosition }}
      />
    </span>
  );
}

/** The coach beside the form, with the reason for the question in a bubble. */
export function SignupStage({
  step,
  started,
  mood,
  says,
  saysId,
}: {
  step: string;
  started: boolean;
  mood: KaiMood;
  says: string;
  saysId: string;
}) {
  const { t } = useLang();
  const coach = coachForStep(step);
  const { level, touring, pick } = useKaiGrowth(mood);
  const calm = mood === "idle" || mood === "typing";
  const line = coach.id !== "kai" || (calm && !touring) ? says : t(`signup.kai.${calm ? "grow" : mood}`);
  return (
    <div className="join-stage" data-started={started} data-kai={step === "email"}>
      <h1 className="landing-display join-title">{t("signup.page.title")}</h1>
      <div className="join-says">
        <Face coach={coach} />
        <p key={line} className="join-bubble">
          <span className="join-bubble-name">
            <b>{coach.name}</b> {t(`landing.coaches.${coach.id}.role`)}
          </span>
          <span id={saysId}>{line}</span>
        </p>
      </div>
      <div className="join-figures">
        {COACH_ROSTER.map((entry) => (
          <div
            key={entry.id}
            className={`join-figure join-figure--${entry.id}`}
            data-on={entry.id === coach.id}
            style={{ "--c": entry.color } as CSSProperties}
          >
            <span className="join-figure-name" aria-hidden>{entry.name}</span>
            {entry.id === "kai" ? (
              <SignupKai mood={mood} level={level} onPick={pick} />
            ) : (
              <Image src={publicAssetUrl(entry.figure)} alt="" width={512} height={512} sizes="26rem" />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

/** The way through sign-up: each coach waits where their questions begin. */
export function SignupProgress({ flow, index, total }: { flow: readonly string[]; index: number; total: number }) {
  const { t } = useLang();
  const label = t("signup.wizard.progress", { current: String(index + 1), total: String(total) });
  const active = coachForStep(flow[index] ?? "");
  const stops = COACH_ROSTER.map((coach) => {
    const own = flow.map((step, i) => (coachForStep(step).id === coach.id ? i : -1)).filter((i) => i >= 0);
    return { coach, first: own[0] ?? -1, last: own.at(-1) ?? -1 };
  }).filter((stop) => stop.first >= 0);

  return (
    <div
      className="signup-wizard-progress-sticky join-progress"
      role="progressbar"
      aria-valuemin={1}
      aria-valuemax={total}
      aria-valuenow={index + 1}
      aria-label={label}
    >
      <div className="join-track" aria-hidden>
        <div className="signup-wizard-progress">
          <div className="signup-wizard-progress__fill" style={{ width: `${((index + 1) / total) * 100}%` }} />
        </div>
        {stops.map(({ coach, first, last }) => (
          <span
            key={coach.id}
            className="join-stop"
            data-state={coach.id === active.id ? "now" : last < index ? "done" : "later"}
            style={{ insetInlineStart: `${(first / total) * 100}%`, "--c": coach.color } as CSSProperties}
          >
            <Face coach={coach} />
            {last < index ? <Check className="join-stop-check" strokeWidth={4} /> : null}
          </span>
        ))}
      </div>
      <p className="join-progress-text" aria-hidden>
        {label}
      </p>
    </div>
  );
}
