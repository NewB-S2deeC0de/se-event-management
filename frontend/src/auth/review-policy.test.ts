import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { activationStatus } from "./activation";
import {
  LOGOUT_MARKER,
  acknowledgePeerLogout,
  appTokensAllowed,
  blockAppSession,
  confirmLogout,
  logoutMarker,
  logoutSuspended,
  setActivation,
  setAppActor,
  suspendAppSession,
} from "./policy";
import { apiFetch } from "../lib/api";
class MemoryStorage {
  data = new Map<string, string>();
  getItem(k: string) {
    return this.data.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.data.set(k, v);
  }
  removeItem(k: string) {
    this.data.delete(k);
  }
}
beforeEach(() => {
  vi.stubGlobal("localStorage", new MemoryStorage());
  vi.stubGlobal("window", { location: { origin: "http://localhost:5174" } });
  confirmLogout(logoutMarker());
  setActivation(false);
  setAppActor(null);
});
afterEach(() => {
  vi.unstubAllGlobals();
});
it("F01 disabled FE flag never sends activation or provider requests; malformed/unavailable handshake fails closed", async () => {
  const request = vi.fn();
  expect(await activationStatus(false, request)).toBe(false);
  expect(request).not.toHaveBeenCalled();
  for (const value of [
    { enabled: false },
    { enabled: "true" },
    { enabled: true, secret: "no" },
    null,
  ]) {
    request.mockResolvedValue(new Response(JSON.stringify(value)));
    expect(await activationStatus(true, request)).toBe(false);
  }
  request.mockRejectedValue(new TypeError("network"));
  expect(await activationStatus(true, request)).toBe(false);
  request.mockResolvedValue(new Response("{broken"));
  expect(await activationStatus(true, request)).toBe(false);
  request.mockResolvedValue(new Response(JSON.stringify({ enabled: true })));
  expect(await activationStatus(true, request)).toBe(true);
  expect(request.mock.calls.at(-1)?.[1].cache).toBe("no-store");
});
it("F03 durable suspension blocks API tokens, explicit stale Authorization and reload/refresh", async () => {
  setActivation(true);
  setAppActor("actor");
  expect(appTokensAllowed()).toBe(true);
  const marker = suspendAppSession();
  expect(logoutSuspended()).toBe(true);
  const request = vi
    .fn()
    .mockResolvedValue(new Response(JSON.stringify({ data: [] })));
  vi.stubGlobal("fetch", request);
  await expect(
    apiFetch("/workshops", {
      method: "POST",
      headers: { Authorization: "Bearer stale-fixture" },
      body: {},
    }),
  ).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
  expect(request).not.toHaveBeenCalled();
  await apiFetch("/workshops", {
    headers: { Authorization: "Bearer stale-fixture" },
  });
  expect(
    new Headers(request.mock.calls[0][1].headers).has("Authorization"),
  ).toBe(false);
  blockAppSession();
  expect(appTokensAllowed()).toBe(false);
  confirmLogout(marker);
  expect(appTokensAllowed()).toBe(false);
  expect(localStorage.getItem(LOGOUT_MARKER)).toBe(null);
});
it("F03 a stale logout completion cannot erase a newer cross-tab suspension", () => {
  const first = suspendAppSession();
  const second = suspendAppSession();
  expect(() => confirmLogout(first)).toThrow();
  expect(logoutMarker()).toBe(second);
  expect(appTokensAllowed()).toBe(false);
  confirmLogout(second);
});
it("F03 unavailable durable storage fails closed", () => {
  vi.stubGlobal("localStorage", {
    getItem() {
      throw Error("blocked");
    },
    setItem() {
      throw Error("blocked");
    },
  });
  expect(logoutSuspended()).toBe(true);
  expect(() => suspendAppSession()).toThrow();
  expect(appTokensAllowed()).toBe(false);
});

it("R25-03 peer acknowledgement never mutates shared storage or erases a newer suspension", () => {
  const marker = suspendAppSession();
  const remove = vi.spyOn(localStorage, "removeItem");
  expect(acknowledgePeerLogout()).toBe(false);
  expect(logoutMarker()).toBe(marker);
  // The initiator has confirmed SDK signOut and removed its durable marker.
  localStorage.removeItem(LOGOUT_MARKER);
  remove.mockClear();
  expect(acknowledgePeerLogout()).toBe(true);
  expect(remove).not.toHaveBeenCalled();
  expect(appTokensAllowed()).toBe(false);
  const newer = suspendAppSession();
  expect(acknowledgePeerLogout()).toBe(false);
  expect(logoutMarker()).toBe(newer);
});
