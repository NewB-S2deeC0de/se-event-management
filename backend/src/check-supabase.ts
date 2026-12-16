import { createSupabaseServices } from "./config/supabase.js";

const accessToken = process.env.SUPABASE_SMOKE_ACCESS_TOKEN?.trim();

if (!accessToken) {
  console.error("Missing SUPABASE_SMOKE_ACCESS_TOKEN for a test user.");
  process.exit(1);
}

let check = "configuration";
try {
  const supabase = createSupabaseServices();

  check = "Auth getUser";
  const auth = await supabase.auth.getUser(accessToken);
  if (auth.error || !auth.data.user) {
    throw new Error(check);
  }
  console.log("OK: Supabase Auth verified a test user token.");

  check = "Storage list";
  const storage = await supabase.banners.list("", { limit: 1 });
  if (storage.error || !storage.data) {
    throw new Error(check);
  }
  console.log("OK: Supabase Storage banner bucket is readable.");
} catch {
  console.error(`Supabase smoke check failed (${check}).`);
  process.exitCode = 1;
}
