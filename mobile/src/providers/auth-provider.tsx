import type { Profile, Session } from "@time-tracker/shared";
import { useQueryClient } from "@tanstack/react-query";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { AppState } from "react-native";
import { env } from "@/config/env";
import { ApiError, apiRequest, type RequestOptions } from "@/lib/api";
import { queryKeys } from "@/lib/query-client";
import { isExpired, msUntilExpiry } from "@/lib/session";
import { cancelAllReminders } from "@/lib/notifications";
import { clearSession, loadSession, saveSession } from "@/lib/session-store";

export type SignOutReason = "expired" | "manual";

type AuthState =
  | { status: "restoring" }
  | { status: "signed-out"; reason: SignOutReason | null }
  | { status: "signed-in"; session: Session };

interface AuthContextValue {
  state: AuthState;
  signIn: (session: Session, user: Profile) => Promise<void>;
  signOut: (reason?: SignOutReason) => Promise<void>;
  /** Calls the API with the session's token. A 401 signs the user out. */
  request: <T>(path: string, options: RequestOptions<T>) => Promise<T>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

// setTimeout can't wait longer than ~24.8 days; tokens last an hour, but stay safe.
const MAX_TIMER_MS = 2_147_483_647;

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<AuthState>({ status: "restoring" });
  const sessionRef = useRef<Session | null>(null);

  const signOut = async (reason: SignOutReason = "manual") => {
    sessionRef.current = null;
    setState({ status: "signed-out", reason });
    queryClient.clear();
    await clearSession();
    // Signing out on purpose (maybe handing the phone over) removes this person's reminders. An
    // expired session keeps them: the shifts haven't changed, only the token has.
    if (reason === "manual") await cancelAllReminders().catch(() => undefined);
  };

  const signIn = async (session: Session, user: Profile) => {
    await saveSession(session);
    sessionRef.current = session;
    queryClient.clear();
    queryClient.setQueryData(queryKeys.me, user);
    setState({ status: "signed-in", session });
  };

  const request = async <T,>(path: string, options: RequestOptions<T>): Promise<T> => {
    const session = sessionRef.current;
    if (session !== null && isExpired(session, Date.now())) {
      await signOut("expired");
      throw new ApiError(401, "Unauthorized", "Your session has expired. Please sign in again.");
    }
    try {
      return await apiRequest(env.apiUrl, path, { ...options, token: session?.accessToken ?? null });
    } catch (error) {
      if (error instanceof ApiError && error.statusCode === 401 && session !== null) await signOut("expired");
      throw error;
    }
  };

  // Restore the saved session once, at start-up.
  useEffect(() => {
    let cancelled = false;
    void loadSession().then(async (session) => {
      if (cancelled) return;
      if (session === null || isExpired(session, Date.now())) {
        await clearSession();
        setState({ status: "signed-out", reason: session === null ? null : "expired" });
        return;
      }
      sessionRef.current = session;
      setState({ status: "signed-in", session });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Sign out exactly when the token expires; there is no refresh. Timers don't run while the app is
  // in the background, so check again whenever it comes back to the front.
  const session = state.status === "signed-in" ? state.session : null;
  useEffect(() => {
    if (session === null) return undefined;
    const check = () => {
      if (isExpired(session, Date.now())) void signOut("expired");
    };
    const timer = setTimeout(check, Math.min(Math.max(0, msUntilExpiry(session, Date.now())), MAX_TIMER_MS));
    const subscription = AppState.addEventListener("change", (appState) => {
      if (appState === "active") check();
    });
    return () => {
      clearTimeout(timer);
      subscription.remove();
    };
    // signOut only changes identity between renders, not behaviour.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session]);

  return <AuthContext.Provider value={{ state, signIn, signOut, request }}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (context === null) throw new Error("useAuth must be used inside <AuthProvider>");
  return context;
}

/** The signed-in request function, for query hooks. */
export function useRequest(): AuthContextValue["request"] {
  return useAuth().request;
}
