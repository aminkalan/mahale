import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const namePattern = /^\d+_.+$/;
const folders = () => [
  join(process.cwd(), "netlify", "database", "migrations"),
  new URL("../netlify/database/migrations", import.meta.url).pathname,
];

type Executor = { execute(query: string): Promise<unknown> };

function appliedNames(result: unknown) {
  const value = result as
    { rows?: { name: string }[] } | { name: string }[] | undefined;
  const rows = Array.isArray(value) ? value : (value?.rows ?? []);
  return new Set(rows.map((row) => row.name));
}

function statements(text: string) {
  return text
    .split(";")
    .map((part) => part.trim())
    .filter(Boolean);
}

// Drizzle wraps driver errors, so the PostgreSQL error code can sit in the cause chain.
function alreadyExists(error: unknown) {
  for (
    let current = error;
    current;
    current = (current as { cause?: unknown }).cause
  ) {
    const code = (current as { code?: string }).code;
    if (code === "42P07" || code === "42710") return true;
  }
  return false;
}

// Applies pending SQL migrations from netlify/database/migrations once per process.
// Uses the same netlify.migrations tracking table as Netlify Database, so migrations
// applied by Netlify or by hand are not repeated.
export async function migrate(db: Executor) {
  const folder = folders().find((path) => existsSync(path));
  if (!folder) return [];
  const pending = readdirSync(folder, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && namePattern.test(entry.name))
    .map((entry) => ({
      name: entry.name,
      file: join(folder, entry.name, "migration.sql"),
    }))
    .filter((entry) => existsSync(entry.file))
    .sort((first, second) => first.name.localeCompare(second.name));
  if (!pending.length) return [];

  await db.execute("create schema if not exists netlify");
  await db.execute(
    "create table if not exists netlify.migrations (name text primary key, applied_at timestamptz not null default now())",
  );
  const applied = appliedNames(
    await db.execute("select name from netlify.migrations"),
  );
  const done: string[] = [];
  for (const migration of pending) {
    if (applied.has(migration.name)) continue;
    for (const statement of statements(readFileSync(migration.file, "utf8"))) {
      try {
        await db.execute(statement);
      } catch (error) {
        if (!alreadyExists(error)) throw error;
      }
    }
    await db.execute(
      `insert into netlify.migrations (name) values ('${migration.name.replaceAll("'", "''")}') on conflict (name) do nothing`,
    );
    done.push(migration.name);
  }
  return done;
}
