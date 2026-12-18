/** Postgres timestamps ("2026-12-18 07:00:00.123456+00") → ISO 8601 UTC with milliseconds. */
export function iso(timestamp: string): string {
  return new Date(timestamp).toISOString();
}

export function isoOrNull(timestamp: string | null): string | null {
  return timestamp === null ? null : iso(timestamp);
}

/** Whole minutes between two timestamps. */
export function minutesBetween(start: string, end: string): number {
  return Math.round((Date.parse(end) - Date.parse(start)) / 60_000);
}
