import { z } from "zod";
import type { Db } from "../../shared/types/api.js";
import { mapDatabaseError } from "../../shared/errors/databaseErrors.js";
export const profileSchema = z.strictObject({
  id: z.uuid(),
  display_name: z.string().min(1),
  role: z.enum(["student", "organizer"]),
});
export function createProfileRepository(db: Db) {
  return {
    async getProfile(actor: string) {
      try {
        const { rows } = await db.query<{ data: unknown }>(
          "SELECT wms.get_my_profile($1::uuid) AS data",
          [actor],
        );
        const data = rows[0]?.data;
        return data === null ? null : profileSchema.parse(data);
      } catch (error) {
        throw mapDatabaseError(error);
      }
    },
  };
}
