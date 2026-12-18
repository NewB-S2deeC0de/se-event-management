import { z } from "zod";
export const uuidSchema = z.uuid();
export const idempotencyKeySchema = z.uuidv4();
export const bigintIdSchema = z
  .string()
  .regex(/^[1-9]\d*$/)
  .refine(
    (value) =>
      /^[1-9]\d*$/.test(value) &&
      value.length <= 19 &&
      BigInt(value) <= 9223372036854775807n,
    "ID nằm ngoài phạm vi bigint.",
  );
