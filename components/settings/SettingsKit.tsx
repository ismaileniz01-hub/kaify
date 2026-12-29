"use client";

import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { ChevronRight, Copy, type LucideIcon } from "lucide-react";
import { AppHeader } from "@/components/navigation/AppHeader";
import { InlineAlert } from "@/components/InlineAlert";
import { hapticSelection } from "@/lib/native/haptics";
import { useLang } from "@/lib/lang-context";

/** The colour of a row's icon tile: the coaches' colours, as on home. */
export type Tone = "kai" | "alex" | "maya" | "leo" | "ember" | "gold" | "plain";

/** One settings screen: header, scrolling board, errors in one place. */
export function SettingsPage({
  title,
  backHref = "/settings",
  root = false,
  error,
  onDismissError,
  onRetry,
  children,
}: {
  title: string;
  backHref?: string;
  /** The first screen rises in; the screens under it slide in from the side. */
  root?: boolean;
  error?: string | null;
  onDismissError?: () => void;
  onRetry?: () => void;
  children: ReactNode;
}) {
  const { t } = useLang();
  return (
    <div className="phone-shell st-page relative flex flex-col">
      <AppHeader backHref={backHref} backLabel={t("nav.back")} title={title} />
      <main className="st-board flex-1 overflow-y-auto" data-level={root ? "root" : "sub"}>
        {error ? (
          <InlineAlert
            message={error}
            onDismiss={onDismissError}
            onRetry={onRetry}
            retryLabel={t("common.retry")}
            dismissLabel={t("common.dismiss")}
          />
        ) : null}
        {children}
      </main>
    </div>
  );
}

export function SettingsGroup({
  title,
  note,
  index = 0,
  tone = "kai",
  danger = false,
  children,
}: {
  title?: string;
  /** One quiet line under the group. */
  note?: ReactNode;
  index?: number;
  tone?: Tone;
  danger?: boolean;
  children: ReactNode;
}) {
  return (
    <section className="st-section ink-enter" style={{ "--i": index } as CSSProperties}>
      {title ? <h2 className="ink-label st-group-title">{title}</h2> : null}
      <div className="st-group" data-tone={danger ? "alex" : tone}>
        {children}
      </div>
      {note ? <p className="ink-meta st-note">{note}</p> : null}
    </section>
  );
}

type RowProps = {
  icon: LucideIcon;
  tone?: Tone;
  label: string;
  hint?: ReactNode;
  /** Short state on the right, before the arrow ("Türkçe", "On"). */
  value?: ReactNode;
  href?: string;
  onClick?: () => void;
  /** A switch, a segmented control or a button on the right. */
  control?: ReactNode;
  danger?: boolean;
  disabled?: boolean;
  saved?: boolean;
  /** A tap copies the row instead of opening a page. */
  copies?: boolean;
};

export function SettingsRow({
  icon: Icon,
  tone = "kai",
  label,
  hint,
  value,
  href,
  onClick,
  control,
  danger = false,
  disabled = false,
  saved = false,
  copies = false,
}: RowProps) {
  const body = (
    <>
      <span className="st-icon" data-tone={danger ? "alex" : tone} aria-hidden>
        <Icon className="h-4 w-4" strokeWidth={1.9} />
      </span>
      <span className="st-text">
        <span className="st-label">{label}</span>
        {hint ? <span className="ink-meta">{hint}</span> : null}
      </span>
      <SavedMark show={saved} />
      {value ? <span className="st-value">{value}</span> : null}
      {control}
      {copies ? <Copy className="st-chevron h-4 w-4" strokeWidth={1.9} aria-hidden /> : null}
      {!control && !copies && (href || onClick) ? (
        <ChevronRight className="st-chevron h-4 w-4 rtl:rotate-180" strokeWidth={2} aria-hidden />
      ) : null}
    </>
  );
  const className = `st-row${href || onClick ? " st-row--link" : ""}${danger ? " st-row--danger" : ""}`;
  if (href) {
    return (
      <Link href={href} prefetch className={className} onClick={() => void hapticSelection()}>
        {body}
      </Link>
    );
  }
  if (onClick) {
    return (
      <button
        type="button"
        className={className}
        disabled={disabled}
        onClick={() => {
          void hapticSelection();
          onClick();
        }}
      >
        {body}
      </button>
    );
  }
  return <div className={className}>{body}</div>;
}

export function SettingsSwitch({
  checked,
  onChange,
  label,
  disabled = false,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      className="st-switch"
      onClick={() => {
        void hapticSelection();
        onChange(!checked);
      }}
    >
      <span className="st-switch__track" aria-hidden>
        <span className="st-switch__thumb" />
      </span>
    </button>
  );
}

/** A short tick that draws itself next to the control that was just saved. */
export function SavedMark({ show }: { show: boolean }) {
  const { t } = useLang();
  return (
    <span className="st-saved" role="status">
      {show ? (
        <>
          <svg viewBox="0 0 16 16" width="16" height="16" fill="none" aria-hidden>
            <path d="M3.5 8.5 6.6 11.5 12.5 4.8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span className="sr-only">{t("settings.saved")}</span>
        </>
      ) : null}
    </span>
  );
}

/** A labelled input or picker inside a group. */
export function SettingsField({
  id,
  label,
  icon: Icon,
  tone = "kai",
  error,
  saved = false,
  group = false,
  children,
}: {
  id: string;
  label: string;
  icon?: LucideIcon;
  tone?: Tone;
  error?: string;
  saved?: boolean;
  /** The control is a set of buttons that names itself. */
  group?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="st-field">
      {Icon ? (
        <span className="st-icon" data-tone={tone} aria-hidden>
          <Icon className="h-4 w-4" strokeWidth={1.9} />
        </span>
      ) : null}
      <div className="st-field__body">
        <span className="st-field__label">
          {group ? (
            <span className="ink-meta">{label}</span>
          ) : (
            <label htmlFor={id} className="ink-meta">
              {label}
            </label>
          )}
          <SavedMark show={saved} />
        </span>
        {children}
        {error ? (
          <p id={`${id}-error`} className="st-field__error" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </div>
  );
}
