import { isDashboardRole, roleSchema, type Role } from "@time-tracker/shared";
import type { FastifyRequest } from "fastify";
import fp from "fastify-plugin";
import { createRemoteJWKSet, errors as joseErrors, jwtVerify, type JWTVerifyOptions, type JWTVerifyResult } from "jose";
import { z } from "zod";
import { AppError, forbidden, unauthorized } from "../lib/errors.ts";
import { createUserClient, type Db } from "../lib/supabase.ts";

export interface AuthUser {
  id: string;
  email: string | null;
  role: Role;
  /** Token expiry, Unix seconds. */
  expiresAt: number;
}

export interface AuthContext {
  user: AuthUser;
  token: string;
  /** Supabase client acting as this user: RLS applies to every query. */
  db: Db;
}

declare module "fastify" {
  interface FastifyInstance {
    /** onRequest hook: verifies the bearer JWT and sets request.authContext. */
    authenticate: (request: FastifyRequest) => Promise<void>;
    /** onRequest hook, after authenticate: lets only managers and admins through. */
    requireManager: (request: FastifyRequest) => Promise<void>;
  }
  interface FastifyRequest {
    authContext: AuthContext | null;
  }
}

/** Claims we rely on. `user_role` is added by public.custom_access_token_hook. */
const claimsSchema = z.object({
  sub: z.uuid(),
  exp: z.number(),
  role: z.literal("authenticated"),
  email: z.string().optional(),
  user_role: roleSchema.nullish(),
});

/** Returns the verified caller, or throws 401 if the route forgot to authenticate. */
export function getAuth(request: FastifyRequest): AuthContext {
  if (request.authContext === null) throw unauthorized();
  return request.authContext;
}

export const authPlugin = fp(
  async (app) => {
    const { env } = app;
    const supabaseUrl = env.SUPABASE_URL.replace(/\/+$/, "");
    const baseOptions: JWTVerifyOptions = { issuer: `${supabaseUrl}/auth/v1`, audience: "authenticated" };

    // Asymmetric signing keys (ES256/RS256) are verified against the project's public JWKS,
    // fetched once and cached. Projects on the legacy shared secret use HS256.
    let verifyToken: (token: string) => Promise<JWTVerifyResult>;
    if (env.SUPABASE_JWT_SECRET === undefined) {
      const jwks = createRemoteJWKSet(new URL(`${supabaseUrl}/auth/v1/.well-known/jwks.json`));
      verifyToken = (token) => jwtVerify(token, jwks, { ...baseOptions, algorithms: ["ES256", "RS256"] });
    } else {
      const secret = new TextEncoder().encode(env.SUPABASE_JWT_SECRET);
      verifyToken = (token) => jwtVerify(token, secret, { ...baseOptions, algorithms: ["HS256"] });
    }

    app.decorateRequest("authContext", null);

    app.decorate("authenticate", async (request: FastifyRequest) => {
      const match = /^Bearer\s+(\S+)$/i.exec(request.headers.authorization ?? "");
      const token = match?.[1];
      if (token === undefined) throw unauthorized("Missing bearer token");

      let payload: unknown;
      try {
        ({ payload } = await verifyToken(token));
      } catch (error) {
        if (error instanceof joseErrors.JWTExpired) {
          throw unauthorized("Your session has expired. Please sign in again.");
        }
        if (error instanceof joseErrors.JWKSTimeout) {
          throw new AppError(503, "Authentication service is unavailable. Please try again.", { cause: error });
        }
        if (error instanceof joseErrors.JOSEError) throw unauthorized("Invalid token");
        throw error;
      }

      const claims = claimsSchema.safeParse(payload);
      if (!claims.success) throw unauthorized("Invalid token");
      if (claims.data.user_role == null) {
        throw unauthorized("Your session has no role. Sign in again; if this keeps happening, contact an admin.");
      }

      request.authContext = {
        user: {
          id: claims.data.sub,
          email: claims.data.email ?? null,
          role: claims.data.user_role,
          expiresAt: claims.data.exp,
        },
        token,
        db: createUserClient(env, token),
      };
    });

    app.decorate("requireManager", async (request: FastifyRequest) => {
      if (!isDashboardRole(getAuth(request).user.role)) throw forbidden("Managers and admins only");
    });
  },
  { name: "auth", dependencies: ["context"] },
);
