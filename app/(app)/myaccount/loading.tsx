import { SrOnlyLoading } from "@/components/i18n/SrOnlyLoading";
import { AccountSkeleton } from "@/components/account/AccountSkeleton";

export default function MyAccountLoading() {
  return (
    <div className="phone-shell analytics-gradient flex flex-col px-4 pb-8 pt-14">
      <AccountSkeleton />
      <SrOnlyLoading />
    </div>
  );
}
