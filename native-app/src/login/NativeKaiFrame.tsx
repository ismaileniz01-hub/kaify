import type { ReactNode } from "react";
import { KaiStage } from "@/components/kai-stage/KaiStage";
import { detectLangFromNavigator, otpLocaleForLang } from "@/lib/i18n/detect-lang";
import { nativeLoginCopy } from "./native-login-copy";

/**
 * Store-app frame for the sign-in form: the same Kai stage as the website,
 * with the dragon art bundled next to the app (./kai) so it works offline.
 */
export function NativeKaiFrame({ children }: { children: ReactNode }) {
  const copy = nativeLoginCopy(otpLocaleForLang(detectLangFromNavigator()));
  return (
    <div className="phone-shell native-kai-shell">
      <KaiStage assetBase="./kai" lines={copy.kai.lines} labels={copy.kai.labels}>
        {children}
      </KaiStage>
    </div>
  );
}
