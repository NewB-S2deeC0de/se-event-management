import express, { Router, type RequestHandler } from "express";
import cors from "cors";
import { ApiError, errorHandler } from "./middleware/errorHandler.js";
import { z } from "zod";
import { readJsonBody } from "./middleware/readJsonBody.js";
import { validateInput } from "./middleware/validateInput.js";

const healthInput = z.object({
  body: z.undefined(),
  query: z.strictObject({}),
});

export function createApp(
  apiRouter: Router = Router(),
  prepareApiRequest?: RequestHandler,
) {
  const app = express();
  const frontendOrigin =
    process.env.CORS_ORIGIN?.trim() || "http://localhost:5173";

  app.use(
    cors({
      origin: [frontendOrigin],
      allowedHeaders: ["Content-Type", "Authorization", "Idempotency-Key"],
    }),
  );

  // Deployment handshake only; not a readiness claim or business API.
  app.locals.issue3Enabled = false;
  app.get("/config/issue3", (_request, response) => {
    response
      .set("Cache-Control", "no-store")
      .json({ enabled: app.locals.issue3Enabled === true });
  });

  if (prepareApiRequest) {
    app.use("/api/v1", prepareApiRequest);
  }

  // Banner uploads use route-level multipart validation and a separate limit.
  const bannerPath = /^\/workshops\/[^/]+\/banner\/?$/i;
  app.use("/api/v1", (request, response, next) => {
    if (request.method === "POST" && bannerPath.test(request.path)) {
      next();
      return;
    }
    return readJsonBody(request, response, next);
  });
  app.use("/api/v1", apiRouter);

  app.get(
    "/health",
    readJsonBody,
    validateInput(healthInput),
    (_request, response) => {
      response.status(200).json({ data: { status: "ok" } });
    },
  );

  app.use((_request, _response, next) => {
    next(new ApiError(404, "NOT_FOUND", "Không tìm thấy tài nguyên."));
  });

  app.use(errorHandler);

  return app;
}
