"use client";

import { useCallback, useState } from "react";
import { getApiAuthHeaders, resolveApiPath } from "@/lib/api/client";
import { useNativeApp } from "@/lib/native/platform";
import { CSRF_HEADER_NAME, readCsrfCookieFromDocument } from "@/lib/security/csrf-client";

export type ExportResult = "saved" | "step_up" | "error" | "use_browser" | "cancelled";

/** Fetches all of the member's data as one JSON file and hands it over. */
export function useDataExport() {
  const native = useNativeApp();
  const [busy, setBusy] = useState(false);

  const exportData = useCallback(async (): Promise<ExportResult> => {
    // Android's app view has neither a share sheet for files nor downloads.
    const probe = new File(["{}"], "kaify.json", { type: "application/json" });
    const canShare = Boolean(navigator.canShare?.({ files: [probe] }));
    if (native === true && !canShare) return "use_browser";

    setBusy(true);
    try {
      const csrf = readCsrfCookieFromDocument();
      const res = await fetch(resolveApiPath("/api/profile/export"), {
        credentials: "include",
        headers: {
          ...(await getApiAuthHeaders()),
          ...(csrf ? { [CSRF_HEADER_NAME]: csrf } : {}),
        },
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: { code?: string } } | null;
        return body?.error?.code === "STEP_UP_REQUIRED" ? "step_up" : "error";
      }
      const name =
        res.headers.get("Content-Disposition")?.match(/filename="([^"]+)"/)?.[1] ?? "kaify-export.json";
      const file = new File([await res.blob()], name, { type: "application/json" });
      if (native === true) {
        try {
          await navigator.share({ files: [file] });
          return "saved";
        } catch (error) {
          return error instanceof DOMException && error.name === "AbortError" ? "cancelled" : "error";
        }
      }
      const url = URL.createObjectURL(file);
      const link = document.createElement("a");
      link.href = url;
      link.download = name;
      link.click();
      URL.revokeObjectURL(url);
      return "saved";
    } catch {
      return "error";
    } finally {
      setBusy(false);
    }
  }, [native]);

  return { busy, exportData };
}
