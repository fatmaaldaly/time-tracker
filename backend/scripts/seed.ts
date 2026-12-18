/**
 * Seeds the demo data:
 *   1. creates the test accounts through the Supabase Auth admin API (skipping any that exist)
 *   2. runs supabase/seed.sql, which sets roles and adds two weeks of shifts, entries and breaks
 *
 * Usage: npm run seed   (reads backend/.env)
 */
import { readFile } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";
import pg from "pg";
import { z } from "zod";

const seedEnvSchema = z.object({
  SUPABASE_URL: z.url(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20),
  DATABASE_URL: z.string().startsWith("postgres"),
  SEED_ADMIN_PASSWORD: z.string().min(8),
  SEED_EMPLOYEE_PASSWORD: z.string().min(8),
});
type SeedEnv = z.infer<typeof seedEnvSchema>;

interface SeedUser {
  email: string;
  name: string;
  password: string;
}

function loadSeedEnv(): SeedEnv {
  const result = seedEnvSchema.safeParse(process.env);
  if (!result.success) {
    throw new Error(`Missing or invalid values in backend/.env (see .env.example):\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}

// Emails and names must match supabase/seed.sql.
function seedUsers(env: SeedEnv): SeedUser[] {
  const admin = env.SEED_ADMIN_PASSWORD;
  const employee = env.SEED_EMPLOYEE_PASSWORD;
  return [
    { email: "admin@example.com", name: "Nadia Kamal", password: admin },
    { email: "manager@example.com", name: "Karim Mansour", password: admin },
    { email: "employee@example.com", name: "Omar Farouk", password: employee },
    { email: "mona@example.com", name: "Mona Adel", password: employee },
    { email: "youssef@example.com", name: "Youssef Samir", password: employee },
    { email: "salma@example.com", name: "Salma Fathy", password: employee },
    { email: "hassan@example.com", name: "Hassan Ibrahim", password: employee },
  ];
}

async function createAccounts(env: SeedEnv, users: SeedUser[]): Promise<void> {
  const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  for (const user of users) {
    const { error } = await supabase.auth.admin.createUser({
      email: user.email,
      password: user.password,
      email_confirm: true,
      user_metadata: { name: user.name },
    });

    if (error === null) {
      console.log(`  created  ${user.email}`);
    } else if (error.code === "email_exists") {
      console.log(`  exists   ${user.email}`);
    } else {
      throw new Error(`Could not create ${user.email}: ${error.message}`);
    }
  }
}

async function runSeedSql(env: SeedEnv): Promise<void> {
  const sql = await readFile(new URL("../../supabase/seed.sql", import.meta.url), "utf8");
  const client = new pg.Client({ connectionString: env.DATABASE_URL });

  client.on("notice", (notice) => console.log(`  ${notice.message ?? ""}`));
  await client.connect();
  try {
    await client.query(sql);
  } finally {
    await client.end();
  }
}

async function main(): Promise<void> {
  const env = loadSeedEnv();
  console.log("Creating test accounts…");
  await createAccounts(env, seedUsers(env));
  console.log("Running supabase/seed.sql…");
  await runSeedSql(env);
  console.log("Done.");
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
