import { Router, type RequestHandler } from "express";
import {
  createAuthenticate,
  authorize,
  type AuthDependencies,
} from "../middleware/authenticate.js";
import type { AppRole } from "../shared/auth/actor.types.js";
export interface RouteSpec {
  method: "GET" | "POST" | "PATCH";
  path: string;
  auth: "optional" | "required";
  role?: AppRole;
  resourceGuard?: RequestHandler;
  handler: RequestHandler[];
}
export function composeRoutes(
  specs: readonly RouteSpec[],
  auth: AuthDependencies,
) {
  const prepare = Router();
  const router = Router();
  const seen = new Set<string>();
  for (const spec of specs) {
    const key = `${spec.method} ${spec.path}`;
    if (
      seen.has(key) ||
      !spec.handler.length ||
      (spec.auth === "optional" && spec.role)
    )
      throw new Error("Invalid route manifest.");
    seen.add(key);
    const guards = [createAuthenticate(auth, spec.auth)];
    if (spec.auth === "required") guards.push(authorize(spec.role));
    if (spec.resourceGuard) guards.push(spec.resourceGuard);
    const method = spec.method.toLowerCase() as "get" | "post" | "patch";
    prepare[method](spec.path, ...guards);
    router[method](spec.path, ...spec.handler);
  }
  return { prepare, router };
}
