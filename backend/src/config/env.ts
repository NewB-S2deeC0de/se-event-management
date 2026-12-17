import { z } from "zod";

const supabaseEnvSchema = z.object({
  SUPABASE_URL: z.url({ protocol: /^https?$/ }),
  SUPABASE_SERVICE_ROLE_KEY: z.string().trim().min(1),
  SUPABASE_BANNER_BUCKET: z.string().trim().optional(),
});

export function readSupabaseConfig() {
  const result = supabaseEnvSchema.safeParse(process.env);

  if (!result.success) {
    const variables = result.error.issues.map((issue) => issue.path.join("."));
    throw new Error(`Invalid Supabase configuration: ${variables.join(", ")}`);
  }

  return {
    url: result.data.SUPABASE_URL,
    serverKey: result.data.SUPABASE_SERVICE_ROLE_KEY,
    bannerBucket: result.data.SUPABASE_BANNER_BUCKET,
  };
}