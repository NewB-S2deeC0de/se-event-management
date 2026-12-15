import express, { Router } from "express";
import cors from "cors";
import { ApiError, errorHandler } from "./middleware/errorHandler.js";
import { z } from "zod";
import { validateInput } from "./middleware/validateInput.js";

const healthInput = z.object({
    body: z.undefined(),
    query: z.strictObject({}),
});

export function createApp(apiRouter: Router = Router()) {
    const app = express();
    const frontendOrigin = process.env.CORS_ORIGIN?.trim() || "http://localhost:5173";
    app.use("/api/v1", apiRouter);

    app.use(cors({
        origin: [frontendOrigin],
        allowedHeaders: ["Content-Type", "Authorization", "Idempotency-Key"],
    }));

    app.use(express.json({ limit: "256kb" }));

    app.get("/health", validateInput(healthInput), (_request, response) => {
        response.status(200).json({ data: { status: "ok" } });
    });

    app.use((_request, _response, next) => {
        next(new ApiError(404, "NOT_FOUND", "Không tìm thấy tài nguyên."));
    });

    app.use(errorHandler);

  return app;
}