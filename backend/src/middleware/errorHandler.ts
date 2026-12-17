import type { ErrorRequestHandler } from "express";

type ErrorDetail = { field: string; message: string };

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: ErrorDetail[],
  ) {
    super(message);
  }
}

function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) {
    return error;
  }

  if (error instanceof Error && "type" in error) {
    switch (error.type) {
      case "entity.parse.failed":
        return new ApiError(400, "VALIDATION_ERROR", "Dữ liệu JSON không hợp lệ.");
      case "entity.too.large":
        return new ApiError(413, "PAYLOAD_TOO_LARGE", "Dữ liệu yêu cầu vượt giới hạn.");
      case "charset.unsupported":
      case "encoding.unsupported":
        return new ApiError(415, "UNSUPPORTED_MEDIA_TYPE", "Mã hóa không được hỗ trợ.");
    }
  }

  return new ApiError(500, "INTERNAL_ERROR", "Lỗi máy chủ.");
}

export const errorHandler: ErrorRequestHandler = (error, _request, response, next) => {
  if (response.headersSent) {
    next(error);
    return;
  }

  const { status, code, message, details } = toApiError(error);
  response.status(status).json({ error: { code, message, details } });
};
