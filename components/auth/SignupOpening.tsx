"use client";

import { useLayoutEffect, useRef, type CSSProperties } from "react";
import { COACH_ROSTER } from "@/components/landing/coach-roster";
import { useLang } from "@/lib/lang-context";
import { otpSendSchema } from "@/lib/validations/auth-otp.schema";

/** How far the first screen is filled in; the rings and the card's edge show it. */
export type OpeningState = "idle" | "typing" | "email" | "ready";

export function isEmail(typed: string): boolean {
  return otpSendSchema.safeParse({ email: typed.trim() }).success;
}

export function openingState(typed: string, accepted: boolean): OpeningState {
  if (isEmail(typed)) return accepted ? "ready" : "email";
  return typed.trim() ? "typing" : "idle";
}

/** One ring for each coach. They circle the form and close when it is filled in. */
export function SignupRings() {
  return (
    <div className="join-rings" aria-hidden>
      {COACH_ROSTER.map((coach, i) => (
        <span key={coach.id} className="join-ring" style={{ "--c": coach.color, "--i": i } as CSSProperties} />
      ))}
    </div>
  );
}

/** The heading of the first screen, in the middle above the form. */
export function SignupOpening({ says, saysId }: { says: string; saysId: string }) {
  const { t } = useLang();
  return (
    <div className="join-opening">
      <h1 className="landing-display join-title">{t("signup.page.title")}</h1>
      <p id={saysId} className="join-opening-says">
        {/* "e-posta" and "6-digit" stay on one line. */}
        {says.replace(/(?<=[\p{L}\d])-(?=\p{L})/gu, "\u2011")}
      </p>
    </div>
  );
}

const GLIDE = { duration: 750, easing: "cubic-bezier(0.23, 1, 0.32, 1)" };

/**
 * After the first screen the form moves aside to make room for the coach. It
 * glides there from where it stood, so it stays the same card for the eye.
 */
export function useCardGlide(centred: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  const last = useRef<{ left: number; width: number } | null>(null);

  useLayoutEffect(() => {
    const panel = ref.current;
    if (!panel) return;
    const left = panel.getBoundingClientRect().left;
    const from = last.current;
    last.current = { left, width: window.innerWidth };
    if (!from || from.width !== window.innerWidth || Math.abs(from.left - left) < 4) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    panel.animate([{ transform: `translateX(${from.left - left}px)` }, { transform: "none" }], GLIDE);
  }, [centred]);

  return ref;
}
