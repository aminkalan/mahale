import { drizzle } from "drizzle-orm/netlify-db";
import { existsSync, readFileSync } from "node:fs";
import { connect } from "node:net";
import { join } from "node:path";
import * as schema from "./schema.js";
import { migrate } from "./migrate.js";

function reachable(host: string, port: number) {
  return new Promise<boolean>((resolve) => {
    const socket = connect({ host, port });
    const finish = (ok: boolean) => {
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(400, () => finish(false));
    socket.once("connect", () => finish(true));
    socket.once("error", () => finish(false));
  });
}

function localConnectionString() {
  try {
    const path = join(process.cwd(), ".netlify", "state.json");
    if (!existsSync(path)) return;
    const state = JSON.parse(readFileSync(path, "utf8"));
    if (typeof state?.dbConnectionString === "string")
      return state.dbConnectionString as string;
  } catch {}
}

// Local Netlify Database (PGlite) listens on loopback. Depending on the machine, "localhost"
// resolves to 127.0.0.1 while the server listens on ::1 (or the other way round). Pick the
// address that actually accepts connections before the driver connects.
async function resolveUrl() {
  let url = process.env.NETLIFY_DB_URL;
  if (!url && process.env.NODE_ENV !== "production")
    url = localConnectionString();
  if (!url) return;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return url;
  }
  if (!["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname))
    return url;
  process.env.NETLIFY_DB_DRIVER ??= "server";
  if (parsed.hostname === "localhost") {
    const port = Number(parsed.port || 5432);
    if (
      !(await reachable("127.0.0.1", port)) &&
      (await reachable("::1", port))
    ) {
      parsed.hostname = "[::1]";
      url = parsed.toString();
    }
  }
  return url;
}

async function connectDb() {
  const url = await resolveUrl();
  if (url) process.env.NETLIFY_DB_URL = url;
  if (!process.env.NETLIFY_DB_URL)
    throw new Error(
      "NETLIFY_DB_URL is not set. Run the Netlify dev server or deploy to Netlify.",
    );
  const connection = drizzle({ schema });
  await migrate(connection);
  return connection;
}

let pending: ReturnType<typeof connectDb> | undefined;

export function getDb() {
  pending ??= connectDb().catch((error) => {
    pending = undefined;
    throw error;
  });
  return pending;
}
