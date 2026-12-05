import { createServerClient } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { cookies, headers } from "next/headers";
import type { Database } from "@/lib/types/database.types";
import {
  assertServerRuntime,
  getSupabasePublicEnv,
} from "@/lib/supabase/env";
import { isSessionPastMaxAge } from "@/lib/auth/session-max-age";
import { supabaseCookieOptions } from "@/lib/supabase/cookie-options";

export type ServerSupabaseClient = SupabaseClient<Database>;

/**
 * Server Supabase client — cookie-backed session, anon key only.
 * Use in Server Components, Server Actions, and Route Handlers.
 */
export async function createServerSupabaseClient(): Promise<ServerSupabaseClient> {
  assertServerRuntime("createServerSupabaseClient");

  const { url, anonKey } = getSupabasePublicEnv();
  const authorization = (await headers()).get("authorization");
  if (authorization?.toLowerCase().startsWith("bearer ")) {
    return createClient<Database>(url, anonKey, {
      global: { headers: { Authorization: authorization } },
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
  }

  const cookieStore = await cookies();

  return createServerClient<Database>(url, anonKey, {
    cookieOptions: supabaseCookieOptions(),
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // setAll can run from a Server Component where cookies are read-only.
          // Session refresh in middleware keeps auth cookies in sync.
        }
      },
    },
  });
}

/** The request's GoTrue-validated user, its access token and MFA state. */
export type ServerAuth = {
  id: string;
  email: string | undefined;
  /** The exact token GoTrue vouched for in this call. */
  accessToken: string;
  /** The user has a verified TOTP factor (so AAL2 is required). */
  verifiedTotp: boolean;
};

/**
 * K-050: one GoTrue `/user` round trip per request. The token is read first
 * (Bearer header, else the cookie session, refreshed if expired) and that
 * exact token is validated, so its claims (aal, amr) can be trusted by the
 * MFA checks, and the user's factors come back with the same response
 * instead of from two more `/user` calls (listFactors + AAL lookup).
 */
export async function resolveServerAuth(request?: Request): Promise<ServerAuth | null> {
  const authorization =
    request?.headers.get("authorization")?.trim() ||
    (await headers()).get("authorization") ||
    "";
  const bearerToken = authorization.match(/^Bearer\s+(.+)$/i)?.[1]?.trim() ?? "";
  const { url, anonKey } = getSupabasePublicEnv();
  const supabase = bearerToken
    ? createClient<Database>(url, anonKey, {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
          detectSessionInUrl: false,
        },
      })
    : await createServerSupabaseClient();
  const accessToken =
    bearerToken ||
    (await supabase.auth.getSession()).data.session?.access_token ||
    "";
  if (!accessToken) {
    return null;
  }

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser(accessToken);

  if (error || !user) {
    return null;
  }

  if (isSessionPastMaxAge(accessToken)) {
    return null;
  }

  return {
    id: user.id,
    email: user.email,
    accessToken,
    verifiedTotp: (user.factors ?? []).some(
      (factor) => factor.factor_type === "totp" && factor.status === "verified",
    ),
  };
}

/**
 * Resolves the authenticated user from the server session.
 * Returns null when unauthenticated or when the session is invalid.
 */
export async function getServerAuthUser(request?: Request): Promise<{
  id: string;
  email: string | undefined;
} | null> {
  const auth = await resolveServerAuth(request);
  return auth ? { id: auth.id, email: auth.email } : null;
}
