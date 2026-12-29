import { AuthLoadingFallback } from "@/components/auth/AuthLoadingFallback";

export default function SignupLoading() {
  return <AuthLoadingFallback destination="signup" />;
}
