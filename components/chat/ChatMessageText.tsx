"use client";

import { Fragment, useEffect, useRef } from "react";
import type { ContactId } from "@/lib/contacts";
import { splitChatInlineBold } from "@/lib/chat/inline-bold";
import { coachVisibleMessage } from "@/lib/kaios/envelope-text";
import { stripMedicalDisclaimer } from "@/lib/kaios/coach-retry";
import { useWriting } from "@/lib/chat/typed-reveal";
import { isNearBottom } from "@/lib/chat/scroll-anchor";

export { splitChatInlineBold };

/** Renders coach chat copy with `**bold**` markdown shown as real bold text. */
export function parseChatInlineBold(text: string) {
  return splitChatInlineBold(text).map((seg, i) =>
    seg.type === "bold" ? (
      <strong key={i} className="font-bold">
        {seg.value}
      </strong>
    ) : (
      seg.value
    ),
  );
}

/** Chat copy always wraps: long words and URLs must never widen a bubble. */
const BASE_TEXT_CLASS = "whitespace-pre-wrap break-words [overflow-wrap:anywhere]";

export function ChatMessageText({
  text,
  className = "",
  streaming = false,
  writer,
  onWritten,
  metaSpace,
}: {
  text: string;
  className?: string;
  streaming?: boolean;
  /** The coach who writes this now, in their own rhythm. Missing: the text is simply there. */
  writer?: ContactId;
  /** The last word is on the page. */
  onWritten?: () => void;
  /** The time shown at the end of the last line: the text keeps that much room free. */
  metaSpace?: string;
}) {
  const visible = stripMedicalDisclaimer(coachVisibleMessage(text));
  const { words, count } = useWriting(visible, writer ?? "kai", Boolean(writer));
  const catchingUp = count < words.length;
  const pRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (!catchingUp) return;
    const root = pRef.current?.closest("[data-chat-scroller], .overflow-y-auto");
    // Follow the reveal only when the reader is already at the bottom.
    if (root instanceof HTMLElement && isNearBottom(root, 160)) {
      root.scrollTop = root.scrollHeight;
    }
  }, [count, catchingUp]);

  const written = Boolean(writer) && !streaming && !catchingUp;
  const onWrittenRef = useRef(onWritten);
  onWrittenRef.current = onWritten;
  useEffect(() => {
    if (written) onWrittenRef.current?.();
  }, [written]);

  if (!visible.trim() && !streaming) return null;
  return (
    <p ref={pRef} className={`${BASE_TEXT_CLASS} ${className}`.trim()}>
      {writer ? (
        words.slice(0, count).map((word, i) => (
          <Fragment key={i}>
            {word.space}
            <span className="coach-word" data-writer={writer} data-block={word.block || undefined}>
              {word.bold ? <strong className="font-bold">{word.text}</strong> : word.text}
            </span>
          </Fragment>
        ))
      ) : visible.trim() ? (
        parseChatInlineBold(visible)
      ) : null}
      {streaming || catchingUp ? (
        <span className="chat-stream-caret" aria-hidden />
      ) : null}
      {metaSpace ? <span className="chat-meta-space" data-time={metaSpace} aria-hidden /> : null}
    </p>
  );
}
