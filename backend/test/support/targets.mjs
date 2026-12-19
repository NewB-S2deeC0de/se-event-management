// TEST isolation only. Never infer project identity from a substring or an HTTP host.
export function verifiedTestTarget({
  project,
  databaseUrl,
  authUrl,
  runtimeOnly = true,
}) {
  const reject = () => {
    throw Object.assign(new Error("Unverified TEST target."), {
      code: "TEST_TARGET_MISMATCH",
    });
  };
  if (!/^[a-z0-9]{20}$/.test(project ?? "")) return reject();
  let db;
  let auth;
  try {
    db = new URL(databaseUrl);
    if (authUrl) auth = new URL(authUrl);
  } catch {
    return reject();
  }
  if (
    !["postgres:", "postgresql:"].includes(db.protocol) ||
    db.hash ||
    db.pathname !== "/postgres"
  )
    return reject();
  for (const [key, value] of db.searchParams) {
    if (key !== "sslmode" || !["require", "verify-full"].includes(value))
      return reject();
  }
  let username;
  try {
    username = decodeURIComponent(db.username);
  } catch {
    return reject();
  }
  const direct =
    db.hostname === `db.${project}.supabase.co` &&
    (db.port === "" || db.port === "5432");
  const pooler =
    /^aws-\d+-[a-z0-9-]+\.pooler\.supabase\.com$/.test(db.hostname) &&
    ["5432", "6543"].includes(db.port);
  const roles = runtimeOnly
    ? ["wms_app_runtime"]
    : ["wms_app_runtime", "postgres"];
  if (!(
    (direct && roles.includes(username)) ||
    (pooler && roles.map((role) => `${role}.${project}`).includes(username))
  ))
    return reject();
  if (
    auth &&
    (auth.protocol !== "https:" ||
      auth.hostname !== `${project}.supabase.co` ||
      auth.port ||
      auth.username ||
      auth.password ||
      auth.search ||
      auth.hash ||
      auth.pathname !== "/")
  )
    return reject();
  return {
    project,
    transport: direct
      ? "direct"
      : db.port === "5432"
        ? "session-pooler"
        : "transaction-pooler",
  };
}
export function integrationConfig(env) {
  const names = [
    "WMS_TEST_RUNTIME_DB_URL",
    "WMS_TEST_PROJECT_REF",
    "WMS_TEST_SUPABASE_URL",
    "WMS_TEST_SUPABASE_ANON_KEY",
    "WMS_TEST_STUDENT_TOKEN",
    "WMS_TEST_ORGANIZER_TOKEN",
    "WMS_TEST_STUDENT_ID",
    "WMS_TEST_ORGANIZER_ID",
  ];
  const missing = names.filter((name) => !env[name]);
  if (
    missing.length ||
    env.WMS_ALLOW_TEST_MUTATIONS !== "true" ||
    env.WMS_TEST_FOUNDATION_VERIFIED !== "true"
  ) {
    throw Object.assign(
      new Error(
        "Approved TEST configuration and Foundation evidence required.",
      ),
      { code: "TEST_PREREQUISITES_MISSING", missing },
    );
  }
  // Arbitrary existing servers are never permitted, even when bound to localhost.
  if (env.WMS_TEST_API_URL)
    throw Object.assign(new Error("Existing HTTP target is not permitted."), {
      code: "TEST_EXTERNAL_SERVER_REJECTED",
    });
  const target = verifiedTestTarget({
    project: env.WMS_TEST_PROJECT_REF,
    databaseUrl: env.WMS_TEST_RUNTIME_DB_URL,
    authUrl: env.WMS_TEST_SUPABASE_URL,
  });
  const uuid =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (
    !uuid.test(env.WMS_TEST_STUDENT_ID) ||
    !uuid.test(env.WMS_TEST_ORGANIZER_ID) ||
    env.WMS_TEST_STUDENT_ID === env.WMS_TEST_ORGANIZER_ID
  )
    throw Object.assign(new Error("Distinct approved TEST actors required."), {
      code: "TEST_FIXTURE_IDENTITIES_REQUIRED",
    });
  return target;
}

// Operator tools require a reviewed TLS policy and exact physical transport target.
// Keep the broader historical fixture parser separate; this performs no connection.
export function reviewedTestTarget(options) {
  const target=verifiedTestTarget(options),db=new URL(options.databaseUrl);
  const tls=db.searchParams.getAll('sslmode');
  if(tls.length!==1||tls[0]!=='verify-full'||!options.authUrl)
    throw Object.assign(new Error('Reviewed TEST TLS policy required.'),{code:'TEST_TLS_POLICY_MISMATCH'});
  return {...target,databaseHost:db.hostname,databasePort:db.port||'5432',tlsPolicy:'verify-full'};
}
export function matchesReviewedTarget(evidence,target) {
  return ['project','transport','databaseHost','databasePort','tlsPolicy'].every(key=>evidence?.[key]===target[key]);
}
