import { ApiError } from "../../middleware/errorHandler.js";
const unavailable = () =>
  new ApiError(
    500,
    "INTERNAL_ERROR",
    "Máy chủ xử lý ảnh đang bận. Vui lòng thử lại sau.",
  );
/** Holds admission until the entire async job settles, not merely a timer/response close. */
export class BoundedScheduler {
  private active = 0;
  private queue: Array<() => void> = [];
  constructor(
    private readonly maxActive = 2,
    private readonly maxQueued = 2,
    private readonly waitMs = 2000,
  ) {}
  snapshot() {
    return { active: this.active, queued: this.queue.length };
  }
  private permit() {
    this.active++;
    let released = false;
    return () => {
      if (released) return;
      released = true;
      this.active--;
      this.queue.shift()?.();
    };
  }
  async acquire(signal?: AbortSignal): Promise<() => void> {
    if (signal?.aborted) throw unavailable();
    if (this.active < this.maxActive) return this.permit();
    if (this.queue.length >= this.maxQueued) throw unavailable();
    return new Promise((resolve, reject) => {
      const clean = () => {
        clearTimeout(timer);
        signal?.removeEventListener("abort", cancel);
      };
      const grant = () => {
        clean();
        resolve(this.permit());
      };
      const cancel = () => {
        const index = this.queue.indexOf(grant);
        if (index < 0) return;
        this.queue.splice(index, 1);
        clean();
        reject(unavailable());
      };
      const timer = setTimeout(cancel, this.waitMs);
      this.queue.push(grant);
      signal?.addEventListener("abort", cancel, { once: true });
      if (signal?.aborted) cancel();
    });
  }
  async run<T>(work: () => Promise<T>, signal?: AbortSignal): Promise<T> {
    const release = await this.acquire(signal);
    try {
      return await work();
    } finally {
      release();
    }
  }
}
export const bannerRequestBudget = new BoundedScheduler(2, 2, 2000);
