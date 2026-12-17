import type { RequestHandler } from "express";
import { randomUUID } from "node:crypto";
import { ApiError } from "../../middleware/errorHandler.js";
export const MAX_BANNER_BYTES = 5242880;
export type BannerFile = {
  bytes: Buffer;
  mime: "image/jpeg" | "image/png" | "image/webp";
  extension: string;
};
function pngContent(bytes: Buffer) {
  if (
    bytes.length < 45 ||
    !bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  )
    return false;
  let position = 8;
  let data = false;
  let header = false;
  while (position + 12 <= bytes.length) {
    const length = bytes.readUInt32BE(position);
    const end = position + 12 + length;
    if (end > bytes.length) return false;
    const kind = bytes.toString("ascii", position + 4, position + 8);
    if (position === 8) {
      if (
        kind !== "IHDR" ||
        length !== 13 ||
        !bytes.readUInt32BE(position + 8) ||
        !bytes.readUInt32BE(position + 12)
      )
        return false;
      header = true;
    }
    if (kind === "IDAT" && length > 0) data = true;
    if (kind === "IEND")
      return header && data && length === 0 && end === bytes.length;
    position = end;
  }
  return false;
}
function jpegContent(bytes: Buffer) {
  if (
    bytes.length < 20 ||
    bytes[0] !== 255 ||
    bytes[1] !== 216 ||
    bytes.at(-2) !== 255 ||
    bytes.at(-1) !== 217
  )
    return false;
  let position = 2;
  let frame = false;
  while (position + 4 <= bytes.length) {
    if (bytes[position++] !== 255) return false;
    while (bytes[position] === 255) position++;
    const marker = bytes[position++];
    if (
      marker === 0 ||
      marker === 217 ||
      marker === undefined ||
      position + 2 > bytes.length
    )
      return false;
    const length = bytes.readUInt16BE(position);
    if (length < 2 || position + length > bytes.length) return false;
    if (marker >= 192 && marker <= 207 && ![196, 200, 204].includes(marker)) {
      if (
        length < 8 ||
        !bytes.readUInt16BE(position + 3) ||
        !bytes.readUInt16BE(position + 5)
      )
        return false;
      frame = true;
    }
    if (marker === 218) return frame && position + length < bytes.length - 2;
    position += length;
  }
  return false;
}
function webpContent(bytes: Buffer) {
  if (
    bytes.length < 25 ||
    bytes.toString("ascii", 0, 4) !== "RIFF" ||
    bytes.toString("ascii", 8, 12) !== "WEBP" ||
    bytes.readUInt32LE(4) + 8 !== bytes.length
  )
    return false;
  let position = 12;
  let image = false;
  while (position + 8 <= bytes.length) {
    const kind = bytes.toString("ascii", position, position + 4);
    const length = bytes.readUInt32LE(position + 4);
    if (position + 8 + length > bytes.length) return false;
    if (
      kind === "VP8 " &&
      length >= 10 &&
      bytes
        .subarray(position + 11, position + 14)
        .equals(Buffer.from([157, 1, 42]))
    )
      image = true;
    if (kind === "VP8L" && length >= 5 && bytes[position + 8] === 47)
      image = true;
    if (kind === "ANMF" && length >= 16) image = true;
    position += 8 + length + (length % 2);
  }
  return image && position === bytes.length;
}
export function inspectBanner(bytes: Buffer, mime: string): BannerFile {
  const detected = pngContent(bytes)
    ? "image/png"
    : jpegContent(bytes)
      ? "image/jpeg"
      : webpContent(bytes)
        ? "image/webp"
        : undefined;
  if (!detected || detected !== mime)
    throw new ApiError(
      415,
      "UNSUPPORTED_MEDIA_TYPE",
      "Chọn ảnh JPEG, PNG hoặc WebP đúng định dạng.",
    );
  return {
    bytes,
    mime: detected,
    extension:
      detected === "image/jpeg"
        ? "jpg"
        : detected === "image/png"
          ? "png"
          : "webp",
  };
}
// Bound the entire multipart request before parsing, including framing overhead.
export const readBanner: RequestHandler = async (req, res, next) => {
  if (!req.is("multipart/form-data"))
    throw new ApiError(
      415,
      "UNSUPPORTED_MEDIA_TYPE",
      "Yêu cầu multipart/form-data.",
    );
  const buffers: Buffer[] = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > MAX_BANNER_BYTES + 65536) {
      req.resume();
      throw new ApiError(413, "FILE_TOO_LARGE", "Ảnh tối đa 5 MiB.");
    }
    buffers.push(Buffer.from(chunk));
  }
  let form: FormData;
  try {
    const body = Buffer.concat(buffers);
    form = await new Response(new Uint8Array(body), {
      headers: { "Content-Type": req.get("Content-Type")! },
    }).formData();
  } catch {
    throw new ApiError(400, "VALIDATION_ERROR", "Multipart không hợp lệ.");
  }
  const entries = [...form.entries()];
  if (
    entries.length !== 1 ||
    entries[0][0] !== "file" ||
    typeof entries[0][1] === "string"
  )
    throw new ApiError(
      400,
      "VALIDATION_ERROR",
      "Chỉ nhận một tệp ở field file.",
    );
  const file = entries[0][1];
  if (file.size > MAX_BANNER_BYTES)
    throw new ApiError(413, "FILE_TOO_LARGE", "Ảnh tối đa 5 MiB.");
  res.locals.banner = inspectBanner(
    Buffer.from(await file.arrayBuffer()),
    file.type,
  );
  next();
};
export function newBannerPath(workshop: string, file: BannerFile) {
  return `workshops/${workshop}/${randomUUID()}.${file.extension}`;
}
