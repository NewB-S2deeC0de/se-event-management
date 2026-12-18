import { AsyncLocalStorage } from "node:async_hooks";
import { deadlines, milliseconds } from "../../config/deadlines.js";
const scope = new AsyncLocalStorage<AbortSignal | undefined>();
const active = new Set<AbortController>();
export const withTransportSignal = <T>(signal: AbortSignal | undefined, work: () => T): T => scope.run(signal, work);
export function abortActiveTransports() {
  for (const controller of active) controller.abort();
}
/** SDK upload/remove have no signal option in the locked version. Bound custom
 * fetch instead, including response-body consumption, not only response headers. */
export function deadlineFetch(
  bounds = { upload: deadlines.upload, cleanup: deadlines.cleanup, auth: 15000 },
  transport: typeof fetch = fetch,
): typeof fetch {
  for (const n of Object.values(bounds)) milliseconds(n, 15000);
  return async (input, init) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    const storage = url.pathname.startsWith("/storage/v1/");
    const method = init?.method ?? (input instanceof Request ? input.method : "GET");
    const duration = storage ? method === "DELETE" ? bounds.cleanup : bounds.upload : bounds.auth;
    const controller = new AbortController(); active.add(controller);
    const signals = [controller.signal, init?.signal, input instanceof Request ? input.signal : undefined, scope.getStore()].filter((s): s is AbortSignal => !!s);
    const signal = AbortSignal.any(signals);
    const timer = setTimeout(() => controller.abort(), duration);
    let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
    try {
      const response = await transport(input, { ...init, signal });
      const chunks: Uint8Array[] = []; let size = 0;
      reader = response.body?.getReader();
      if (reader) for (;;) {
        const part = await reader.read(); if (part.done) break;
        size += part.value.length;
        if (size > 1024 * 1024) { controller.abort(); throw new Error("Provider response exceeds safety bound."); }
        chunks.push(part.value);
      }
      if (signal.aborted) throw new Error("Provider transport aborted.");
      return new Response(response.status === 204 || response.status === 205 || response.status === 304 ? null : Buffer.concat(chunks), {
        status: response.status, statusText: response.statusText, headers: response.headers,
      });
    } finally {
      // Await reader cancellation on incomplete/aborted transport. No retry;
      // cancellation cannot prove the remote operation did not commit.
      try { await reader?.cancel(); } catch { /* transport already rejected */ }
      reader?.releaseLock(); clearTimeout(timer); active.delete(controller);
    }
  };
}
