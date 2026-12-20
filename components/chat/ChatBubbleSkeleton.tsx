import { SrOnlyLoading } from "@/components/i18n/SrOnlyLoading";

/** Widths of the placeholder bubbles: coach left, user right, like a real thread. */
const BUBBLES = [
  { side: "coach", width: "68%", height: "3.25rem" },
  { side: "user", width: "46%", height: "2.5rem" },
  { side: "coach", width: "78%", height: "4.5rem" },
  { side: "user", width: "38%", height: "2.5rem" },
  { side: "coach", width: "56%", height: "3rem" },
] as const;

/**
 * One loading look for a chat, used by the route, the page and the panel, so
 * opening a chat never steps through three different loaders. Still blocks
 * shaped like the messages that replace them.
 */
export function ChatBubbleSkeleton({ withHeader = false }: { withHeader?: boolean }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col" aria-hidden={withHeader ? undefined : true}>
      {withHeader ? (
        <div className="flex items-center gap-3 px-4 pb-3 pt-14">
          <div className="h-9 w-9 premium-skeleton rounded-full" />
          <div className="h-11 w-11 premium-skeleton rounded-full" />
          <div className="flex flex-col gap-1.5">
            <div className="h-3.5 w-24 premium-skeleton rounded-full" />
            <div className="h-2.5 w-16 premium-skeleton rounded-full" />
          </div>
        </div>
      ) : null}
      <div className="flex flex-1 flex-col justify-end gap-3 px-4 py-4">
        {BUBBLES.map((bubble, i) => (
          <div
            key={i}
            className={`premium-skeleton rounded-[var(--r-panel)] ${bubble.side === "user" ? "self-end" : "self-start"}`}
            style={{ width: bubble.width, height: bubble.height }}
          />
        ))}
      </div>
      {withHeader ? <SrOnlyLoading /> : null}
    </div>
  );
}
