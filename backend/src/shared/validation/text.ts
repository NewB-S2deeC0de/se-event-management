import { z } from "zod";

/** PostgreSQL text/JSONB accept Unicode scalar strings, excluding U+0000. */
export function validDatabaseText(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code === 0 || (code >= 0xdc00 && code <= 0xdfff)) return false;
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = value.charCodeAt(++i);
      if (!(next >= 0xdc00 && next <= 0xdfff)) return false;
    }
  }
  return true;
}

// Validate before transformation; never remove invalid scalar values silently.
export const databaseTextSchema = z.string().refine(validDatabaseText, "Chuỗi chứa ký tự không hợp lệ.");
