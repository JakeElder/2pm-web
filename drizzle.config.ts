import { defineConfig } from "drizzle-kit";

// Migrations are SQL in ./drizzle: db:generate diffs and db:migrate applies.
// PG_DSN comes from the exported shell env (pass show env/2pm-web/dev).
// pg exists for this CLI, which cannot speak Bun.SQL; the app driver is unaffected.
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/lib/db/schema.ts",
  out: "./drizzle",
  dbCredentials: { url: process.env.PG_DSN! },
});
