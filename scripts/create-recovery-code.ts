import { mkdirSync, writeFileSync } from "node:fs"
import { validateProfileEmail } from "../src/lib/invitation-token"
import { issueRecoveryCode } from "../src/lib/recovery-code"
import prisma from "../src/lib/prisma"
import { atomic } from "../src/lib/transaction"

async function main() {
  const rawEmail = process.argv[2]
  if (!rawEmail || process.argv.length !== 3) throw new Error("Aufruf: npm run profiles:recovery-code -- <E-Mail>")
  const email = validateProfileEmail(rawEmail)
  mkdirSync("scratch", { recursive: true })
  const file = `scratch/recovery-code-${Date.now()}.json`
  const issued = await atomic(db => issueRecoveryCode(db, email))
  writeFileSync(file, JSON.stringify({ email, ...issued }), { flag: "wx" })
  console.log(file)
}

main().catch(() => {
  console.error("Wiederherstellungscode konnte nicht erzeugt werden. Aufruf: npm run profiles:recovery-code -- <E-Mail>")
  process.exitCode = 1
}).finally(() => prisma.$disconnect())
