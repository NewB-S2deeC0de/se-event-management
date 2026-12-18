import type { RequestHandler } from "express";
import { ApiError } from "./errorHandler.js";
import type {
  AppRole,
  ActorContext,
  TrustedProfile,
  VerifiedIdentity,
} from "../shared/auth/actor.types.js";
import { uuidSchema } from "../shared/validation/ids.js";
export interface AuthDependencies {
  getUser(token: string): Promise<{
    data: { user: { id: string; email?: string } | null };
    error: unknown;
  }>;
  getProfile(userId: string): Promise<TrustedProfile | null>;
}
export function createAuthenticate(
  deps: AuthDependencies,
  mode: "optional" | "required" = "required",
): RequestHandler {
  return async (request, response, next) => {
    const header = request.get("Authorization");
    if (header === undefined && mode === "optional") {
      response.locals.actor = null;
      next();
      return;
    }
    const match = header?.match(/^Bearer ([^\s]+)$/i);
    if (!match)
      throw new ApiError(401, "UNAUTHENTICATED", "Vui lòng đăng nhập.");
    // getUser calls the configured Supabase Auth server; never decode/trust JWT metadata here.
    const { data, error } = await deps.getUser(match[1]);
    if (error && typeof error === "object") {
      const status = "status" in error ? Number(error.status) : undefined;
      const retryable =
        "name" in error && error.name === "AuthRetryableFetchError";
      if (
        status === 0 ||
        status === 429 ||
        (status !== undefined && status >= 500) ||
        retryable
      ) {
        throw new ApiError(
          500,
          "INTERNAL_ERROR",
          "Dịch vụ xác thực chưa sẵn sàng.",
        );
      }
    }
    if (
      error ||
      !data.user ||
      !uuidSchema.safeParse(data.user.id).success ||
      !data.user.email
    ) {
      throw new ApiError(
        401,
        "UNAUTHENTICATED",
        "Phiên đăng nhập không hợp lệ.",
      );
    }
    const identity: VerifiedIdentity = {
      userId: data.user.id,
      email: data.user.email,
    };
    response.locals.identity = identity;
    if (mode === "optional") {
      response.locals.actor = null;
      next();
      return;
    }
    const profile = await deps.getProfile(identity.userId);
    if (!profile || profile.id !== identity.userId)
      throw new ApiError(403, "FORBIDDEN", "Hồ sơ chưa sẵn sàng.");
    const actor: ActorContext = { ...identity, role: profile.role };
    response.locals.actor = actor;
    response.locals.profile = profile;
    next();
  };
}
export function authorize(role?: AppRole): RequestHandler {
  return (_request, response, next) => {
    const actor = response.locals.actor as ActorContext | undefined;
    if (!actor)
      throw new ApiError(401, "UNAUTHENTICATED", "Vui lòng đăng nhập.");
    if (role && actor.role !== role)
      throw new ApiError(403, "FORBIDDEN", "Không có quyền thực hiện.");
    next();
  };
}
