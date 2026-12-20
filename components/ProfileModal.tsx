"use client";

import { useState, useRef, useId } from "react";
import { X, MapPin, Ruler, Weight, VenusAndMars, Leaf, Sparkles, Pencil, Check, Camera } from "lucide-react";
import { useLang } from "@/lib/lang-context";
import { InlineAlert } from "@/components/InlineAlert";
import { MotionDialog } from "@/components/ui/MotionDialog";
import { useToast } from "@/components/ui/ToastProvider";
import { PremiumImage } from "@/components/ui/PremiumImage";
import { genderLabelKey, parseGenderInput } from "@/lib/profile-mapper";
import type { UserProfile } from "@/lib/user";

type ProfileModalProps = {
  isOpen: boolean;
  onClose: () => void;
  profile: UserProfile;
  onSave?: (updated: UserProfile) => Promise<void>;
};

export function ProfileModal({ isOpen, onClose, profile, onSave }: ProfileModalProps) {
  const { t, unit } = useLang();
  const { toast } = useToast();
  const idPrefix = useId();
  const errorId = `${idPrefix}-error`;
  const fid = (name: string) => `${idPrefix}-${name}`;

  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<UserProfile>({ ...profile });
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const nameInvalid = !form.name.trim();

  const handleChange = (field: keyof UserProfile, value: string | boolean) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleSave = async () => {
    if (!onSave || saving) return;
    if (!form.name.trim()) {
      setSaveError(t("profile.validation.name_required"));
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      await onSave(form);
      setEditing(false);
      toast({ title: t("profile.save_success"), tone: "success" });
    } catch {
      setSaveError(t("profile.save_error"));
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    setForm({ ...profile });
    setEditing(false);
    setSaveError(null);
  };

  // Görüntüleme modu
  if (!editing) {
    return (
      <MotionDialog
        open={isOpen}
        onClose={onClose}
        labelledBy="profile-modal-title"
        className="z-50"
        panelClassName="relative mx-4 w-full max-w-sm overflow-hidden rounded-[var(--r-hero)] border border-[var(--ink-line-strong)] bg-[var(--ink-1)] shadow-2xl shadow-black/60"
        footer={
          <div className="px-5 pb-5">
            <button
              onClick={() => { setForm({ ...profile }); setEditing(true); }}
              className="flex min-h-11 w-full items-center justify-center gap-2 rounded-[var(--r-control)] bg-[image:var(--brand-gradient)] text-sm font-semibold text-[var(--fg-1)] shadow-[0_10px_26px_-12px_rgb(109_50_224/0.8)] transition active:scale-[0.97] [@media(hover:hover)]:hover:brightness-110"
            >
              <Pencil className="h-4 w-4" />
              {t("profile.edit_button")}
            </button>
          </div>
        }
      >
        <div>
          {/* Header */}
          <div className="flex items-center justify-between border-b border-[var(--ink-line)] px-5 py-4">
            <h2 id="profile-modal-title" className="text-sm font-semibold text-[var(--fg-1)]">{t("profile.modal_title")}</h2>
            <button
              onClick={onClose}
              aria-label={t("common.dismiss")}
              className="touch-44 flex h-11 w-11 items-center justify-center rounded-full bg-[var(--ink-2)] text-[var(--fg-2)] transition active:scale-95 [@media(hover:hover)]:hover:bg-[var(--ink-3)] [@media(hover:hover)]:hover:text-[var(--fg-1)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Profil içeriği */}
          <div className="flex flex-col items-center px-6 py-6">
            {/* Avatar */}
            <div className="relative mb-4">
              <div className="absolute -inset-2 rounded-full bg-gradient-to-br from-purple-500/30 to-violet-600/20 blur-xl" />
              <div className="relative h-24 w-24 overflow-hidden rounded-full border-2 border-[color-mix(in_srgb,var(--accent)_35%,transparent)]">
                <PremiumImage
                  src={profile.avatar}
                  alt={profile.name}
                  width={96}
                  height={96}
                  className="avatar-photo h-full w-full"
                  unoptimized={profile.avatar.startsWith("data:")}
                />
              </div>
              {/* Natural rozeti */}
              <div className={`absolute -bottom-1 -end-1 flex h-7 w-7 items-center justify-center rounded-full shadow-lg shadow-black/40 ${profile.isNatural ? "bg-[var(--good)]" : "bg-[var(--gold)]"}`}>
                {profile.isNatural ? (
                  <Leaf className="h-4 w-4 text-white" />
                ) : (
                  <Sparkles className="h-4 w-4 text-white" />
                )}
              </div>
            </div>

            {/* İsim */}
            <h3 className="text-lg font-bold text-[var(--fg-1)] [text-wrap:balance]">{profile.name}</h3>

            {/* Natural / Değil etiketi */}
            <div className={`mt-1.5 flex items-center gap-1 rounded-full px-3 py-0.5 text-xs font-medium ${
              profile.isNatural
                ? "bg-[color-mix(in_srgb,var(--good)_15%,transparent)] text-[var(--good)]"
                : "bg-[color-mix(in_srgb,var(--gold)_15%,transparent)] text-[var(--gold)]"
            }`}>
              {profile.isNatural ? (
                <>
                  <Leaf className="h-3 w-3" />
                  {t("profile.natural_badge")}
                </>
              ) : (
                <>
                  <Sparkles className="h-3 w-3" />
                  {t("profile.enhanced_badge")}
                </>
              )}
            </div>

            {/* Bio */}
            <p className="mt-4 text-center text-xs leading-relaxed text-[var(--fg-2)] [text-wrap:pretty]">
              {profile.bio}
            </p>

            {/* Detay kartları */}
            <div className="mt-6 grid w-full grid-cols-2 gap-3">
              <div className="flex items-center gap-3 rounded-[var(--r-card)] bg-[var(--ink-2)] px-4 py-3 ring-1 ring-[var(--ink-line)]">
                <div className="flex h-8 w-8 items-center justify-center rounded-[calc(var(--r-control)-2px)] bg-[color-mix(in_srgb,var(--coach-kai)_15%,transparent)]">
                  <VenusAndMars className="h-4 w-4 text-[var(--coach-kai)]" />
                </div>
                <div className="flex flex-col">
                  <span className="text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--fg-3)]">{t("profile.field_gender")}</span>
                  <span className="text-xs font-medium text-[var(--fg-1)]">
                    {t(genderLabelKey(profile.gender))}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-3 rounded-[var(--r-card)] bg-[var(--ink-2)] px-4 py-3 ring-1 ring-[var(--ink-line)]">
                <div className="flex h-8 w-8 items-center justify-center rounded-[calc(var(--r-control)-2px)] bg-[color-mix(in_srgb,var(--coach-leo)_15%,transparent)]">
                  <Ruler className="h-4 w-4 text-[var(--coach-leo)]" />
                </div>
                <div className="flex flex-col">
                  <span className="text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--fg-3)]">{t("profile.field_height")}</span>
                  <span className="text-xs font-medium text-[var(--fg-1)]">{profile.height}</span>
                </div>
              </div>

              <div className="flex items-center gap-3 rounded-[var(--r-card)] bg-[var(--ink-2)] px-4 py-3 ring-1 ring-[var(--ink-line)]">
                <div className="flex h-8 w-8 items-center justify-center rounded-[calc(var(--r-control)-2px)] bg-[color-mix(in_srgb,var(--ember)_15%,transparent)]">
                  <Weight className="h-4 w-4 text-[var(--ember)]" />
                </div>
                <div className="flex flex-col">
                  <span className="text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--fg-3)]">{t("profile.field_weight")}</span>
                  <span className="text-xs font-medium text-[var(--fg-1)]">{profile.weight}</span>
                </div>
              </div>

              <div className="flex items-center gap-3 rounded-[var(--r-card)] bg-[var(--ink-2)] px-4 py-3 ring-1 ring-[var(--ink-line)]">
                <div className="flex h-8 w-8 items-center justify-center rounded-[calc(var(--r-control)-2px)] bg-[color-mix(in_srgb,var(--coach-maya)_15%,transparent)]">
                  <MapPin className="h-4 w-4 text-[var(--coach-maya)]" />
                </div>
                <div className="flex flex-col">
                  <span className="text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--fg-3)]">{t("profile.field_location")}</span>
                  <span className="text-xs font-medium text-[var(--fg-1)]">{profile.location}</span>
                </div>
              </div>
            </div>

          </div>
        </div>
      </MotionDialog>
    );
  }

  // Düzenleme modu
  return (
    <MotionDialog
      open={isOpen}
      onClose={handleCancel}
      labelledBy="profile-edit-title"
      className="z-50"
      panelClassName="relative mx-4 w-full max-w-sm overflow-hidden rounded-[var(--r-hero)] border border-[var(--ink-line-strong)] bg-[var(--ink-1)] shadow-2xl shadow-black/60"
      footer={
        <div className="flex gap-3 px-5 pb-5">
          <button
            onClick={handleCancel}
            disabled={saving}
            className="flex min-h-11 flex-1 items-center justify-center rounded-[var(--r-control)] border border-[var(--ink-line)] bg-[var(--ink-2)] text-sm font-medium text-[var(--fg-2)] transition active:scale-[0.97] [@media(hover:hover)]:hover:bg-[var(--ink-3)] disabled:opacity-50"
          >
            {t("profile.cancel_button")}
          </button>
          <button
            data-keyboard-cta
            onClick={() => void handleSave()}
            disabled={saving}
            className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-[var(--r-control)] bg-[image:var(--brand-gradient)] text-sm font-semibold text-[var(--fg-1)] shadow-[0_10px_26px_-12px_rgb(109_50_224/0.8)] transition active:scale-[0.97] [@media(hover:hover)]:hover:brightness-110 disabled:opacity-50"
          >
            <Check className="h-4 w-4" />
            {saving ? t("profile.saving") : t("profile.save_button")}
          </button>
        </div>
      }
    >
      <div>
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--ink-line)] px-5 py-4">
          <h2 id="profile-edit-title" className="text-sm font-semibold text-[var(--fg-1)]">{t("profile.edit_title")}</h2>
          <button
            onClick={handleCancel}
            aria-label={t("common.dismiss")}
            className="touch-44 flex h-11 w-11 items-center justify-center rounded-full bg-[var(--ink-2)] text-[var(--fg-2)] transition active:scale-95 [@media(hover:hover)]:hover:bg-[var(--ink-3)] [@media(hover:hover)]:hover:text-[var(--fg-1)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Düzenleme formu */}
        <div className="flex flex-col gap-4 px-6 py-6">
          {/* Gizli file input */}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              const reader = new FileReader();
              reader.onload = () => {
                handleChange("avatar", reader.result as string);
              };
              reader.readAsDataURL(file);
            }}
          />

          {/* Profil fotoğrafı - tıklanabilir */}
          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="group relative"
            >
              <div className="absolute -inset-2 rounded-full bg-gradient-to-br from-purple-500/30 to-violet-600/20 blur-xl" />
              <div className="relative h-24 w-24 overflow-hidden rounded-full border-2 border-[color-mix(in_srgb,var(--accent)_35%,transparent)] transition group-hover:border-[color-mix(in_srgb,var(--accent)_65%,transparent)]">
                <PremiumImage
                  src={form.avatar}
                  alt={form.name}
                  width={96}
                  height={96}
                  className="avatar-photo h-full w-full"
                  unoptimized={form.avatar.startsWith("data:")}
                />
                {/* Hover overlay */}
                <div className="absolute inset-0 flex items-center justify-center bg-black/50 opacity-0 transition group-hover:opacity-100">
                  <Camera className="h-6 w-6 text-white" />
                </div>
              </div>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-11 px-2 text-xs font-medium text-[var(--accent)] transition active:opacity-70"
            >
              {t("profile.change_photo")}
            </button>
          </div>

          {/* İsim */}
          <div className="flex flex-col gap-1.5">
            <label htmlFor={fid("name")} className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--fg-3)]">
              {t("profile.name")}
            </label>
            <input
              id={fid("name")}
              type="text"
              value={form.name}
              onChange={(e) => handleChange("name", e.target.value)}
              className="w-full rounded-[var(--r-control)] border border-[var(--ink-line)] bg-[var(--ink-2)] px-4 py-2.5 text-sm text-[var(--fg-1)] outline-none transition placeholder:text-[var(--fg-3)] focus:border-[color-mix(in_srgb,var(--accent)_60%,transparent)] focus:bg-[var(--ink-3)]"
              placeholder={t("profile.placeholder_name")}
              aria-invalid={saveError && nameInvalid ? true : undefined}
              aria-describedby={saveError ? errorId : undefined}
            />
          </div>

          {/* Bio */}
          <div className="flex flex-col gap-1.5">
            <label htmlFor={fid("bio")} className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--fg-3)]">
              {t("profile.bio")}
            </label>
            <textarea
              id={fid("bio")}
              value={form.bio}
              onChange={(e) => handleChange("bio", e.target.value)}
              rows={2}
              className="w-full resize-none rounded-[var(--r-control)] border border-[var(--ink-line)] bg-[var(--ink-2)] px-4 py-2.5 text-sm text-[var(--fg-1)] outline-none transition placeholder:text-[var(--fg-3)] focus:border-[color-mix(in_srgb,var(--accent)_60%,transparent)] focus:bg-[var(--ink-3)]"
              placeholder={t("profile.placeholder_bio")}
              aria-describedby={saveError ? errorId : undefined}
            />
          </div>

          {/* Cinsiyet */}
          <div className="flex flex-col gap-1.5">
            <label htmlFor={fid("gender")} className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--fg-3)]">
              {t("profile.field_gender")}
            </label>
            <select
              id={fid("gender")}
              value={parseGenderInput(form.gender)}
              onChange={(e) => handleChange("gender", e.target.value)}
              className="w-full rounded-[var(--r-control)] border border-[var(--ink-line)] bg-[var(--ink-2)] px-4 py-2.5 text-sm text-[var(--fg-1)] outline-none transition focus:border-[color-mix(in_srgb,var(--accent)_60%,transparent)] focus:bg-[var(--ink-3)]"
            >
              <option value="male" className="bg-[var(--ink-2)]">{t("profile.gender_male")}</option>
              <option value="female" className="bg-[var(--ink-2)]">{t("profile.gender_female")}</option>
              <option value="prefer_not_to_say" className="bg-[var(--ink-2)]">{t("profile.gender_unspecified")}</option>
            </select>
          </div>

          {/* Boy & Kilo - yan yana */}
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <label htmlFor={fid("height")} className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--fg-3)]">
                {t("profile.field_height")}
              </label>
              <input
                id={fid("height")}
                type="text"
                value={form.height}
                onChange={(e) => handleChange("height", e.target.value)}
                className="w-full rounded-[var(--r-control)] border border-[var(--ink-line)] bg-[var(--ink-2)] px-4 py-2.5 text-sm text-[var(--fg-1)] outline-none transition placeholder:text-[var(--fg-3)] focus:border-[color-mix(in_srgb,var(--accent)_60%,transparent)] focus:bg-[var(--ink-3)]"
                placeholder={unit === "metric" ? t("profile.placeholder_height_metric") : t("profile.placeholder_height_imperial")}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor={fid("weight")} className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--fg-3)]">
                {t("profile.field_weight")}
              </label>
              <input
                id={fid("weight")}
                type="text"
                value={form.weight}
                onChange={(e) => handleChange("weight", e.target.value)}
                className="w-full rounded-[var(--r-control)] border border-[var(--ink-line)] bg-[var(--ink-2)] px-4 py-2.5 text-sm text-[var(--fg-1)] outline-none transition placeholder:text-[var(--fg-3)] focus:border-[color-mix(in_srgb,var(--accent)_60%,transparent)] focus:bg-[var(--ink-3)]"
                placeholder={unit === "metric" ? t("profile.placeholder_weight_metric") : t("profile.placeholder_weight_imperial")}
              />
            </div>
          </div>

          {/* Konum */}
          <div className="flex flex-col gap-1.5">
            <label htmlFor={fid("location")} className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--fg-3)]">
              {t("profile.field_location")}
            </label>
            <input
              id={fid("location")}
              type="text"
              value={form.location}
              onChange={(e) => handleChange("location", e.target.value)}
              className="w-full rounded-[var(--r-control)] border border-[var(--ink-line)] bg-[var(--ink-2)] px-4 py-2.5 text-sm text-[var(--fg-1)] outline-none transition placeholder:text-[var(--fg-3)] focus:border-[color-mix(in_srgb,var(--accent)_60%,transparent)] focus:bg-[var(--ink-3)]"
              placeholder={t("profile.placeholder_location")}
            />
          </div>

          {/* Natural / Destekli seçimi */}
          <div className="flex flex-col gap-1.5">
            <label id={fid("status-label")} className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--fg-3)]">
              {t("profile.field_status")}
            </label>
            <div className="flex gap-2" role="group" aria-labelledby={fid("status-label")}>
              <button
                type="button"
                onClick={() => handleChange("isNatural", true)}
                aria-pressed={form.isNatural}
                className={`flex flex-1 items-center justify-center gap-2 rounded-[var(--r-control)] border py-2.5 text-sm font-medium transition ${
                  form.isNatural
                    ? "border-[color-mix(in_srgb,var(--good)_50%,transparent)] bg-[color-mix(in_srgb,var(--good)_15%,transparent)] text-[var(--good)]"
                    : "border-[var(--ink-line)] bg-[var(--ink-2)] text-[var(--fg-2)] [@media(hover:hover)]:hover:border-[var(--ink-line-strong)]"
                }`}
              >
                <Leaf className="h-4 w-4" />
                {t("profile.natural_badge")}
              </button>
              <button
                type="button"
                onClick={() => handleChange("isNatural", false)}
                aria-pressed={!form.isNatural}
                className={`flex flex-1 items-center justify-center gap-2 rounded-[var(--r-control)] border py-2.5 text-sm font-medium transition ${
                  !form.isNatural
                    ? "border-[color-mix(in_srgb,var(--gold)_50%,transparent)] bg-[color-mix(in_srgb,var(--gold)_15%,transparent)] text-[var(--gold)]"
                    : "border-[var(--ink-line)] bg-[var(--ink-2)] text-[var(--fg-2)] [@media(hover:hover)]:hover:border-[var(--ink-line-strong)]"
                }`}
              >
                <Sparkles className="h-4 w-4" />
                {t("profile.enhanced_badge")}
              </button>
            </div>
          </div>

          {/* Butonlar */}
          {saveError && (
            <div id={errorId}>
              <InlineAlert message={saveError} dismissLabel={t("common.dismiss")} onDismiss={() => setSaveError(null)} />
            </div>
          )}
        </div>
      </div>
    </MotionDialog>
  );
}
