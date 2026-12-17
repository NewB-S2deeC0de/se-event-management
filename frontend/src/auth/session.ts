import type { UserProfile } from "../types/api";
export type SessionIdentity = { access_token: string; user: { id: string } };
export type AuthState =
  | { status: "loading"; userId: string | null }
  | { status: "guest" }
  | { status: "disabled"; message: string }
  | { status: "signing-out" }
  | { status: "logout-failed"; message: string }
  | { status: "error"; message: string }
  | {
      status: "ready";
      profile: UserProfile;
      accessToken: string;
      signal: AbortSignal;
    };
export function createSessionController(
  loadProfile: (token: string, signal: AbortSignal) => Promise<UserProfile>,
) {
  let state: AuthState = { status: "loading", userId: null };
  let generation = 0;
  let userId: string | null = null;
  let profileRequest = new AbortController();
  let protectedScope = new AbortController();
  let suspended = false;
  const listeners = new Set<() => void>();
  const publish = (value: AuthState) => {
    state = value;
    listeners.forEach((fn) => fn());
  };
  function clear() {
    generation++;
    userId = null;
    profileRequest.abort();
    protectedScope.abort();
    protectedScope = new AbortController();
    publish({ status: "guest" });
  }
  return {
    snapshot: () => state,
    subscribe(fn: () => void) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    suspend() {
      suspended = true;
      clear();
    },
    beginLogout() {
      suspended = true;
      clear();
      publish({ status: "signing-out" });
    },
    logoutFailed(message: string) {
      suspended = true;
      clear();
      publish({ status: "logout-failed", message });
    },
    disable(message: string) {
      suspended = true;
      clear();
      publish({ status: "disabled", message });
    },
    resume() {
      suspended = false;
    },
    clear,
    async accept(session: SessionIdentity | null) {
      if (suspended) return;
      if (!session) {
        clear();
        return;
      }
      const current = ++generation;
      profileRequest.abort();
      profileRequest = new AbortController();
      if (userId !== session.user.id) {
        protectedScope.abort();
        protectedScope = new AbortController();
        userId = session.user.id;
        publish({ status: "loading", userId });
      }
      try {
        const profile = await loadProfile(
          session.access_token,
          profileRequest.signal,
        );
        if (current !== generation) return;
        if (profile.id !== session.user.id)
          throw new Error("Hồ sơ không khớp phiên đăng nhập.");
        publish({
          status: "ready",
          profile,
          accessToken: session.access_token,
          signal: protectedScope.signal,
        });
      } catch (error) {
        if (current !== generation) return;
        protectedScope.abort();
        protectedScope = new AbortController();
        publish({
          status: "error",
          message:
            error instanceof Error ? error.message : "Không thể tải hồ sơ.",
        });
      }
    },
    dispose() {
      suspended = true;
      clear();
      listeners.clear();
    },
  };
}
