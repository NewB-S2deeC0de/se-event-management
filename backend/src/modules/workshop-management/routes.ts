import { z } from "zod";
import type { RouteSpec } from "../../routes/manifest.js";
import { ApiError } from "../../middleware/errorHandler.js";
import { validateInput } from "../../middleware/validateInput.js";
import { bigintIdSchema } from "../../shared/validation/ids.js";
import { createWorkshopRequestSchema } from "./schemas.js";
import { withBannerInput } from "./banner.js";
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
        withBannerInput(async (request, response) => {
          if (!z.strictObject({}).safeParse(request.query).success)
            throw new ApiError(400, "VALIDATION_ERROR", "Query không hợp lệ.");
          const data = await service.banner(
            response.locals.actor.userId,
            response.locals.workshopId,
            response.locals.banner,
            response.locals.bannerSignal,
          );
          response.status(201).json({ data });
        }),
      ],
    },
  ];
}
