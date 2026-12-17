import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { supabase } from "../lib/supabase";
import { apiFetch } from "../lib/api";
import type { ApiSuccess, UserProfile } from "../types/api";
import { createSessionController, type AuthState } from "./session";
type AuthValue = {
  state: AuthState;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (
    email: string,
    password: string,
    displayName: string,
  ) => Promise<boolean>;
  logout: () => Promise<void>;
};
const AuthContext = createContext<AuthValue | null>(null);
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
    controller.resume();
    if (!supabase) {
      controller.clear();
      return () => controller.dispose();
    }
    // Keep callbacks synchronous: defer API work to the controller, never await SDK calls inside its lock.
    let alive = true;
    let receivedEvent = false;
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      if (alive) {
        receivedEvent = true;
        void controller.accept(session);
      }
    });
    void supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (alive && !receivedEvent) {
          if (error) controller.clear();
          else void controller.accept(data.session);
        }
      })
      .catch(() => {
        if (alive && !receivedEvent) controller.clear();
      });
    return () => {
      alive = false;
      data.subscription.unsubscribe();
      controller.dispose();
    };
  }, [controller]);
  const value: AuthValue = {
    state,
    async signIn(email, password) {
      if (!supabase) throw new Error("Chưa cấu hình Supabase Auth.");
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (error) throw error;
      controller.resume();
      await controller.accept(data.session);
    },
    async signUp(email, password, displayName) {
      if (!supabase) throw new Error("Chưa cấu hình Supabase Auth.");
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { display_name: displayName } },
      });
      if (error) throw error;
      controller.resume();
      await controller.accept(data.session);
      return data.session === null;
    },
    async logout() {
      controller.suspend();
      if (!supabase) return;
      const { error } = await supabase.auth.signOut({ scope: "local" });
      if (error)
        throw new Error(
          "Dữ liệu riêng đã được ẩn. Chưa xác nhận đăng xuất với máy chủ; vui lòng thử lại.",
        );
    },
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("AuthProvider is required.");
  return value;
}
