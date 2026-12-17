import { fork } from "node:child_process";
import { ApiError } from "../../middleware/errorHandler.js";
export { MAX_IMAGE_PIXELS, mapDecoderError } from "./imageDecoder.js";
/** A hard process deadline also covers header parsing. Resolve only AFTER native process exit. */
export function validateImageWithWorker(
  bytes: Buffer,
  mime: string,
  options: { workerUrl?: URL; timeoutMs?: number } = {},
): Promise<"image/jpeg" | "image/png" | "image/webp"> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(mime))
    return Promise.reject(
      new ApiError(
        415,
        "UNSUPPORTED_MEDIA_TYPE",
        "Định dạng ảnh không được hỗ trợ.",
      ),
    );
  return new Promise((resolve, reject) => {
    const child = fork(
      options.workerUrl ?? new URL("./imageWorker.js", import.meta.url),
      [],
      {
        serialization: "advanced",
        stdio: ["ignore", "ignore", "ignore", "ipc"],
        execArgv: ["--max-old-space-size=128"],
        env: {
          PATH: process.env.PATH ?? "",
          NODE_ENV: process.env.NODE_ENV ?? "production",
          LANG: "C.UTF-8",
        },
      },
    );
    let result: { ok?: boolean; mime?: string; status?: number } | undefined;
    let timedOut = false;
    let infrastructure = false;
    let decoding = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
    }, options.timeoutMs ?? 5000);
    child.on("message", (message) => {
      if (message && typeof message === "object") {
        if ("phase" in message && message.phase === "decoding") decoding = true;
        else result = message;
      }
    });
    child.once("error", () => {
      infrastructure = true;
    });
    child.once("close", (code) => {
      clearTimeout(timer);
      if (timedOut)
        return reject(
          decoding
            ? new ApiError(
                415,
                "UNSUPPORTED_MEDIA_TYPE",
                "Ảnh vượt thời gian kiểm tra cho phép.",
              )
            : new ApiError(
                500,
                "INTERNAL_ERROR",
                "Không khởi động được bộ kiểm tra ảnh.",
              ),
        );
      if (!infrastructure && code === 0 && result?.ok && result.mime === mime)
        return resolve(mime as "image/jpeg" | "image/png" | "image/webp");
      if (!infrastructure && code === 0 && result?.status === 415)
        return reject(
          new ApiError(
            415,
            "UNSUPPORTED_MEDIA_TYPE",
            "Ảnh không hợp lệ hoặc vượt giới hạn xử lý.",
          ),
        );
      reject(
        new ApiError(
          500,
          "INTERNAL_ERROR",
          "Không thể kiểm tra ảnh ở máy chủ.",
        ),
      );
    });
    child.send({ bytes, mime }, (error) => {
      if (error) {
        infrastructure = true;
        child.kill("SIGKILL");
      }
    });
  });
}
export function validateImage(bytes: Buffer, mime: string) {
  return validateImageWithWorker(bytes, mime);
}
