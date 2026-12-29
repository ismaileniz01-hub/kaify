import { NATIVE_ENTRY_COPY } from "@/lib/native/native-entry-copy";
import COPY from "@/lib/i18n/copy/entry.json";

/** Server only: the handoff page's words in every language, safe inside HTML. */
export const NATIVE_ENTRY_COPY_JSON = JSON.stringify({
  ...COPY,
  tr: NATIVE_ENTRY_COPY.tr,
  en: NATIVE_ENTRY_COPY.en,
}).replace(/</g, "\\u003c");
