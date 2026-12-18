import type { Env } from "../config/env.ts";
import { AppError } from "./errors.ts";
import type { Db } from "./supabase.ts";

export const AVATARS_BUCKET = "avatars";
export const EXPORTS_BUCKET = "exports";
export const SIGNED_URL_TTL_SECONDS = 60 * 60;

/** Turns a URL on SUPABASE_URL into one phones and browsers can open. */
export type PublicUrl = (url: string) => string;

/**
 * Signed URLs are built from SUPABASE_URL, which is the API's own route to Supabase
 * (127.0.0.1 locally). When SUPABASE_PUBLIC_URL is set, links sent to clients use it instead.
 */
export function createPublicUrl(env: Pick<Env, "SUPABASE_URL" | "SUPABASE_PUBLIC_URL">): PublicUrl {
  if (env.SUPABASE_PUBLIC_URL === undefined) return (url) => url;
  const internal = env.SUPABASE_URL.replace(/\/+$/, "");
  const external = env.SUPABASE_PUBLIC_URL.replace(/\/+$/, "");
  return (url) => (url.startsWith(`${internal}/`) ? external + url.slice(internal.length) : url);
}

/** A short-lived link to an avatar in the private bucket, or null. */
export async function signAvatarUrl(service: Db, publicUrl: PublicUrl, path: string | null): Promise<string | null> {
  if (path === null) return null;
  const { data, error } = await service.storage.from(AVATARS_BUCKET).createSignedUrl(path, SIGNED_URL_TTL_SECONDS);
  if (error !== null) throw new AppError(502, "Could not load the profile picture", { cause: error });
  return publicUrl(data.signedUrl);
}

export type ImageType = "jpg" | "png" | "webp";

export const IMAGE_CONTENT_TYPES: Readonly<Record<ImageType, string>> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

/** Detects the image type from the file's first bytes; the client's Content-Type isn't trusted. */
export function detectImageType(bytes: Buffer): ImageType | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpg";
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return "png";
  }
  if (bytes.length >= 12 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") {
    return "webp";
  }
  return null;
}
