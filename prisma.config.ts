import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx scripts/seed.ts",
  },
  datasource: {
    // `prisma generate` (run on install) doesn't need a database, so don't
    // fail when DATABASE_URL is missing; migrate/seed still require it.
    url: process.env.DATABASE_URL ?? "",
  },
});
