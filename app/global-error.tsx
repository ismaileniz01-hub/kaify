"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect, useState } from "react";
import LOCALES from "@/lib/i18n/copy/crash.json";

type CrashCopy = {
  lang: string;
  title: string;
  body: string;
  retry: string;
};

const COPY: Record<string, Omit<CrashCopy, "lang">> & { en: Omit<CrashCopy, "lang"> } = {
  ...(LOCALES as Record<string, Omit<CrashCopy, "lang">>),
  en: {
    title: "Something went wrong",
    body: "The error was reported to our team. Please try again.",
    retry: "Try again",
  },
  tr: {
    title: "Bir şeyler ters gitti",
    body: "Hata ekibimize iletildi. Lütfen tekrar deneyin.",
    retry: "Yeniden dene",
  },
};

function resolveCrashLang(): string {
  if (typeof document === "undefined") return "en";
  const known = (value: string | null | undefined) => (value && value in COPY ? value : null);
  let stored: string | null = null;
  try {
    stored = window.localStorage.getItem("kaify-lang");
  } catch {
    /* ignore */
  }
  const cookie = document.cookie.match(/(?:^|;\s*)kaify-lang=([^;]+)/)?.[1];
  const html = document.documentElement.lang;
  return known(stored) ?? known(cookie) ?? known(html) ?? known(html?.split("-")[0]) ?? "en";
}

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const [copy, setCopy] = useState<CrashCopy>({ lang: "en", ...COPY.en });

  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  useEffect(() => {
    const lang = resolveCrashLang();
    setCopy({ lang, ...(COPY[lang] ?? COPY.en) });
  }, []);

  return (
    <html lang={copy.lang}>
      <body className="flex min-h-screen flex-col items-center justify-center bg-[#0a0612] px-6 text-center text-white">
        <h1 className="text-lg font-semibold">{copy.title}</h1>
        <p className="mt-2 max-w-sm text-sm text-[#c2b8d8]">{copy.body}</p>
        <button
          type="button"
          onClick={() => reset()}
          className="mt-6 rounded-[0.95rem] bg-[#7a48ee] px-5 py-2.5 text-sm font-semibold text-white"
        >
          {copy.retry}
        </button>
      </body>
    </html>
  );
}
