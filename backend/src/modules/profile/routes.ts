import { profileSchema } from "@time-tracker/shared";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { fromDbError } from "../../lib/db-errors.ts";
import { AppError, badRequest, unprocessable } from "../../lib/errors.ts";
import { AVATARS_BUCKET, detectImageType, IMAGE_CONTENT_TYPES } from "../../lib/storage.ts";
import { getAuth } from "../../plugins/auth.ts";
import { readProfile } from "../auth/service.ts";

export const MAX_AVATAR_BYTES = 2 * 1024 * 1024;

export const profileRoutes: FastifyPluginAsyncZod = async (app) => {
  /**
   * POST /profile/avatar: multipart/form-data with one image file (JPEG, PNG or WebP, up to 2 MB).
   * Stored privately as "<user_id>/avatar.<ext>"; the response carries a short-lived link.
   */
  app.post(
    "/profile/avatar",
    {
      onRequest: app.authenticate,
      config: { rateLimit: { max: 10, timeWindow: "1 minute" } },
      schema: { response: { 200: profileSchema } },
    },
    async (request) => {
      const { user, db } = getAuth(request);

      if (!request.isMultipart()) throw badRequest("Send the picture as multipart/form-data");
      const file = await request.file();
      if (file === undefined) throw badRequest("No picture was sent");

      let bytes: Buffer;
      try {
        bytes = await file.toBuffer();
      } catch (error) {
        if (error instanceof app.multipartErrors.RequestFileTooLargeError) {
          throw unprocessable("The picture can be at most 2 MB");
        }
        throw error;
      }

      const type = detectImageType(bytes);
      if (type === null) throw unprocessable("The picture must be a JPEG, PNG or WebP image");

      const path = `${user.id}/avatar.${type}`;
      const storage = app.supabase.storage.from(AVATARS_BUCKET);
      const { error: uploadError } = await storage.upload(path, bytes, {
        contentType: IMAGE_CONTENT_TYPES[type],
        upsert: true,
      });
      if (uploadError !== null) throw new AppError(502, "Could not save the picture", { cause: uploadError });

      // Remove an older picture saved with another file type.
      const stale = (Object.keys(IMAGE_CONTENT_TYPES) as (keyof typeof IMAGE_CONTENT_TYPES)[])
        .filter((other) => other !== type)
        .map((other) => `${user.id}/avatar.${other}`);
      await storage.remove(stale);

      // As the user: RLS lets people change only their own profile.
      const { error } = await db.from("profiles").update({ avatar_path: path }).eq("id", user.id);
      if (error !== null) throw fromDbError(error, "Could not save the picture");

      return readProfile({ db, service: app.supabase, publicUrl: app.publicUrl }, user.id, user.email);
    },
  );
};
