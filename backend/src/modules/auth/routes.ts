import { z } from "zod";
import type { RouteSpec } from "../../routes/manifest.js";
import { validateInput } from "../../middleware/validateInput.js";
export const noInputSchema = z.object({
  body: z.undefined(),
  query: z.strictObject({}),
});
export function authRoutes(): RouteSpec[] {
  return [
    {
      method: "GET",
      path: "/auth/me",
      auth: "required",
      handler: [
        validateInput(noInputSchema),
        (_req, res) => {
          const { identity, profile } = res.locals;
          res
            .set("Cache-Control", "private, no-store")
            .json({
              data: {
                id: profile.id,
                email: identity.email,
                display_name: profile.display_name,
                role: profile.role,
              },
            });
        },
      ],
    },
  ];
}
