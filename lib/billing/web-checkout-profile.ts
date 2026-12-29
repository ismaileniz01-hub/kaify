import type { ProfileDTO } from "@/lib/types/domain.types";

/**
 * Pricing lives on the marketing layout (no SessionProvider). Cookie-backed
 * GET /api/profile is how checkout learns the signed-in user id.
 */
export async function fetchWebCheckoutProfile(): Promise<ProfileDTO | null> {
  try {
    // On demand: visitors without an account never need the API client (100 KB).
    const { apiGet } = await import("@/lib/api/client");
    return await apiGet<ProfileDTO>("/api/profile");
  } catch {
    return null;
  }
}
