import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { supabase } from "../lib/supabase";
import { apiFetch } from "../lib/api";
import type { ApiSuccess, UserProfile } from "../types/api";
import { createSessionController, type AuthState } from "./session";
import { activationStatus } from "./activation";
import {
  LOGOUT_MARKER,
  authStorageAvailable,
  logoutSuspended,
  logoutMarker,
  suspendAppSession,
  confirmLogout,
  acknowledgePeerLogout,
  blockAppSession,
  setActivation,
  activationEnabled,
  allowedAppActor,
  setAppActor,
} from "./policy";
type AuthValue = {
  state: AuthState;
  signIn: (email: string, password: string) => Promise<boolean>;
  signUp: (
    email: string,
    password: string,
    displayName: string,
  ) => Promise<boolean>;
  logout: () => Promise<void>;
  canLogout: boolean;
};
const AuthContext = createContext<AuthValue | null>(null);
const disabledMessage =
  "Auth và tạo workshop đang tắt hoặc chưa được backend cho phép. Khám phá workshop công khai vẫn khả dụng.";
export function AuthProvider({ children }: { children: ReactNode }) {
  const controller = useMemo(
    () =>
      createSessionController(async (token, signal) => {
        const result = await apiFetch<ApiSuccess<UserProfile>>("/auth/me", {
          headers: { Authorization: `Bearer ${token}` },
          signal,
        });
        const p = result.data;
        if (
          !p ||
          !["student", "organizer"].includes(p.role) ||
          typeof p.id !== "string" ||
          typeof p.email !== "string" ||
          typeof p.display_name !== "string"
        )
          throw new Error("Hồ sơ trả về không hợp lệ.");
        return p;
      }),
    [],
  );
  const state = useSyncExternalStore(controller.subscribe, controller.snapshot);
  useEffect(() => {
    setAppActor(state.status === "ready" ? state.profile.id : null);
  }, [state]);
  async function afterLogout() {
    const epoch = operation.current;
    const active = await activationStatus();
    if (epoch !== operation.current) return;
    setActivation(active);
    if (logoutSuspended())
      controller.logoutFailed(
        "Một phiên đăng xuất khác đang chờ. Hãy thử lại.",
      );
    else if (active) controller.clear();
    else controller.disable(disabledMessage);
  }
  const peerLoggedOut = useRef(false);
  const operation = useRef(0);
  const logoutTask = useRef<Promise<void> | null>(null);
  async function enabled() {
    if (!authStorageAvailable() || logoutSuspended())
      throw new Error(
        "Phiên đang bị khóa. Hãy hoàn tất đăng xuất trước khi đăng nhập lại.",
      );
    const active = await activationStatus();
    setActivation(active);
    if (logoutSuspended())
      throw new Error("Phiên đang khóa; hãy hoàn tất đăng xuất.");
    if (!active) {
      supabase?.auth.stopAutoRefresh();
      controller.disable(disabledMessage);
      throw new Error(disabledMessage);
    }
    if (!supabase) throw new Error("Chưa cấu hình Supabase Auth.");
    return supabase;
  }
  useEffect(() => {
    let alive = true;
    let subscription: { unsubscribe: () => void } | undefined;
    let receivedEvent = false;
    const epoch = ++operation.current;
    controller.resume();
    setActivation(false);
    if (supabase) {
      const { data } = supabase.auth.onAuthStateChange((_event, session) => {
        if (
          alive &&
          !peerLoggedOut.current &&
          activationEnabled() &&
          !logoutSuspended()
        ) {
          if (session?.user.id !== allowedAppActor()) setAppActor(null);
          receivedEvent = true;
          void controller.accept(session);
        }
      });
      subscription = data.subscription;
    }

    const storage = (event: StorageEvent) => {
      if (event.key !== LOGOUT_MARKER && event.key !== null) return;
      if (logoutMarker() !== null) {
        operation.current++;
        blockAppSession();
        supabase?.auth.stopAutoRefresh();
        controller.logoutFailed(
          "Phiên đã khóa từ tab khác. Hãy hoàn tất đăng xuất.",
        );
      } else {
        if (!logoutSuspended()) return; // delayed removal after a newer local login
        operation.current++;
        blockAppSession();
        controller.beginLogout();
        supabase?.auth.stopAutoRefresh();
        // Marker removal is confirmation by the initiating tab. Never issue a
        // delayed destructive SDK signOut here: shared storage may already hold
        // a newer login. Keep this tab guest until an explicit local login.
        peerLoggedOut.current = true;
        if (acknowledgePeerLogout()) void afterLogout();
        else controller.logoutFailed("Một yêu cầu đăng xuất mới đang chờ. Hãy thử lại.");
      }
    };
    window.addEventListener("storage", storage);
    void (async () => {
      if (logoutSuspended()) {
        controller.logoutFailed(
          "Phiên đang khóa sau yêu cầu đăng xuất trước. Hãy thử đăng xuất lại để dọn phiên.",
        );
        return;
      }
      const active = await activationStatus();
      if (!alive || epoch !== operation.current) return;
      setActivation(active);
      if (!active || !supabase) {
        controller.disable(disabledMessage);
        return;
      }
      controller.resume();
      const { data: current, error } = await supabase.auth.getSession();
      if (
        alive &&
        epoch === operation.current &&
        !receivedEvent &&
        !logoutSuspended()
      ) {
        if (error) controller.clear();
        else await controller.accept(current.session);
      }
      if (alive && !logoutSuspended()) supabase.auth.startAutoRefresh();
    })().catch(() => {
      if (alive && epoch === operation.current)
        controller.disable(disabledMessage);
    });
    return () => {
      alive = false;
      operation.current++;
      subscription?.unsubscribe();
      window.removeEventListener("storage", storage);
      supabase?.auth.stopAutoRefresh();
      controller.dispose();
    };
  }, [controller]);
  const value: AuthValue = {
    state,
    canLogout: !!supabase,
    async signIn(email, password) {
      const client = await enabled();
      const epoch = ++operation.current;
      const { data, error } = await client.auth.signInWithPassword({
        email,
        password,
      });
      if (error) throw error;
      if (epoch !== operation.current || logoutSuspended())
        throw new Error("Phiên đã thay đổi. Hãy hoàn tất đăng xuất.");
      peerLoggedOut.current = false;
      controller.resume();
      await controller.accept(data.session);
      client.auth.startAutoRefresh();
      return controller.snapshot().status === "ready";
    },
    async signUp(email, password, displayName) {
      const client = await enabled();
      const epoch = ++operation.current;
      const { data, error } = await client.auth.signUp({
        email,
        password,
        options: { data: { display_name: displayName } },
      });
      if (error) throw error;
      if (epoch !== operation.current || logoutSuspended())
        throw new Error("Phiên đã thay đổi. Hãy hoàn tất đăng xuất.");
      peerLoggedOut.current = false;
      controller.resume();
      await controller.accept(data.session);
      if (data.session) client.auth.startAutoRefresh();
      return data.session === null;
    },
    async logout() {
      if (logoutTask.current) return logoutTask.current;
      operation.current++;
      controller.beginLogout();
      supabase?.auth.stopAutoRefresh();
      const work = (async () => {
        try {
          const marker = suspendAppSession();
          if (supabase) {
            const { error } = await supabase.auth.signOut({ scope: "local" });
            if (error) throw error;
          }
          confirmLogout(marker);
          await afterLogout();
        } catch {
          controller.logoutFailed(
            "Dữ liệu riêng đã khóa; chưa xác nhận đăng xuất với máy chủ. Hãy thử đăng xuất lại.",
          );
          throw new Error("Chưa hoàn tất đăng xuất. Vui lòng thử lại.");
        }
      })();
      logoutTask.current = work;
      try {
        await work;
      } finally {
        logoutTask.current = null;
      }
    },
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("AuthProvider is required.");
  return value;
}
