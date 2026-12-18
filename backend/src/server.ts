import { abortActiveTransports } from "./shared/transport/fetch.js";
import { createApp } from "./app.js";
import { createIssue3App } from "./application.js";
import { createDatabase } from "./config/db.js";
import { createSupabaseServices } from "./config/supabase.js";
import { createProfileRepository } from "./modules/auth/repository.js";
import { createWorkshopRepository } from "./modules/workshop-management/repository.js";
import { createBannerStorage } from "./modules/workshop-management/storage.js";

// Explicit integration gate. It does not certify Foundation/PoCs; default skeleton stays live.
const enabled = process.env.WMS_ISSUE3_ENABLED === "true";
const db = enabled ? createDatabase(process.env.DATABASE_URL ?? "") : undefined;
const supabase = enabled ? createSupabaseServices() : undefined;
const app =
  db && supabase
    ? createIssue3App({
        auth: {
          getUser: (token) => supabase.auth.getUser(token),
          ...createProfileRepository(db),
        },
        workshops: createWorkshopRepository(db),
        storage: createBannerStorage(supabase),
        recordCleanup: ({ path, reason }) => {
          // Only server-generated keys and fixed reasons; never raw provider/SQL errors or credentials.
          console.error(
            JSON.stringify({
              event: "banner-reconciliation-required",
              path,
              reason,
            }),
          );
        },
      })
    : createApp();
const server = app.listen(Number(process.env.PORT ?? "3000"), () =>
  console.log("WMS backend listening."),
);
let closing = false;
async function shutdown() {
  if (closing) return;
  closing = true;
  abortActiveTransports();
  const deadline = setTimeout(() => {
    server.closeAllConnections();
    process.exitCode = 1;
  }, 10000);
  deadline.unref();
  server.close(async () => {
    try {
      await db?.close();
    } catch {
      console.error("Database shutdown failed.");
      process.exitCode = 1;
    } finally {
      clearTimeout(deadline);
    }
  });
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
