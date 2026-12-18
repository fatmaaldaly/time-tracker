import { profileSchema, type Profile } from "@time-tracker/shared";
import { useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { ApiError, apiDownload, apiRequest, type DownloadedFile, type QueryValue, type RequestOptions } from "@/lib/api.ts";
import { env } from "@/lib/env.ts";
import { supabase } from "@/lib/supabase.ts";

export const DASHBOARD_ROLES: ReadonlyArray<Profile["role"]> = ["manager", "admin"];
export const NOT_A_MANAGER_MESSAGE = "This dashboard is for managers and admins. Employees clock in with the mobile app.";

type AuthState =
  | { status: "loading" }
  | { status: "signed-out"; notice: string | null }
  | { status: "signed-in"; profile: Profile };

interface AuthContextValue {
  state: AuthState;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: (notice?: string) => Promise<void>;
  /** The current access token; supabase-js refreshes it when it is about to expire. */
  getToken: () => Promise<string | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function currentToken(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

/** Loads the profile behind a token; only managers and admins get in. */
async function loadProfile(token: string): Promise<Profile> {
  const profile = await apiRequest(env.VITE_API_URL, "/auth/me", { schema: profileSchema, token });
  if (!DASHBOARD_ROLES.includes(profile.role)) throw new ApiError(403, "Forbidden", NOT_A_MANAGER_MESSAGE);
  return profile;
}

function signInMessage(message: string): string {
  if (/invalid login credentials/i.test(message)) return "That email and password don't match an account.";
  if (/email not confirmed/i.test(message)) return "Confirm your email address first, then sign in.";
  if (/fetch|network/i.test(message)) return "Can't reach the sign-in server. Check your connection and try again.";
  return message;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<AuthState>({ status: "loading" });

  const signOut = useCallback(
    async (notice?: string) => {
      await supabase.auth.signOut({ scope: "local" });
      queryClient.clear();
      setState({ status: "signed-out", notice: notice ?? null });
    },
    [queryClient],
  );

  useEffect(() => {
    let active = true;
    void (async () => {
      const token = await currentToken();
      if (!active) return;
      if (token === null) {
        setState({ status: "signed-out", notice: null });
        return;
      }
      try {
        const profile = await loadProfile(token);
        if (active) setState({ status: "signed-in", profile });
      } catch (error) {
        if (active) await signOut(error instanceof ApiError && error.statusCode !== 401 ? error.message : undefined);
      }
    })();

    // Another tab signed out, or the refresh token expired: leave the dashboard too.
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT" && active) {
        queryClient.clear();
        setState((current) => (current.status === "signed-out" ? current : { status: "signed-out", notice: null }));
      }
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, [queryClient, signOut]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error || data.session === null) {
        throw new ApiError(error?.status ?? 401, "Unauthorized", signInMessage(error?.message ?? "Sign-in failed."));
      }
      try {
        const profile = await loadProfile(data.session.access_token);
        setState({ status: "signed-in", profile });
      } catch (caught) {
        await supabase.auth.signOut({ scope: "local" });
        throw caught;
      }
    },
    [],
  );

  const value = useMemo(() => ({ state, signIn, signOut, getToken: currentToken }), [state, signIn, signOut]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (context === null) throw new Error("useAuth must be used inside <AuthProvider>");
  return context;
}

/** The signed-in manager. Only for screens behind the sign-in guard. */
export function useProfile(): Profile {
  const { state } = useAuth();
  if (state.status !== "signed-in") throw new Error("useProfile needs a signed-in user");
  return state.profile;
}

const SESSION_ENDED = "Your session has ended. Sign in again.";

/**
 * API calls with the signed-in user's token. A 401 means the session is gone: sign out and say so.
 */
export function useRequest() {
  const { getToken, signOut } = useAuth();
  return useCallback(
    async <T,>(path: string, options: Omit<RequestOptions<T>, "token">): Promise<T> => {
      try {
        return await apiRequest(env.VITE_API_URL, path, { ...options, token: await getToken() });
      } catch (error) {
        if (error instanceof ApiError && error.statusCode === 401) await signOut(SESSION_ENDED);
        throw error;
      }
    },
    [getToken, signOut],
  );
}

export function useDownload() {
  const { getToken, signOut } = useAuth();
  return useCallback(
    async (path: string, query: Record<string, QueryValue>, fallbackName: string): Promise<DownloadedFile> => {
      try {
        return await apiDownload(env.VITE_API_URL, path, { query, token: await getToken(), fallbackName });
      } catch (error) {
        if (error instanceof ApiError && error.statusCode === 401) await signOut(SESSION_ENDED);
        throw error;
      }
    },
    [getToken, signOut],
  );
}
