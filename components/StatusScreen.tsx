import type { ReactNode } from "react";
import { KaifyMark } from "@/components/brand/KaifyMark";

export const STATUS_BUTTON =
  "inline-flex min-h-11 items-center rounded-full px-6 text-sm font-semibold transition active:scale-[0.98]";
export const STATUS_BUTTON_PRIMARY = `${STATUS_BUTTON} bg-gradient-to-br from-violet-800 via-violet-600 to-violet-400 text-white hover:brightness-110`;
export const STATUS_BUTTON_QUIET = `${STATUS_BUTTON} border border-white/10 bg-white/[0.03] text-zinc-200 hover:bg-white/[0.06]`;

/** A whole page with one thing to say: not found, or something broke. */
export function StatusScreen({
  code,
  title,
  text,
  children,
}: {
  code?: string;
  title: string;
  text: string;
  children: ReactNode;
}) {
  return (
    <div className="phone-shell relative flex min-h-screen flex-col items-center justify-center px-6 text-center">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-3/4 bg-[radial-gradient(60%_50%_at_50%_45%,rgb(122_72_238_/_0.28),transparent_70%)]"
      />
      <KaifyMark size={20} className="relative text-white" />
      {code ? <p className="relative mt-10 text-7xl font-bold tracking-tight text-white/90">{code}</p> : null}
      <h1 className={`relative text-2xl font-bold text-white ${code ? "mt-2" : "mt-10"}`}>{title}</h1>
      <p className="relative mt-3 max-w-xs text-base leading-relaxed text-zinc-400">{text}</p>
      <div className="relative mt-8 flex flex-wrap items-center justify-center gap-3">{children}</div>
    </div>
  );
}
