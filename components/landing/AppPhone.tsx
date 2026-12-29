"use client";

import Image from "next/image";
import { useLang } from "@/lib/lang-context";
import { APP_SCREEN_SIZE, appScreenSrc, type AppScreenId } from "@/lib/marketing/app-screens";

/** One real app screen in the phone frame. */
export function AppPhone({ screen, main = false }: { screen: AppScreenId; main?: boolean }) {
  const { t, lang } = useLang();
  return (
    <div className={`home-phone${main ? "" : " home-phone--side"}`} data-phone={main ? true : undefined}>
      <span className="home-phone-glare" aria-hidden />
      <Image
        src={appScreenSrc(screen, lang)}
        alt={t(screen === "team" ? "landing.team.alt" : `landing.screens.${screen}_alt`)}
        width={APP_SCREEN_SIZE.width}
        height={APP_SCREEN_SIZE.height}
        sizes="(min-width: 1024px) 18rem, 60vw"
        className="home-phone-screen"
      />
    </div>
  );
}
