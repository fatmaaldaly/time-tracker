import { sessionSchema, type Session } from "@time-tracker/shared";

/** Treat the token as expired a little early, so a request never leaves with a token about to lapse. */
export const EXPIRY_MARGIN_MS = 10_000;

/** Milliseconds until the session must end (0 or less: it already has). */
export function msUntilExpiry(session: Session, nowMs: number): number {
  return session.expiresAt * 1000 - EXPIRY_MARGIN_MS - nowMs;
}

export function isExpired(session: Session, nowMs: number): boolean {
  return msUntilExpiry(session, nowMs) <= 0;
}

/** Reads a stored session; anything unreadable counts as no session. */
export function parseStoredSession(raw: string | null): Session | null {
  if (raw === null) return null;
  try {
    const parsed = sessionSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
