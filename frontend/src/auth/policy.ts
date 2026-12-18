export const LOGOUT_MARKER = "wms:auth:v1:logout-suspended";
let activated = false;
let appActor: string | null = null;
export function setAppActor(actor: string | null) {
  appActor = actor;
}
export function allowedAppActor() {
  return appActor;
}
export function activationEnabled() {
  return activated;
}
let suspendedInMemory = false;
export function authStorageAvailable(): boolean {
  try {
    const key = "wms:auth:v1:storage-probe";
    localStorage.setItem(key, "1");
    localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
export function logoutMarker(): string | null {
  try {
    return localStorage.getItem(LOGOUT_MARKER);
  } catch {
    return "storage-unavailable";
  }
}
export function logoutSuspended(): boolean {
  if (typeof window === "undefined" && typeof localStorage === "undefined")
    return suspendedInMemory;
  return (
    suspendedInMemory || !authStorageAvailable() || logoutMarker() !== null
  );
}
export function blockAppSession() {
  suspendedInMemory = true;
  appActor = null;
}
export function suspendAppSession(): string {
  blockAppSession();
  const id = crypto.randomUUID();
  try {
    localStorage.setItem(LOGOUT_MARKER, id);
    return id;
  } catch {
    throw new Error(
      "Không thể ghi trạng thái đăng xuất. Dữ liệu riêng đã khóa; cần cho phép bộ nhớ hoặc xóa dữ liệu trang an toàn.",
    );
  }
}
export function confirmLogout(expected: string | null) {
  if (logoutMarker() !== expected)
    throw new Error(
      "Một yêu cầu đăng xuất khác đang chờ; hãy thử hoàn tất lại.",
    );
  localStorage.removeItem(LOGOUT_MARKER);
  if (logoutMarker() !== null)
    throw new Error("Không thể xác nhận xóa trạng thái phiên.");
  suspendedInMemory = false;
}
// A peer only acknowledges the initiator's confirmed durable removal. Never
// mutate shared SDK storage or remove a marker from a newer logout request.
export function acknowledgePeerLogout() {
  if (logoutMarker() !== null) return false;
  suspendedInMemory = false;
  appActor = null;
  return true;
}
export function setActivation(enabled: boolean) {
  activated = enabled;
}
export function appTokensAllowed() {
  return activated && appActor !== null && !logoutSuspended();
}
