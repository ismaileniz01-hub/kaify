"use client";

import { useEffect, useState } from "react";
import { useNativeApp } from "@/lib/native/platform";

/** The version of the installed app; the website has none to show. */
export function useAppVersion(): string | null {
  const native = useNativeApp();
  const [version, setVersion] = useState<string | null>(null);

  useEffect(() => {
    if (native !== true) return;
    let active = true;
    void import("@capacitor/app")
      .then(({ App }) => App.getInfo())
      .then((info) => {
        if (active) setVersion(`${info.version} (${info.build})`);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [native]);

  return version;
}

export function AppVersion() {
  const version = useAppVersion();
  return <p className="ink-meta">Kaify AI{version ? ` ${version}` : ""}</p>;
}
