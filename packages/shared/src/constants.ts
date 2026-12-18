/**
 * Business constants shared by the API, the dashboard and the mobile app.
 * Change them here and every part of the system follows.
 */

/** Days, weeks and months in reports are counted in this time zone. */
export const APP_TIME_ZONE = "Africa/Cairo";

/** A clock-in counts as late only when it is more than this many minutes after the planned start. */
export const LATE_GRACE_MINUTES = 5;

/**
 * First day of a reporting week: 0 = Sunday … 6 = Saturday.
 * Sunday matches the Egyptian work week (Sunday to Thursday).
 */
export const WEEK_STARTS_ON = 0 satisfies 0 | 1 | 2 | 3 | 4 | 5 | 6;
