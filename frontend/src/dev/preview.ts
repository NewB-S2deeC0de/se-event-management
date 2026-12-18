type PreviewConfig = { dev: boolean; mock?: string; gate?: string; role?: string };
export function selectPreviewRole(config: PreviewConfig): 'student' | 'organizer' | null {
  return config.dev && config.mock === 'true' && config.gate !== 'true' &&
    (config.gate === undefined || config.gate === 'false') &&
    (config.role === 'student' || config.role === 'organizer') ? config.role : null;
}
export const DEV_PREVIEW_ROLE = selectPreviewRole({
  dev: import.meta.env.DEV,
  mock: import.meta.env.VITE_USE_MOCK,
  gate: import.meta.env.VITE_WMS_ISSUE3_ENABLED,
  role: import.meta.env.VITE_WMS_DEV_PREVIEW_ROLE,
});
