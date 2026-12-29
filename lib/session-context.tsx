"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  SessionAuthContext,
  SessionContext,
  SessionDataContext,
  type SessionAuthValue,
  type SessionContextValue,
  type SessionDataValue,
} from "@/lib/session-contexts";
import { useLang } from "@/lib/lang-context";
import { tryCreateBrowserSupabaseClient } from "@/lib/supabase/client";
import {
  apiGet,
  apiPatch,
  apiPost,
  ApiClientError,
} from "@/lib/api/client";
import { profileDtoToUserProfile, userProfileToUpdateInput } from "@/lib/profile-mapper";
import {
  EMPTY_USER_PROFILE,
  type UserProfile,
} from "@/lib/user";
import type { ProfileDTO } from "@/lib/types/domain.types";
import type { CheckInDTO } from "@/lib/types/domain.types";
import type { HomeDTO } from "@/lib/services/home.service";
import type { GemBalanceDTO } from "@/lib/services/gem-balance.service";
import type { StreakStatusDTO } from "@/lib/services/streak-status.service";
import type { KaiStateDTO } from "@/lib/services/kai-state.service";
import type { SessionBundleDTO } from "@/lib/services/session.service";
import type { ProfileUpdateInput } from "@/lib/validations/profile.schema";
import { syncFreezieBalanceFromServer } from "@/lib/freezie";
import { clearAuthLocalState, signOutUser } from "@/lib/auth/logout";
import { hasBrowserAuthCookie } from "@/lib/auth/browser-auth-hint";
import { alreadyCheckedInOnLocalDay } from "@/lib/check-in-gate";
import { deviceTimezone, timezoneToSync } from "@/lib/timezone-sync";
import { returnToNativeLoginShell } from "@/lib/native/sign-out-native";
import type { GuestReason } from "@/lib/session/session-gate";
import {
  clearCachedDisplayName,
  nameFromAccessToken,
  readCachedDisplayName,
  writeCachedDisplayName,
} from "@/lib/session/cached-display-name";
import {
  clearHomePaint,
  readHomePaint,
  writeHomePaint,
} from "@/lib/session/home-paint-cache";
import {
  clearNativeEntryTokens,
  consumeNativeEntryHandoff,
  hasNativeHandoffClient,
  hasNativeSessionHintCookie,
  hydrateNativeBearerCookie,
  NATIVE_ENTRY_ESTABLISH_PATH,
  readNativeEntryAccessToken,
  readNativeEntrySession,
} from "@/lib/native/native-entry-boot";

/** How long to wait for getSession before asking /api/session. WKWebView locks can sit for seconds. */
const SESSION_GET_TIMEOUT_MS = 250;

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise((resolve) => {
    const timer = window.setTimeout(() => resolve(fallback), ms);
    promise
      .then((value) => {
        window.clearTimeout(timer);
        resolve(value);
      })
      .catch(() => {
        window.clearTimeout(timer);
        resolve(fallback);
      });
  });
}

const DEFAULT_GEMS: GemBalanceDTO = {
  balance: 0,
  totalEarned: 0,
  totalSpent: 0,
};

const DEFAULT_STREAK: StreakStatusDTO = {
  currentStreak: 0,
  longestStreak: 0,
  freezieBalance: 0,
  lastCheckInDate: null,
  kaiUnlockedLevel: 1,
};

export function SessionProvider({ children }: { children: ReactNode }) {
  const { setUnit } = useLang();
  const [isLoading, setIsLoading] = useState(true);
  const [hasHydrated, setHasHydrated] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [guestReason, setGuestReason] = useState<GuestReason | null>(null);
  const [profile, setProfile] = useState<ProfileDTO | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile>(EMPTY_USER_PROFILE);
  const [gemBalance, setGemBalance] = useState<GemBalanceDTO>(DEFAULT_GEMS);
  const [streak, setStreak] = useState<StreakStatusDTO>(DEFAULT_STREAK);
  const [home, setHome] = useState<HomeDTO | null>(null);
  const [kai, setKai] = useState<KaiStateDTO | null>(null);
  const [referralCode, setReferralCode] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const [sessionError, setSessionError] = useState(false);
  const hasHydratedRef = useRef(false);
  const isAuthenticatedRef = useRef(false);
  const nativeCookiesEstablishedRef = useRef(false);
  hasHydratedRef.current = hasHydrated;
  isAuthenticatedRef.current = isAuthenticated;

  const clearSessionError = useCallback(() => setSessionError(false), []);

  const applyGuestState = useCallback((reason: GuestReason = "no_session") => {
    clearHomePaint();
    setIsAuthenticated(false);
    setGuestReason(reason);
    setProfile(null);
    setUserProfile(EMPTY_USER_PROFILE);
    setGemBalance(DEFAULT_GEMS);
    setStreak(DEFAULT_STREAK);
    setHome(null);
    setKai(null);
    setReferralCode("");
    setIsAdmin(false);
    setSessionError(false);
  }, []);

  const refreshSession = useCallback(async () => {
    hydrateNativeBearerCookie();
    const nativeShell = hasNativeHandoffClient();
    const hasHydrated = hasHydratedRef.current;
    const isAuthenticated = isAuthenticatedRef.current;
    // A refresh behind a member's screen stays quiet; without a member on
    // screen (first load, or retry after a failure) the screens must wait.
    if (!isAuthenticated || (!nativeShell && !hasHydrated)) {
      setIsLoading(true);
    }
    setGuestReason(null);
    setSessionError(false);

    const loadBundle = async () => apiGet<SessionBundleDTO>("/api/session");

    const tryEstablishNativeCookies = async (): Promise<boolean> => {
      const tokens = readNativeEntrySession();
      if (!tokens) return false;
      try {
        const response = await fetch(NATIVE_ENTRY_ESTABLISH_PATH, {
          method: "POST",
          credentials: "include",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(tokens),
        });
        return response.ok;
      } catch {
        return false;
      }
    };

    let establishPromise: Promise<boolean> | null = null;
    let redirectingToShell = false;
    try {
      const cachedName =
        readCachedDisplayName() || nameFromAccessToken(readNativeEntryAccessToken());
      if (cachedName) {
        setUserProfile((prev) =>
          prev.name === cachedName ? prev : { ...prev, name: cachedName },
        );
        setGuestReason(null);
      }

      // Cookie establish is a second round trip. The session call already
      // sends the stored bearer, so do not wait for cookies before it.
      if (readNativeEntrySession() && !nativeCookiesEstablishedRef.current) {
        establishPromise = tryEstablishNativeCookies().then((established) => {
          if (established) nativeCookiesEstablishedRef.current = true;
          return established;
        });
      }

      // Name is already on screen from the local cache. A parallel /api/profile
      // only pays for another auth round trip before the bundle returns.
      if (!cachedName) {
        void apiGet<ProfileDTO>("/api/profile")
          .then((early) => {
            if (!early.displayName) return;
            setIsAuthenticated(true);
            setGuestReason(null);
            setProfile(early);
            setUserProfile(profileDtoToUserProfile(early));
            writeCachedDisplayName(early.displayName);
          })
          .catch(() => undefined);
      }

      let bundle: SessionBundleDTO;
      try {
        bundle = await loadBundle();
      } catch (firstError) {
        // Cookie jar empty but storage has tokens — establish once, then retry.
        if (
          firstError instanceof ApiClientError &&
          firstError.code === "UNAUTHORIZED" &&
          (nativeShell || Boolean(readNativeEntryAccessToken()))
        ) {
          const established = establishPromise
            ? await establishPromise
            : await tryEstablishNativeCookies();
          if (established) {
            nativeCookiesEstablishedRef.current = true;
            bundle = await loadBundle();
          } else {
            throw firstError;
          }
        } else {
          throw firstError;
        }
      }
      setIsAuthenticated(true);
      setGuestReason(null);
      setProfile(bundle.profile);
      setIsAdmin(bundle.isAdmin);
      setUserProfile(profileDtoToUserProfile(bundle.profile));
      writeCachedDisplayName(bundle.profile.displayName);
      setGemBalance(bundle.gems);
      setStreak(bundle.streak);
      syncFreezieBalanceFromServer(bundle.streak.freezieBalance);
      setReferralCode(bundle.referral.referralCode);
      setHome(bundle.home);
      if (bundle.home?.unitSystem) setUnit(bundle.home.unitSystem);
      setKai(bundle.kai);
      writeHomePaint({
        profile: bundle.profile,
        gems: bundle.gems,
        streak: bundle.streak,
        home: bundle.home,
        kai: bundle.kai,
        referralCode: bundle.referral.referralCode,
        isAdmin: bundle.isAdmin,
      });
      if (!nativeShell) {
        clearNativeEntryTokens();
      } else if (!nativeCookiesEstablishedRef.current && !establishPromise) {
        nativeCookiesEstablishedRef.current = true;
        void tryEstablishNativeCookies();
      }

      // K-007: save the device timezone first so the check-in below (and
      // every later "today") is computed on the user's own day.
      const savedTimezone = bundle.profile.timezone ?? "UTC";
      const timezoneToSave = timezoneToSync(savedTimezone, deviceTimezone());
      const timezoneReady: Promise<string> = timezoneToSave
        ? apiPatch<ProfileDTO>("/api/profile", { timezone: timezoneToSave })
            .then((updated) => {
              setProfile(updated);
              setUserProfile(profileDtoToUserProfile(updated));
              return updated.timezone ?? timezoneToSave;
            })
            .catch(() => savedTimezone)
        : Promise.resolve(savedTimezone);

      void timezoneReady.then((timezone) => {
        if (alreadyCheckedInOnLocalDay(bundle.streak.lastCheckInDate, timezone)) {
          return;
        }
        void apiPost<CheckInDTO>("/api/check-in")
          .then((result) => {
            setGemBalance((prev) => ({ ...prev, balance: result.gemBalance }));
            setStreak((prev) => ({
              ...prev,
              currentStreak: result.currentStreak,
              longestStreak: result.longestStreak,
              freezieBalance: result.freezieBalance,
              lastCheckInDate: result.checkedInDate,
              kaiUnlockedLevel: result.kaiUnlockedLevel,
            }));
            syncFreezieBalanceFromServer(result.freezieBalance);
            void apiGet<HomeDTO>("/api/home")
              .then((homeData) => setHome(homeData))
              .catch(() => undefined);
          })
          .catch(() => undefined);
      });
    } catch (error) {
      if (error instanceof ApiClientError && error.code === "UNAUTHORIZED") {
        // Native WebView goes straight back to the login shell; SessionGate sends the web to sign-in.
        clearNativeEntryTokens();
        nativeCookiesEstablishedRef.current = false;
        redirectingToShell = await returnToNativeLoginShell();
        if (!redirectingToShell) applyGuestState();
      } else {
        setSessionError(true);
      }
    } finally {
      if (!redirectingToShell) {
        setIsLoading(false);
        setHasHydrated(true);
      }
    }
  }, [applyGuestState, setUnit]);

  const signOut = useCallback(async () => {
    const result = await signOutUser();
    clearCachedDisplayName();
    applyGuestState("signed_out");
    setIsLoading(false);
    setHasHydrated(true);
    return result.ok;
  }, [applyGuestState]);

  useLayoutEffect(() => {
    try {
      const paint = readHomePaint();
      if (!paint) return;
      setIsAuthenticated(true);
      setGuestReason(null);
      setProfile(paint.profile);
      setUserProfile(profileDtoToUserProfile(paint.profile));
      setGemBalance(paint.gems);
      setStreak(paint.streak);
      syncFreezieBalanceFromServer(paint.streak.freezieBalance);
      setReferralCode(paint.referralCode);
      setHome(paint.home);
      setKai(paint.kai);
      setIsAdmin(paint.isAdmin);
      if (paint.profile.displayName) writeCachedDisplayName(paint.profile.displayName);
    } catch {
      clearHomePaint();
    }
  }, []);

  useEffect(() => {
    if (!isAuthenticated || !profile || !home) return;
    writeHomePaint({
      profile,
      gems: gemBalance,
      streak,
      home,
      kai,
      referralCode,
      isAdmin,
    });
  }, [isAuthenticated, profile, gemBalance, streak, home, kai, referralCode, isAdmin]);

  useEffect(() => {
    let cancelled = false;

    const finishGuest = () => {
      if (cancelled) return;
      applyGuestState();
      setIsLoading(false);
      setHasHydrated(true);
    };

    const probeCookieOrHandoff = () => {
      const nativeHandoff = consumeNativeEntryHandoff();
      const nativeToken = Boolean(readNativeEntryAccessToken());
      if (nativeHandoff || nativeToken || hasBrowserAuthCookie() || hasNativeSessionHintCookie()) {
        void refreshSession();
        return;
      }
      finishGuest();
    };

    if (
      typeof window !== "undefined" &&
      window.location.pathname.startsWith("/login/native-entry")
    ) {
      return () => {
        cancelled = true;
      };
    }

    hydrateNativeBearerCookie();

    if (hasNativeHandoffClient()) {
      void refreshSession();
      return () => {
        cancelled = true;
      };
    }

    const supabase = tryCreateBrowserSupabaseClient();
    if (!supabase) {
      probeCookieOrHandoff();
      return () => {
        cancelled = true;
      };
    }

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        clearAuthLocalState();
        applyGuestState("signed_out");
        return;
      }
      if (event === "SIGNED_IN") {
        void refreshSession();
      }
    });

    void (async () => {
      const hinted =
        hasBrowserAuthCookie() ||
        hasNativeHandoffClient() ||
        Boolean(readNativeEntryAccessToken());
      if (hinted) {
        void refreshSession();
        return;
      }
      let settled = false;
      const result = await withTimeout(
        supabase.auth.getSession().then((value) => {
          settled = true;
          return value;
        }),
        SESSION_GET_TIMEOUT_MS,
        null,
      );
      if (cancelled) return;
      if (
        result?.data.session ||
        hasBrowserAuthCookie() ||
        consumeNativeEntryHandoff() ||
        readNativeEntryAccessToken()
      ) {
        void refreshSession();
        return;
      }
      if (!settled) {
        // Cookie is httpOnly, or getSession is still locked. Ask the server.
        void refreshSession();
        return;
      }
      finishGuest();
    })();

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, [applyGuestState, refreshSession]);

  const updateProfile = useCallback(
    async (form: UserProfile) => {
      if (!profile || !isAuthenticated) {
        setUserProfile(form);
        return;
      }

      let avatarUrl = form.avatar;
      if (form.avatar.startsWith("data:image")) {
        const match = form.avatar.match(/^data:(image\/\w+);base64,(.+)$/);
        if (match) {
          const mime = match[1] as "image/jpeg" | "image/png" | "image/webp";
          const uploaded = await apiPost<{ avatarUrl: string | null }>(
            "/api/profile/avatar",
            { imageBase64: match[2], mimeType: mime },
          );
          if (uploaded.avatarUrl) avatarUrl = uploaded.avatarUrl;
        }
      }

      const payload: ProfileUpdateInput = userProfileToUpdateInput(
        { ...form, avatar: avatarUrl },
        profile,
      );
      const updated = await apiPatch<ProfileDTO>("/api/profile", payload);
      setProfile(updated);
      setUserProfile(profileDtoToUserProfile(updated));
    },
    [profile, isAuthenticated],
  );

  const applyGemBalance = useCallback((balance: number) => {
    setGemBalance((prev) => ({ ...prev, balance }));
  }, []);

  const applyChestClaim = useCallback(
    (balances: { gemBalance: number; freezieBalance: number }) => {
      applyGemBalance(balances.gemBalance);
      setStreak((prev) => ({ ...prev, freezieBalance: balances.freezieBalance }));
      syncFreezieBalanceFromServer(balances.freezieBalance);
    },
    [applyGemBalance],
  );

  const refreshHome = useCallback(async (locale?: string) => {
    if (!isAuthenticated) return true;
    try {
      const qs = locale ? `?locale=${encodeURIComponent(locale)}` : "";
      const homeData = await apiGet<HomeDTO>(`/api/home${qs}`);
      setHome(homeData);
      return true;
    } catch {
      return false;
    }
  }, [isAuthenticated]);

  const checkIn = useCallback(async () => {
    const result = await apiPost<CheckInDTO>("/api/check-in");
    setGemBalance((prev) => ({ ...prev, balance: result.gemBalance }));
    setStreak((prev) => ({
      ...prev,
      currentStreak: result.currentStreak,
      longestStreak: result.longestStreak,
      freezieBalance: result.freezieBalance,
      lastCheckInDate: result.checkedInDate,
      kaiUnlockedLevel: result.kaiUnlockedLevel,
    }));
    syncFreezieBalanceFromServer(result.freezieBalance);
    void apiGet<HomeDTO>("/api/home")
      .then((homeData) => setHome(homeData))
      .catch(() => undefined);
    return result;
  }, []);

  const displayName = useMemo(() => {
    if (isAuthenticated && profile?.displayName) return profile.displayName;
    const immediate =
      readCachedDisplayName() || nameFromAccessToken(readNativeEntryAccessToken());
    if (immediate) return immediate;
    if (isLoading || hasNativeHandoffClient()) return "";
    return home?.displayName ?? "";
  }, [isAuthenticated, isLoading, profile, home]);

  const authValue = useMemo<SessionAuthValue>(
    () => ({
      isLoading,
      isAuthenticated,
      guestReason,
      isAdmin,
      sessionError,
      clearSessionError,
      refreshSession,
      signOut,
    }),
    [
      isLoading,
      isAuthenticated,
      guestReason,
      isAdmin,
      sessionError,
      clearSessionError,
      refreshSession,
      signOut,
    ],
  );

  const dataValue = useMemo<SessionDataValue>(
    () => ({
      profile,
      userProfile,
      displayName,
      gemBalance,
      streak,
      home,
      kai,
      referralCode,
      refreshHome,
      applyGemBalance,
      applyChestClaim,
      updateProfile,
      checkIn,
    }),
    [
      profile,
      userProfile,
      displayName,
      gemBalance,
      streak,
      home,
      kai,
      referralCode,
      refreshHome,
      applyGemBalance,
      applyChestClaim,
      updateProfile,
      checkIn,
    ],
  );

  const value = useMemo<SessionContextValue>(
    () => ({ ...authValue, ...dataValue }),
    [authValue, dataValue],
  );

  return (
    <SessionAuthContext.Provider value={authValue}>
      <SessionDataContext.Provider value={dataValue}>
        <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
      </SessionDataContext.Provider>
    </SessionAuthContext.Provider>
  );
}

export {
  useSession,
  useSessionAuth,
  useSessionData,
  useSessionOptional,
} from "@/lib/session-contexts";
