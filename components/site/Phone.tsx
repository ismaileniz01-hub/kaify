"use client";

import { useLang } from "./texts";

/**
 * A real screen of the app, taken from the running app with example data.
 * There are two sets of pictures; every language but Turkish sees English.
 */
export function Phone({ shot, alt, eager = false }: { shot: string; alt: string; eager?: boolean }) {
  const { lang } = useLang();
  return (
    <span className="s-phone">
      <img
        src={`/site/app/${lang === "tr" ? "tr" : "en"}/${shot}.webp`}
        width={780}
        height={1688}
        alt={alt}
        loading={eager ? "eager" : "lazy"}
        decoding="async"
      />
    </span>
  );
}
