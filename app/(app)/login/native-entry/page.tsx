import { FitnessWallpaper } from "@/components/FitnessWallpaper";
import { NATIVE_ENTRY_COPY_ID } from "@/lib/native/native-entry-boot";
import { NATIVE_ENTRY_COPY } from "@/lib/native/native-entry-copy";
import { NATIVE_ENTRY_COPY_JSON } from "@/lib/native/native-entry-copy-all";

/**
 * Capacitor hands off here after local auth. Hash tokens never hit the server.
 * The boot script is in layout.tsx so it runs with a CSP nonce on first HTML.
 */
export default function NativeEntryPage() {
  return (
    <div className="phone-shell login-page relative flex min-h-dvh flex-col">
      <FitnessWallpaper />
      <div id={NATIVE_ENTRY_COPY_ID} hidden>
        {NATIVE_ENTRY_COPY_JSON}
      </div>
      <main className="relative z-10 flex flex-1 flex-col items-center justify-center px-6 text-center">
        <p id="native-entry-status" className="text-sm text-zinc-300">
          {NATIVE_ENTRY_COPY.en.opening}
        </p>
        <div id="native-entry-actions" hidden className="mt-4 flex flex-col gap-2">
          <button
            type="button"
            id="native-entry-retry"
            className="text-sm text-zinc-100 underline underline-offset-4"
          >
            {NATIVE_ENTRY_COPY.en.retry}
          </button>
          <button
            type="button"
            id="native-entry-back"
            className="text-sm text-zinc-400 underline underline-offset-4"
          >
            {NATIVE_ENTRY_COPY.en.back}
          </button>
        </div>
      </main>
    </div>
  );
}
