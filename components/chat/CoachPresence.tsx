"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import type { ContactId } from "@/lib/contacts";
import { coachPoseSrc, nextPresence, type PresenceState } from "@/lib/chat/coach-pose";
import { publicAssetUrl } from "@/lib/public-asset-url";

const LINGER_MS = 5000;
const LEAVE_MS = 320;

/** Drives the presence figure from whether the coach is writing. */
export function useCoachPresence(writing: boolean): PresenceState {
  const [state, setState] = useState<PresenceState>("hidden");
  const wasWriting = useRef(false);

  useEffect(() => {
    if (writing === wasWriting.current) return;
    wasWriting.current = writing;
    setState((s) => nextPresence(s, writing ? "typing-start" : "typing-stop"));
  }, [writing]);

  useEffect(() => {
    if (state !== "sent" && state !== "leaving") return;
    const event = state === "sent" ? "linger-over" : "left";
    const timer = window.setTimeout(
      () => setState((s) => nextPresence(s, event)),
      state === "sent" ? LINGER_MS : LEAVE_MS,
    );
    return () => window.clearTimeout(timer);
  }, [state]);

  return state;
}

/**
 * The coach standing at the bottom left of the thread, Snapchat style: in the
 * writing pose while they write, the answered pose once they stop. It sits
 * in the avatar gutter, so it never covers a bubble.
 */
export function CoachPresence({
  coachId,
  state,
  idleSrc,
}: {
  coachId: ContactId;
  state: PresenceState;
  idleSrc: string;
}) {
  if (state === "hidden") return null;
  const src = coachPoseSrc(coachId, state === "typing" ? "typing" : "sent", idleSrc);
  return (
    <div className="chat-presence" data-state={state} aria-hidden>
      <Image
        key={src}
        src={publicAssetUrl(src)}
        alt=""
        width={128}
        height={128}
        unoptimized
        className="chat-presence__img"
      />
    </div>
  );
}
