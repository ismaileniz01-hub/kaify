import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@/lib/types/database.types";
import {
  getSupabasePublicEnv,
  SupabaseEnvError,
} from "@/lib/supabase/env";
import { supabaseCookieOptions } from "@/lib/supabase/cookie-options";

export type MiddlewareSupabaseClient = SupabaseClient<Database>;

export type SupabaseSessionRefreshResult = {
  response: NextResponse;
};

/**
 * Refreshes the Supabase auth session and syncs cookies on the edge response.
 * Call this from the root middleware.ts before returning NextResponse.next().
 *
 * K-050: this only keeps the cookies fresh; it makes no access decision.
 * getSession() refreshes an expired token and is free otherwise, while the
 * old getUser() added a GoTrue `/user` round trip to every request. Route
 * handlers and server pages still validate the user with GoTrue themselves
 * (resolveServerAuth).
 */
export async function updateSupabaseSession(
  request: NextRequest,
): Promise<SupabaseSessionRefreshResult> {
  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  });

  try {
    const { url, anonKey } = getSupabasePublicEnv();

    const supabase = createServerClient<Database>(url, anonKey, {
      cookieOptions: supabaseCookieOptions(),
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => {
            request.cookies.set(name, value);
          });

          response = NextResponse.next({
            request: {
              headers: request.headers,
            },
          });

          cookiesToSet.forEach(({ name, value, options }) => {
            response.cookies.set(name, value, options);
          });
        },
      },
    });

    await supabase.auth.getSession();
  } catch (error) {
    if (!(error instanceof SupabaseEnvError)) {
      throw error;
    }
    // Supabase is not configured yet — continue without session refresh.
  }

  return { response };
}
