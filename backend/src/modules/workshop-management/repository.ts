import { z } from "zod";
import type { Db } from "../../shared/types/api.js";
import type { CreateWorkshopInput } from "./schemas.js";
import { bigintIdSchema } from "../../shared/validation/ids.js";
import {
  isConfirmedRollback,
  mapDatabaseError,
} from "../../shared/errors/databaseErrors.js";
const utcTimestamp = z.iso.datetime({ offset: true }).transform((value) => {
  if (value.endsWith("Z")) return value;
  if (value.endsWith("+00:00") || value.endsWith("-00:00"))
    return value.slice(0, -6) + "Z";
  const fraction = value.match(/\.(\d+)/)?.[1];
  return new Date(value)
    .toISOString()
    .replace(/\.\d{3}Z$/, fraction ? "." + fraction + "Z" : "Z");
});
export const workshopRowSchema = z.strictObject({
  id: bigintIdSchema,
  organizer_id: z.uuid(),
  title: z.string(),
  description: z.string(),
  location: z.string(),
  category: z.string(),
  speaker: z.string().nullable(),
  eligibility_notes: z.string().nullable(),
  banner_path: z.string().nullable(),
  start_at: utcTimestamp,
  end_at: utcTimestamp,
  registration_deadline: utcTimestamp,
  capacity: z.number().int().positive(),
  confirmed_count: z.number().int().nonnegative(),
  remaining_slots: z.number().int().nonnegative(),
  waitlist_count: z.number().int().nonnegative(),
  registration_status: z.enum(["open", "closed"]),
  event_status: z.enum(["active", "cancelled"]),
  is_registration_available: z.boolean(),
  created_at: utcTimestamp,
  updated_at: utcTimestamp,
});
export type WorkshopRow = z.infer<typeof workshopRowSchema>;
export class MutationFailure extends Error {
  constructor(
    readonly apiError: ReturnType<typeof mapDatabaseError>,
    readonly rolledBack: boolean,
  ) {
    super("Business mutation failed.");
  }
}
export function createWorkshopRepository(db: Db) {
  async function mutation(sql: string, params: readonly unknown[]) {
    let data: unknown;
    try {
      const result = await db.query<{ data: unknown }>(sql, params);
      data = result.rows[0]?.data;
    } catch (error) {
      throw new MutationFailure(
        mapDatabaseError(error),
        isConfirmedRollback(error),
      );
    }
    // Output-validation failure may occur AFTER commit: never treat it as rollback.
    try {
      return workshopRowSchema.parse(data);
    } catch {
      throw new MutationFailure(mapDatabaseError(null), false);
    }
  }
  return {
    create(actor: string, input: CreateWorkshopInput) {
      return mutation(
        "SELECT wms.create_workshop($1::uuid,$2::jsonb) AS data",
        [actor, JSON.stringify(input)],
      ).then((row) => {
        if (row.organizer_id !== actor)
          throw new MutationFailure(mapDatabaseError(null), false);
        return row;
      });
    },
    setBanner(actor: string, workshop: string, path: string) {
      return mutation(
        "SELECT wms.set_workshop_banner($1::uuid,$2::bigint,$3::text) AS data",
        [actor, workshop, path],
      ).then((row) => {
        if (
          row.id !== workshop ||
          row.organizer_id !== actor ||
          row.banner_path !== path
        )
          throw new MutationFailure(mapDatabaseError(null), false);
        return row;
      });
    },
    async assertOwner(actor: string, workshop: string) {
      try {
        await db.query(
          "SELECT wms.assert_workshop_owner($1::uuid,$2::bigint)",
          [actor, workshop],
        );
      } catch (error) {
        throw mapDatabaseError(error);
      }
    },
  };
}
