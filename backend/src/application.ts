import { createApp } from "./app.js";
import { composeRoutes } from "./routes/manifest.js";
import { authRoutes } from "./modules/auth/routes.js";
import { workshopRoutes } from "./modules/workshop-management/routes.js";
import {
  createWorkshopService,
  type BannerStorage,
  type CleanupNotice,
} from "./modules/workshop-management/service.js";
import type { createWorkshopRepository } from "./modules/workshop-management/repository.js";
import type { AuthDependencies } from "./middleware/authenticate.js";
export function createIssue3App(deps: {
  auth: AuthDependencies;
  workshops: ReturnType<typeof createWorkshopRepository>;
  storage: BannerStorage;
  recordCleanup: (notice: CleanupNotice) => void;
}) {
  const service = createWorkshopService(
    deps.workshops,
    deps.storage,
    deps.recordCleanup,
  );
  const routes = composeRoutes(
    [...authRoutes(), ...workshopRoutes(service, deps.workshops.assertOwner)],
    deps.auth,
  );
  const app = createApp(routes.router, routes.prepare);
  app.locals.issue3Enabled = true;
  return app;
}
