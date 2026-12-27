import { expect, it } from "vitest"
import { PGlite } from "@electric-sql/pglite"
import { readFileSync } from "node:fs"
it("erhält vorhandene Starts als dreistündige Blöcke und verbietet zu kurze Intervalle", async () => {
  const db = new PGlite()
  try {
    await db.exec(`CREATE TABLE "Availability" (id TEXT PRIMARY KEY, "startsAt" TIMESTAMP(3) NOT NULL); INSERT INTO "Availability" VALUES ('legacy', '2027-01-10T08:00:00');`)
    await db.exec(readFileSync("prisma/migrations/20261227190000_availability_blocks/migration.sql", "utf8"))
    const result = await db.query<{preserved: boolean}>(`SELECT "endsAt" = "startsAt" + INTERVAL '3 hours' AS preserved FROM "Availability"`)
    expect(result.rows[0].preserved).toBe(true)
    await expect(db.exec(`INSERT INTO "Availability" VALUES ('short', '2027-01-10T08:00:00', '2027-01-10T10:00:00')`)).rejects.toThrow()
  } finally {await db.close()}
})
