import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { caseSchema, locationSchema } from "./model";

export const listCases = createServerFn({ method: "GET" }).handler(async () => {
  const { getDb } = await import("../../db/index.js");
  const db = await getDb();
  const { studies } = await import("../../db/schema.js");
  const { desc } = await import("drizzle-orm");
  return db
    .select({ id: studies.id, name: studies.name })
    .from(studies)
    .orderBy(desc(studies.modified));
});
export const getCase = createServerFn({ method: "GET" })
  .validator(z.uuid())
  .handler(async ({ data }) => {
    const { getDb } = await import("../../db/index.js");
    const db = await getDb();
    const { studies } = await import("../../db/schema.js");
    const { eq } = await import("drizzle-orm");
    const [row] = await db
      .select({
        id: studies.id,
        content: studies.content,
        revision: studies.revision,
      })
      .from(studies)
      .where(eq(studies.id, data));
    return row;
  });
export const saveCase = createServerFn({ method: "POST" })
  .validator(
    z.object({
      id: z.uuid().optional(),
      revision: z.number().int(),
      content: caseSchema,
    }),
  )
  .handler(async ({ data }) => {
    const { getDb } = await import("../../db/index.js");
    const db = await getDb();
    const { studies } = await import("../../db/schema.js");
    const { eq, and } = await import("drizzle-orm");
    const location = data.content.location;
    const values = {
      content: data.content,
      name: [location.name, location.city].filter(Boolean).join("، "),
    };
    const response = { id: studies.id, revision: studies.revision };
    const [row] = data.id
      ? await db
          .update(studies)
          .set({ ...values, revision: data.revision + 1, modified: new Date() })
          .where(
            and(eq(studies.id, data.id), eq(studies.revision, data.revision)),
          )
          .returning(response)
      : await db.insert(studies).values(values).returning(response);
    return row ?? null;
  });
export const findPlace = createServerFn({ method: "GET" })
  .validator(z.string().trim().min(2).max(120))
  .handler(async ({ data }) => {
    const url = new URL("https://nominatim.openstreetmap.org/search");
    url.search = new URLSearchParams({
      q: data,
      format: "jsonv2",
      limit: "6",
      "accept-language": "fa,en",
    }).toString();
    const response = await fetch(url, {
      headers: {
        "User-Agent": "MahalleSanj/1.0 (https://algorithm-tool.netlify.app)",
      },
      signal: AbortSignal.timeout(9000),
    });
    if (!response.ok) throw Error("search unavailable");
    return z
      .array(
        z.object({
          lat: z.coerce.number(),
          lon: z.coerce.number(),
          display_name: z.string(),
          name: z.string(),
        }),
      )
      .parse(await response.json());
  });
export const fetchPublic = createServerFn({ method: "POST" })
  .validator(locationSchema)
  .handler(async ({ data }) => {
    const { collect } = await import("./sources.server");
    return collect(data);
  });
