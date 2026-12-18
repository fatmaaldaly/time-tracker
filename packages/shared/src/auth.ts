import { z } from "zod";
import { uuidSchema } from "./common.ts";
import { roleSchema } from "./domain.ts";

export const emailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email("Enter a valid email address"));

export const registerBodySchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(100),
  email: emailSchema,
  password: z.string().min(8, "Password must be at least 8 characters").max(72),
});
export type RegisterBody = z.infer<typeof registerBodySchema>;

export const loginBodySchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Password is required").max(72),
});
export type LoginBody = z.infer<typeof loginBodySchema>;

export const forgotPasswordBodySchema = z.object({ email: emailSchema });
export type ForgotPasswordBody = z.infer<typeof forgotPasswordBodySchema>;

export const profileSchema = z.object({
  id: uuidSchema,
  email: z.string().nullable(),
  name: z.string(),
  role: roleSchema,
  weeklyTargetHours: z.number(),
  /** Short-lived signed link to the avatar, or null when there is none. */
  avatarUrl: z.string().nullable(),
});
export type Profile = z.infer<typeof profileSchema>;

export const sessionSchema = z.object({
  accessToken: z.string(),
  tokenType: z.literal("bearer"),
  /** Unix seconds. Clients sign the user out at this time. */
  expiresAt: z.number().int(),
});
export type Session = z.infer<typeof sessionSchema>;

export const loginResponseSchema = z.object({
  session: sessionSchema,
  user: profileSchema,
});
export type LoginResponse = z.infer<typeof loginResponseSchema>;

export const registerResponseSchema = z.object({
  user: profileSchema.nullable(),
  /** Null when the project requires email confirmation before the first sign-in. */
  session: sessionSchema.nullable(),
  emailConfirmationRequired: z.boolean(),
});
export type RegisterResponse = z.infer<typeof registerResponseSchema>;
