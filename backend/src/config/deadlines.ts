/** Operational bounds, independent of business HTTP contracts. Invalid config fails startup. */
export function milliseconds(value: unknown, fallback: number): number {
  const n = value === undefined ? fallback : Number(value);
  if (!Number.isSafeInteger(n) || n < 1 || n > 120000)
    throw new Error("Deadline must be an integer from 1 to 120000 milliseconds.");
  return n;
}
export const deadlines = Object.freeze({
  bodyTotal: milliseconds(process.env.WMS_BODY_TOTAL_MS, 15000),
  bodyIdle: milliseconds(process.env.WMS_BODY_IDLE_MS, 5000),
  upload: milliseconds(process.env.WMS_STORAGE_UPLOAD_MS, 15000),
  cleanup: milliseconds(process.env.WMS_STORAGE_CLEANUP_MS, 5000),
  database: milliseconds(process.env.WMS_DB_QUERY_MS, 10000),
});
