import { compareUtc, utcTimestampSchema } from "../../shared/validation/timestamps.js";
import { databaseTextSchema } from "../../shared/validation/text.js";
import { z } from "zod";
const text = (max: number) =>
  databaseTextSchema
    .trim()
    .refine(
      (v) => [...v].length >= 1 && [...v].length <= max,
      `Yêu cầu 1–${max} ký tự.`,
    );
export function validEligibility(value: string): boolean {
  if (!value || value === "ALL") return true;
  const seen = new Set<string>();
  return value.split(";").every((rule) => {
    const index = rule.indexOf("=");
    const key = rule.slice(0, index);
    const v = rule.slice(index + 1).trim();
    if (
      index < 0 ||
      !["FACULTY", "STUDENT_PREFIX"].includes(key) ||
      !v ||
      seen.has(key)
    )
      return false;
    seen.add(key);
    return true;
  });
}
const timestamp = utcTimestampSchema;
export const createWorkshopSchema = z
  .strictObject({
    title: text(200),
    description: text(10000),
    location: text(200),
    category: text(100),
    capacity: z.number().int().min(1).max(2147483647),
    start_at: timestamp,
    end_at: timestamp,
    registration_deadline: timestamp,
    speaker: text(200).nullable().optional(),
    eligibility_notes: databaseTextSchema
      .trim()
      .refine((v) => [...v].length <= 1000)
      .refine(validEligibility, "Điều kiện không hợp lệ.")
      .nullable()
      .optional(),
  })
  .superRefine((v, ctx) => {
    if (compareUtc(v.end_at, v.start_at) <= 0)
      ctx.addIssue({
        code: "custom",
        path: ["end_at"],
        message: "Giờ kết thúc phải sau giờ bắt đầu.",
      });
    if (compareUtc(v.registration_deadline, v.start_at) > 0)
      ctx.addIssue({
        code: "custom",
        path: ["registration_deadline"],
        message: "Hạn đăng ký không được sau giờ bắt đầu.",
      });
  });
export type CreateWorkshopInput = z.infer<typeof createWorkshopSchema>;
export const createWorkshopRequestSchema = z.object({
  body: createWorkshopSchema,
  query: z.strictObject({}),
});
