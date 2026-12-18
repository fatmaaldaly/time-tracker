/**
 * Public build-time configuration. EXPO_PUBLIC_* values are inlined into the bundle,
 * so nothing secret may ever go here.
 */
function required(name: string, value: string | undefined): string {
  if (value === undefined || value.trim() === "") {
    throw new Error(`${name} is not set. Copy mobile/.env.example to mobile/.env and fill it in.`);
  }
  return value.trim().replace(/\/+$/, "");
}

export const env = {
  // Must be read with the literal name so Expo can inline it.
  apiUrl: required("EXPO_PUBLIC_API_URL", process.env.EXPO_PUBLIC_API_URL),
} as const;
