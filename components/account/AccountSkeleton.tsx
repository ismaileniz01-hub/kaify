/**
 * Still blocks shaped like the account card: the route's loading screen and
 * the account and membership pages share it, so there is no spinner in between.
 */
export function AccountSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-hidden>
      <div className="mx-auto h-24 w-24 premium-skeleton rounded-full" />
      <div className="mx-auto h-6 w-40 premium-skeleton rounded-full" />
      <div className="mt-4 h-32 premium-skeleton rounded-[var(--r-hero)]" />
      <div className="h-20 premium-skeleton rounded-[var(--r-panel)]" />
    </div>
  );
}
