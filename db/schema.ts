import {
  pgTable,
  text,
  integer,
  uuid,
  jsonb,
  timestamp,
} from "drizzle-orm/pg-core";
import type { Study } from "../src/lib/model.js";

export const studies = pgTable("studies", {
  id: uuid().defaultRandom().primaryKey(),
  name: text().notNull(),
  content: jsonb().$type<Study>().notNull(),
  revision: integer().default(1).notNull(),
  modified: timestamp({ withTimezone: true }).defaultNow().notNull(),
});
