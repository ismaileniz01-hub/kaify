"use client";

import { BadgePercent } from "lucide-react";
import { useState } from "react";
import {
  SettingsField,
  SettingsGroup,
  SettingsPage,
  SettingsRow,
} from "@/components/settings/SettingsKit";
import { useSavedMark } from "@/components/settings/use-saved-mark";
import { apiPost } from "@/lib/api/client";
import { formatCurrency } from "@/lib/i18n/format";
import { useLang } from "@/lib/lang-context";
import { copyText } from "@/lib/ui/copy-text";
import { FormEnd } from "./AdminUserPage";
import { useAdminData } from "./use-admin-data";

type InfluencerCode = {
  id: string;
  code: string;
  influencer_name: string;
  discount_pct: number;
  commission_pct: number;
  wallet_balance: number;
  is_active: boolean;
};

const percent = (text: string, min: number) => {
  const value = Number(text.replace(",", "."));
  return text.trim() && Number.isFinite(value) && value >= min && value <= 100 ? value : null;
};

/** Discount codes for influencers: the list, and a form for a new one. */
export function AdminCodes() {
  const { t, lang } = useLang();
  const { saved, markSaved } = useSavedMark();
  const { data, error, setError, reload } = useAdminData<InfluencerCode[]>(
    "/api/admin/influencer",
    "admin.codes.load_error",
  );
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [discount, setDiscount] = useState("10");
  const [commission, setCommission] = useState("10");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const discountPct = percent(discount, 1);
  const commissionPct = percent(commission, 0);
  const valid = Boolean(name.trim()) && code.length >= 4 && discountPct !== null && commissionPct !== null;

  const create = async () => {
    setBusy(true);
    setResult(null);
    try {
      await apiPost("/api/admin/influencer", {
        code,
        influencerName: name.trim(),
        discountPct,
        commissionPct,
      });
      setName("");
      setCode("");
      setResult({ ok: true, text: t("admin.codes.created") });
      reload();
    } catch {
      setResult({ ok: false, text: t("admin.codes.error") });
    } finally {
      setBusy(false);
    }
  };

  return (
    <SettingsPage
      title={t("admin.home.codes")}
      backHref="/admin"
      error={error}
      onDismissError={() => setError(null)}
      onRetry={reload}
    >
      {data ? (
        <SettingsGroup tone="gold">
          {data.map((row) => (
            <SettingsRow
              key={row.id}
              icon={BadgePercent}
              tone="gold"
              label={`${row.code} · ${row.influencer_name}`}
              hint={`${t("admin.codes.line", { discount: row.discount_pct, commission: row.commission_pct })} · ${t("admin.codes.wallet")}: ${formatCurrency(Number(row.wallet_balance), lang, "USD")}`}
              value={row.is_active ? undefined : t("admin.codes.off")}
              saved={saved === row.id}
              copies
              onClick={() =>
                void copyText(row.code).then((ok) => {
                  if (ok) markSaved(row.id);
                })
              }
            />
          ))}
          {data.length === 0 ? <p className="ad-empty">{t("admin.codes.empty")}</p> : null}
        </SettingsGroup>
      ) : null}

      <SettingsGroup title={t("admin.codes.new")} index={1}>
        <SettingsField id="code-name" label={t("admin.codes.name")}>
          <input
            id="code-name"
            className="st-input st-input--field"
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </SettingsField>
        <SettingsField id="code-code" label={t("admin.codes.code")}>
          <input
            id="code-code"
            className="st-input st-input--field"
            autoCapitalize="characters"
            autoCorrect="off"
            value={code}
            onChange={(e) =>
              setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 20))
            }
          />
        </SettingsField>
        <div className="ad-pair">
          <SettingsField id="code-discount" label={t("admin.codes.discount")}>
            <input
              id="code-discount"
              className="st-input st-input--field"
              inputMode="decimal"
              value={discount}
              onChange={(e) => setDiscount(e.target.value)}
            />
          </SettingsField>
          <SettingsField id="code-commission" label={t("admin.codes.commission")}>
            <input
              id="code-commission"
              className="st-input st-input--field"
              inputMode="decimal"
              value={commission}
              onChange={(e) => setCommission(e.target.value)}
            />
          </SettingsField>
        </div>
        <FormEnd
          result={result}
          label={t("admin.codes.create")}
          disabled={!valid || busy}
          onClick={() => void create()}
        />
      </SettingsGroup>
    </SettingsPage>
  );
}
