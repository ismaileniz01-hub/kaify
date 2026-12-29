/**
 * K-113: the native handoff page used to greet every user in Turkish. The
 * markup ships English; the boot script swaps in the device language. The
 * other languages are in lib/i18n/copy/entry.json (native-entry-copy-all.ts).
 */
export type NativeEntryCopy = {
  opening: string;
  retry: string;
  back: string;
  sessionMissing: string;
};

export const NATIVE_ENTRY_COPY: Record<"en" | "tr", NativeEntryCopy> = {
  en: {
    opening: "Opening Kaify…",
    retry: "Try again",
    back: "Back to sign-in",
    sessionMissing: "Your session details are missing. Close the app and open it again.",
  },
  tr: {
    opening: "Kaify açılıyor…",
    retry: "Tekrar dene",
    back: "Girişe dön",
    sessionMissing: "Oturum bilgisi eksik. Uygulamayı kapatıp tekrar aç.",
  },
};
