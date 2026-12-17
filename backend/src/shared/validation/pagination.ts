import { z } from "zod";
const decimal = (fallback: number, max: number) =>
  z
    .string()
    .regex(/^[1-9]\d*$/)
    .transform(Number)
    .pipe(z.number().int().max(max))
    .default(fallback);
export const paginationSchema = z.strictObject({
  page: decimal(1, Number.MAX_SAFE_INTEGER),
  limit: decimal(20, 100),
});
