import { SrOnlyLoading } from "@/components/i18n/SrOnlyLoading";

export default function AnalyticsLoading() {
  return (
    <div className="phone-shell analytics-gradient flex flex-col gap-4 px-4 pb-8 pt-14">
      <div className="h-8 w-36 premium-skeleton rounded-full" />
      <div className="h-40 premium-skeleton rounded-[var(--r-hero)]" />
      <div className="grid grid-cols-2 gap-3">
        <div className="h-28 premium-skeleton rounded-[var(--r-panel)]" />
        <div className="h-28 premium-skeleton rounded-[var(--r-panel)]" />
      </div>
      <SrOnlyLoading />
    </div>
  );
}
