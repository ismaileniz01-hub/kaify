import type { ReactNode } from "react";
import { KaifyMark } from "@/components/brand/KaifyMark";

export const STATUS_BUTTON =
  "inline-flex min-h-12 items-center rounded-[0.95rem] px-6 text-base font-semibold transition-[background-color,transform] active:scale-[0.98]";
export const STATUS_BUTTON_PRIMARY = `${STATUS_BUTTON} bg-[#7a48ee] text-white hover:bg-[#8455f2]`;
export const STATUS_BUTTON_QUIET = `${STATUS_BUTTON} border border-white/15 text-[#f4f0ff] hover:bg-white/[0.06]`;

/** A whole page with one thing to say: not found, or something broke. */
export function StatusScreen({
  title,
  text,
  children,
}: {
  title: string;
  text: string;
  children: ReactNode;
}) {
  return (
    <div className="phone-shell relative flex min-h-screen flex-col items-center justify-center px-6 text-center">
      <KaifyMark size={20} className="text-white" />
      <h1 className="mt-10 text-3xl font-semibold tracking-tight text-[#f4f0ff]">{title}</h1>
      <p className="mt-3 max-w-xs text-base leading-relaxed text-[#c2b8d8]">{text}</p>
      <div className="mt-8 flex flex-wrap items-center justify-center gap-3">{children}</div>
    </div>
  );
}
