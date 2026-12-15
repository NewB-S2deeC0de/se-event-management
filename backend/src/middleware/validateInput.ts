import type { RequestHandler } from "express";
import type { ZodType } from "zod";
import { ApiError } from "./errorHandler.js";

export function validateInput(schema: ZodType): RequestHandler {
  return (request, response, next) => {
    const result = schema.safeParse({
      body: request.body,
      query: request.query,
      params: request.params,
    });

    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        field: issue.path.map(String).join(".") || "request",
        message: issue.message,
      }));

      next(new ApiError(400, "VALIDATION_ERROR", "Dữ liệu không hợp lệ.", details));
      return;
    }

    response.locals.input = result.data;
    next();
  };
}