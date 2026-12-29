"use client";

import { Check, Copy, Gift, Share2 } from "lucide-react";
import { useCallback, type CSSProperties } from "react";
import { postClientProductEvent } from "@/lib/events/client-beacon";
import { useLang } from "@/lib/lang-context";
import { hapticSelection } from "@/lib/native/haptics";
import { useSession } from "@/lib/session-context";
import { copyText } from "@/lib/ui/copy-text";
import { useSavedMark } from "./use-saved-mark";

/** Your invite code: copy it or hand it to the phone's share sheet. */
export function InviteCard({ index }: { index: number }) {
  const { t } = useLang();
  const { referralCode } = useSession();
  const { saved, markSaved } = useSavedMark();

  const copy = useCallback(
    async (text: string, channel?: "copy") => {
      if (!(await copyText(text))) return;
      markSaved("copied");
      if (channel) postClientProductEvent({ name: "referral.shared", properties: { channel } });
    },
    [markSaved],
  );

  if (!referralCode) return null;

  const share = async () => {
    void hapticSelection();
    const text = t("settings.referral.share_text", { code: referralCode });
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: t("settings.referral.share_title"), text });
        postClientProductEvent({ name: "referral.shared", properties: { channel: "os" } });
        return;
      } catch (error) {
        // Closing the share sheet is not a wish to copy instead.
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    await copy(text, "copy");
  };

  return (
    <section
      className="hb-card st-invite ink-enter"
      style={{ "--i": index } as CSSProperties}
      data-tone="gold"
    >
      <div className="st-invite__head">
        <span className="st-icon" data-tone="gold" aria-hidden>
          <Gift className="h-4 w-4" strokeWidth={1.9} />
        </span>
        <div className="st-text">
          <h2 className="st-label">{t("settings.invite")}</h2>
          <p className="ink-meta">{t("settings.referral.desc")}</p>
        </div>
      </div>
      <div className="st-invite__actions">
        <button
          type="button"
          className="st-code"
          aria-label={`${t("settings.referral.copy")}: ${referralCode}`}
          onClick={() => {
            void hapticSelection();
            void copy(referralCode);
          }}
        >
          <span>{referralCode}</span>
          <span className="st-code__icon" data-done={saved === "copied"} aria-hidden>
            <Copy className="h-4 w-4" strokeWidth={1.9} />
            <Check className="h-4 w-4" strokeWidth={2.4} />
          </span>
        </button>
        <button type="button" className="ink-button ink-button--primary" onClick={() => void share()}>
          <Share2 className="h-4 w-4" strokeWidth={2} aria-hidden />
          {t("settings.referral.share")}
        </button>
      </div>
      <span className="sr-only" role="status">
        {saved === "copied" ? t("settings.referral.copied") : ""}
      </span>
    </section>
  );
}
