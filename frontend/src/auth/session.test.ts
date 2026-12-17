import { describe, expect, it, vi } from "vitest";
import { createSessionController } from "./session";
const profile = (id: string) => ({
  id,
  email: "auth@example.test",
  display_name: "User",
  role: "student" as const,
});
const session = (id: string) => ({ user: { id }, access_token: `token-${id}` });
const deferred = <T>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
};
describe("protected session lifecycle", () => {
  it("ignores out-of-order profiles and aborts old account scope even if fetch ignores abort", async () => {
    const a = deferred<ReturnType<typeof profile>>();
    const b = deferred<ReturnType<typeof profile>>();
    const controller = createSessionController(
      vi.fn().mockReturnValueOnce(a.promise).mockReturnValueOnce(b.promise),
    );
    const first = controller.accept(session("a"));
    const second = controller.accept(session("b"));
    b.resolve(profile("b"));
    await second;
    a.resolve(profile("a"));
    await first;
    expect(controller.snapshot()).toMatchObject({
      status: "ready",
      profile: { id: "b" },
    });
    const ready = controller.snapshot();
    if (ready.status !== "ready") throw Error();
    controller.clear();
    expect(ready.signal.aborted).toBe(true);
    expect(controller.snapshot()).toEqual({ status: "guest" });
  });
  it("logout immediately clears state and prevents an old response or SDK refresh restoring private state", async () => {
    const pending = deferred<ReturnType<typeof profile>>();
    const controller = createSessionController(() => pending.promise);
    const request = controller.accept(session("a"));
    controller.suspend();
    pending.resolve(profile("a"));
    await request;
    await controller.accept(session("a"));
    expect(controller.snapshot()).toEqual({ status: "guest" });
    controller.resume();
    await controller.accept(session("a"));
    expect(controller.snapshot()).toMatchObject({ status: "ready" });
  });
  it("does not remount protected scope on same-account refresh, but validates the refreshed profile", async () => {
    const controller = createSessionController(async () => profile("a"));
    await controller.accept(session("a"));
    const old = controller.snapshot();
    if (old.status !== "ready") throw Error();
    await controller.accept(session("a"));
    const next = controller.snapshot();
    if (next.status !== "ready") throw Error();
    expect(next.signal).toBe(old.signal);
    expect(old.signal.aborted).toBe(false);
  });
  it("missing/mismatched profile fails closed and never trusts client metadata", async () => {
    const controller = createSessionController(async () => profile("other"));
    await controller.accept(session("a"));
    expect(controller.snapshot()).toMatchObject({ status: "error" });
  });
});
