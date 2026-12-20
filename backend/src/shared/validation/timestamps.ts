import { z } from "zod";

/** DEC-04 public input: exact UTC, Gregorian0001–9999, microseconds at most. */
export function validUtcTimestamp(value: unknown): value is string {
  if (typeof value !== "string" || !value.endsWith("Z") || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(?:\.[0-9]{1,6})?Z$/.test(value)) return false;
  const year = Number(value.slice(0, 4)), month = Number(value.slice(5, 7)), day = Number(value.slice(8, 10));
  if (year < 1 || month < 1 || month > 12 || Number(value.slice(11, 13)) > 23 || Number(value.slice(14, 16)) > 59 || Number(value.slice(17, 19)) > 59) return false;
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return day >= 1 && day <= days[month - 1];
}
export const utcTimestampSchema = z.string().refine(validUtcTimestamp, "Yêu cầu UTC Z, có giây và tối đa 6 chữ số thập phân.");

/** Compare validated UTC timestamps without truncating fractional seconds. */
export function compareUtc(left: string, right: string): number {
  const parts = (value: string) => {
    const [whole, fraction = ""] = value.slice(0, -1).split(".");
    return { whole: whole.length === 16 ? whole + ":00" : whole, fraction };
  };
  const a = parts(left),
    b = parts(right);
  if (a.whole !== b.whole) return a.whole < b.whole ? -1 : 1;
  const length = Math.max(a.fraction.length, b.fraction.length);
  const x = a.fraction.padEnd(length, "0"),
    y = b.fraction.padEnd(length, "0");
  return x === y ? 0 : x < y ? -1 : 1;
}
