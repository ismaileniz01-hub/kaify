"use client";

import {
  AtSign,
  CalendarDays,
  Clock3,
  CreditCard,
  Flame,
  Gem,
  Globe,
  MessageCircle,
  Ticket,
} from "lucide-react";
import { useParams } from "next/navigation";
import { useState } from "react";
import { ConfirmDialog } from "@/components/settings/ConfirmDialog";
import {
  SettingsField,
  SettingsGroup,
  SettingsPage,
  SettingsRow,
} from "@/components/settings/SettingsKit";
import { useSavedMark } from "@/components/settings/use-saved-mark";
import { apiPost } from "@/lib/api/client";
import { errorToMessage } from "@/lib/i18n/api-error";
import { formatDate, formatDateTime, formatNumber } from "@/lib/i18n/format";
import { useLang } from "@/lib/lang-context";
import type { AdminUserDetail } from "@/lib/services/admin.service";
import { copyText } from "@/lib/ui/copy-text";
import { tierLabel } from "./tier-label";
import { useAdminData } from "./use-admin-data";

const DAY = { day: "numeric", month: "long", year: "numeric" } as const;

export function AdminUserPage() {
  const { id } = useParams<{ id: string }>();
  const { t, lang } = useLang();
  const { saved, markSaved } = useSavedMark();
  const {
    data: user,
    error,
    setError,
    reload,
  } = useAdminData<AdminUserDetail>(`/api/admin/users/${encodeURIComponent(id)}`, "admin.users.error");
  const name = user?.displayName || t("admin.user.no_name");
  const copy = (key: string, text: string) =>
    void copyText(text).then((ok) => {
      if (ok) markSaved(key);
    });

  return (
    <SettingsPage
      title={user ? name : t("admin.user.member")}
      backHref="/admin/users"
      error={error}
      onDismissError={() => setError(null)}
      onRetry={reload}
    >
      {!user ? (
        error ? null : <div className="ink-skeleton st-hero-skeleton" aria-hidden />
      ) : (
        <>
          <SettingsGroup title={t("admin.user.member")}>
            <SettingsRow
              icon={AtSign}
              tone="leo"
              label={user.email ?? "–"}
              hint={<span className="hc-id">{user.id}</span>}
              saved={saved === "id"}
              copies
              onClick={() => copy("id", user.id)}
            />
            <SettingsRow
              icon={CreditCard}
              tone="gold"
              label={tierLabel(user.tier, t)}
              hint={
                user.tierExpiresAt
                  ? t("admin.user.plan_until", { date: formatDate(user.tierExpiresAt, lang, DAY) })
                  : user.onboardingStatus === "ACTIVE"
                    ? t("admin.user.plan")
                    : t("admin.user.not_finished")
              }
            />
            <SettingsRow
              icon={CalendarDays}
              label={formatDate(user.createdAt, lang, DAY)}
              hint={t("admin.user.joined")}
            />
            <SettingsRow
              icon={Clock3}
              tone="maya"
              label={
                user.lastActiveAt ? formatDateTime(user.lastActiveAt, lang) : t("admin.user.never")
              }
              hint={t("admin.user.last_active")}
            />
            <SettingsRow
              icon={Flame}
              tone="ember"
              label={`${t("admin.user.streak")}: ${formatNumber(user.currentStreak, lang)}`}
              hint={t("admin.user.streak_best", { count: formatNumber(user.longestStreak, lang) })}
            />
            <SettingsRow
              icon={Gem}
              label={`${formatNumber(user.gems, lang)} · ${formatNumber(user.freezies, lang)} Freezie`}
              hint={t("admin.user.gems")}
            />
            <SettingsRow
              icon={Globe}
              tone="leo"
              label={`${user.countryCode} · ${user.locale}`}
              hint={t("admin.user.place")}
            />
            <SettingsRow
              icon={Ticket}
              tone="gold"
              label={user.referralCode}
              hint={t("admin.user.code")}
              saved={saved === "code"}
              copies
              onClick={() => copy("code", user.referralCode)}
            />
            {user.supportTicketId ? (
              <SettingsRow
                icon={MessageCircle}
                label={t("admin.user.talk")}
                href={`/admin/support/${user.supportTicketId}`}
              />
            ) : null}
          </SettingsGroup>
          <GiftForm userId={user.id} name={name} onDone={reload} />
          <MessageForm userId={user.id} />
        </>
      )}
    </SettingsPage>
  );
}

function GiftForm({ userId, name, onDone }: { userId: string; name: string; onDone: () => void }) {
  const { t, lang } = useLang();
  const [kind, setKind] = useState<"gems" | "freezie">("gems");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const count = /^\d{1,6}$/.test(amount) ? Number(amount) : 0;
  const valid = count >= 1 && count <= 100_000;

  const send = async () => {
    setBusy(true);
    setResult(null);
    try {
      await apiPost("/api/admin/gifts/send", {
        userId,
        rewardKind: kind,
        amount: count,
        ...(reason.trim() ? { reason: reason.trim() } : {}),
      });
      setAmount("");
      setReason("");
      setResult({ ok: true, text: t("admin.gift.pending_success") });
      onDone();
    } catch (err) {
      setResult({ ok: false, text: errorToMessage(err, t) || t("admin.gift.error") });
    } finally {
      setBusy(false);
      setAsking(false);
    }
  };

  return (
    <SettingsGroup title={t("admin.user.gift")} index={1} tone="gold" note={t("admin.gift.subtitle")}>
      <SettingsField id="gift-kind" label={t("admin.gift.kind")} group>
        <div className="hc-topics" role="group" aria-label={t("admin.gift.kind")}>
          {(["gems", "freezie"] as const).map((id) => (
            <button
              key={id}
              type="button"
              className="hc-topic"
              aria-pressed={kind === id}
              onClick={() => setKind(id)}
            >
              {t(`admin.gift.kind_${id}`)}
            </button>
          ))}
        </div>
      </SettingsField>
      <SettingsField id="gift-amount" label={t("admin.gift.amount")}>
        <input
          id="gift-amount"
          className="st-input st-input--field"
          inputMode="numeric"
          value={amount}
          onChange={(e) => setAmount(e.target.value.replace(/\D/g, "").slice(0, 6))}
        />
      </SettingsField>
      <SettingsField id="gift-reason" label={t("admin.gift.reason")}>
        <input
          id="gift-reason"
          className="st-input st-input--field"
          maxLength={200}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </SettingsField>
      <FormEnd result={result} label={t("admin.gift.send")} disabled={!valid || busy} onClick={() => setAsking(true)} />
      <ConfirmDialog
        open={asking}
        title={t("admin.user.gift")}
        body={t("admin.user.gift.confirm", {
          amount: formatNumber(count, lang),
          kind: t(`admin.gift.kind_${kind}`),
          name,
        })}
        confirmLabel={t("admin.gift.send")}
        busy={busy}
        onCancel={() => setAsking(false)}
        onConfirm={() => void send()}
      />
    </SettingsGroup>
  );
}

function MessageForm({ userId }: { userId: string }) {
  const { t } = useLang();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  const send = async () => {
    setBusy(true);
    setResult(null);
    try {
      await apiPost("/api/admin/notifications/send", {
        userId,
        title: title.trim(),
        body: body.trim(),
      });
      setTitle("");
      setBody("");
      setResult({ ok: true, text: t("admin.single.success") });
    } catch (err) {
      setResult({ ok: false, text: errorToMessage(err, t) || t("admin.single.error") });
    } finally {
      setBusy(false);
    }
  };

  return (
    <SettingsGroup title={t("admin.user.message")} index={2} tone="kai" note={t("admin.home.broadcast.hint")}>
      <SettingsField id="message-title" label={t("admin.notifications.field_title")}>
        <input
          id="message-title"
          className="st-input st-input--field"
          maxLength={120}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
      </SettingsField>
      <SettingsField id="message-body" label={t("admin.notifications.field_body")}>
        <textarea
          id="message-body"
          className="st-input st-input--field"
          rows={3}
          maxLength={500}
          value={body}
          onChange={(e) => setBody(e.target.value)}
        />
      </SettingsField>
      <FormEnd
        result={result}
        label={t("admin.single.send")}
        disabled={busy || !title.trim() || !body.trim()}
        onClick={() => void send()}
      />
    </SettingsGroup>
  );
}

/** The result line and the one button under an admin form. */
export function FormEnd({
  result,
  label,
  disabled,
  onClick,
}: {
  result: { ok: boolean; text: string } | null;
  label: string;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <div className="ad-form-end">
      {result ? (
        <p className="ad-result" data-ok={result.ok} role={result.ok ? "status" : "alert"}>
          {result.text}
        </p>
      ) : null}
      <button
        type="button"
        className="ink-button ink-button--primary"
        disabled={disabled}
        onClick={onClick}
      >
        {label}
      </button>
    </div>
  );
}
