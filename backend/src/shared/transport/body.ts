import type { Request, Response } from "express";
import { ApiError } from "../../middleware/errorHandler.js";
import { deadlines, milliseconds } from "../../config/deadlines.js";

/** Stop consuming incomplete input; never drain an unbounded attacker-controlled body. */
export function closeIncomplete(req: Request, res: Response) {
  if (req.complete || req.destroyed) return;
  req.pause();
  if (!res.headersSent) res.setHeader("Connection", "close");
  if (res.destroyed || res.writableFinished) req.destroy();
  else res.once("finish", () => req.destroy());
}
export function readBoundedBody(
  req: Request,
  res: Response,
  limit: number,
  bounds = { total: deadlines.bodyTotal, idle: deadlines.bodyIdle },
): Promise<Buffer> {
  const totalMs = milliseconds(bounds.total, 15000);
  const idleMs = milliseconds(bounds.idle, 5000);
  return new Promise((resolve, reject) => {
    let buffers: Buffer[] = [], size = 0, settled = false;
    let oversized = false, discarded = 0;
    const tooLarge = () => new ApiError(413, "FILE_TOO_LARGE", "Ảnh tối đa 5 MiB.");
    let idle: NodeJS.Timeout;
    const clear = () => {
      clearTimeout(total); clearTimeout(idle);
      req.off("data", data); req.off("end", end);
      req.off("error", error); req.off("aborted", aborted); req.off("close", closed);
    };
    const fail = (reason: ApiError, destroy: boolean) => {
      if (settled) return;
      settled = true; clear(); buffers = []; req.pause();
      if (destroy && !req.closed) {
        // Retain admission until actual local stream closure. No HTTP response
        // is promised after destroying the socket for a stalled/incomplete body.
        req.once("close", () => reject(reason)); req.destroy();
      } else { closeIncomplete(req, res); reject(reason); }
    };
    const timeout = () => fail(new ApiError(500, "INTERNAL_ERROR", "Hết thời gian đọc yêu cầu."), true);
    const arm = () => { clearTimeout(idle); idle = setTimeout(timeout, idleMs); };
    const data = (chunk: Buffer) => {
      if (oversized) {
        discarded += chunk.length;
        if (discarded > limit) { fail(tooLarge(), true); return; }
        arm(); return;
      }
      size += chunk.length;
      if (size > limit) {
        // Do not RST a finite oversized upload while the peer is still sending:
        // Windows may lose the error response. Discard without buffering, with
        // at most one body-budget of extra bytes and the ORIGINAL total/idle
        // deadlines; admission stays held until complete or actual closure.
        oversized = true; discarded = size - limit; buffers = [];
        if (discarded > limit) { fail(tooLarge(), true); return; }
        arm(); return;
      }
      buffers.push(Buffer.from(chunk)); arm();
    };
    const end = () => {
      if (settled) return;
      if (oversized) { fail(tooLarge(), false); return; }
      settled = true; clear(); resolve(Buffer.concat(buffers)); buffers = [];
    };
    const aborted = () => fail(new ApiError(400, "VALIDATION_ERROR", "Yêu cầu chưa hoàn tất."), true);
    const error = () => aborted();
    const closed = () => { if (!req.complete) aborted(); };
    const total = setTimeout(timeout, totalMs); arm();
    req.on("data", data); req.once("end", end); req.once("error", error);
    req.once("aborted", aborted); req.once("close", closed);
    if (req.destroyed) aborted();
  });
}
