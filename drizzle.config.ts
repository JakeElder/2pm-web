import { defineConfig } from "drizzle-kit";

// Migrations are plain SQL in ./drizzle; `bun run db:generate` diffs the
// schema, `bun run db:migrate` applies. PG_DSN comes from the exported
// shell env (pass show env/2pm-web/dev), inherited by the kit CLI.
// The pg devDependency exists only for this CLI - the kit cannot speak
// Bun.SQL; the app driver is unaffected.
export default defineConfig({
  dialect: "postgresql",
  casing: "snake_case",
  schema: "./src/lib/db/schema.ts",
  out: "./drizzle",
  dbCredentials: { url: process.env.PG_DSN! },
});
