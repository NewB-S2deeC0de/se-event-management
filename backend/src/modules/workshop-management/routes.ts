import { z } from "zod";
import type { RouteSpec } from "../../routes/manifest.js";
import { ApiError } from "../../middleware/errorHandler.js";
import { validateInput } from "../../middleware/validateInput.js";
import { bigintIdSchema } from "../../shared/validation/ids.js";
import { createWorkshopRequestSchema } from "./schemas.js";
import { readBanner } from "./banner.js";
import type { createWorkshopService } from "./service.js";
export function workshopRoutes(
  service: ReturnType<typeof createWorkshopService>,
  assertOwner: (actor: string, id: string) => Promise<void>,
): RouteSpec[] {
  return [
    {
      method: "POST",
      path: "/workshops",
      auth: "required",
      role: "organizer",
      handler: [
        validateInput(createWorkshopRequestSchema),
        async (_req, res) => {
          const data = await service.create(
            res.locals.actor.userId,
            res.locals.input.body,
          );
          res.status(201).json({ data });
        },
      ],
    },
    {
      method: "POST",
      path: "/workshops/:id/banner",
      auth: "required",
      role: "organizer",
      resourceGuard: async (req, res, next) => {
        const parsed = bigintIdSchema.safeParse(req.params.id);
        if (!parsed.success)
          throw new ApiError(404, "NOT_FOUND", "Không tìm thấy workshop.");
        res.locals.workshopId = parsed.data;
        await assertOwner(res.locals.actor.userId, parsed.data);
        next();
      },
      handler: [
        readBanner,
        validateInput(z.object({ query: z.strictObject({}) })),
        async (_req, res) => {
          const data = await service.banner(
            res.locals.actor.userId,
            res.locals.workshopId,
            res.locals.banner,
          );
          res.status(201).json({ data });
        },
      ],
    },
  ];
}
