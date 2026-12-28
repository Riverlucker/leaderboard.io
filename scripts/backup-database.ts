import { PrismaClient } from "@prisma/client"
import { mkdirSync, writeFileSync } from "node:fs"
import { gzipSync } from "node:zlib"

const db = new PrismaClient()
let phase = "connect"
let hasAvailabilityBlocks = false
let hasBoundAdmissions = false
const tables = ["User","Course","Tee","Hole","Competition","Team","Participant","Round","Match","MatchPlayer","Score","Account","Session","AuditLog","ManualCourseHandicap","ManualRoundHandicap","HandicapRequest"]
async function main() {
  const snapshot = await db.$transaction(async tx => {
    const result: Record<string, Record<string, unknown>[]> = {}
    const readRows = async (table: string) => {
      phase = table
      // A stable JSON result avoids pooled prepared-plan errors after additive ALTER TABLEs.
      const rows = await tx.$queryRawUnsafe<{data: Record<string, unknown>}[]>(`SELECT row_to_json(backup_row) AS data FROM "${table}" backup_row`)
      return rows.map(row => row.data)
    }
    for (const table of tables) result[table] = await readRows(table)
    const invitationTable = await tx.$queryRaw<{name:string|null}[]>`SELECT to_regclass('"ProfileInvitation"')::text AS name`
    if (invitationTable[0].name) result.ProfileInvitation = await readRows("ProfileInvitation")
    const l7Table = await tx.$queryRaw<{name:string|null}[]>`SELECT to_regclass('"L7Setting"')::text AS name`
    if (l7Table[0].name) {
      result.L7Setting = await readRows("L7Setting")
      result.L7Stats = await readRows("L7Stats")
    }
    const admissionTable = await tx.$queryRaw<{name:string|null}[]>`SELECT to_regclass('"CompetitionAdmission"')::text AS name`
    if (admissionTable[0].name) {
      result.CompetitionAdmission = await readRows("CompetitionAdmission")
      result.Availability = await readRows("Availability")
      const columns = await tx.$queryRaw<{present: boolean}[]>`SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'Availability' AND column_name = 'endsAt') AS present`
      hasAvailabilityBlocks = columns[0].present
      const bindings = await tx.$queryRaw<{present: boolean}[]>`SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'CompetitionAdmission' AND column_name = 'claimUserId') AS present`
      hasBoundAdmissions = bindings[0].present
    }
    return result
  }, {isolationLevel:"RepeatableRead", timeout:60000})
  phase = "write"
  mkdirSync("scratch", {recursive:true})
  // Ignored local file contains sensitive data. Never commit or print its contents.
  const path = `scratch/db-backup-${new Date().toISOString().replace(/[:.]/g,"-")}.json.gz`
  const schemaVersion = hasBoundAdmissions ? 12 : hasAvailabilityBlocks ? 11 : snapshot.CompetitionAdmission ? 10 : snapshot.Competition.some(c => "finalizedAt" in c) ? 9 : snapshot.Match.some(m => "singlesSegments" in m) ? 8 : snapshot.MatchPlayer.some(p => "halfStrokeAllowance" in p) ? 7 : snapshot.Match.some(m => "pendingOpponentName" in m) ? 6 : snapshot.Match.some(m => "officialResult" in m) ? 5 : snapshot.L7Setting ? 4 : snapshot.ProfileInvitation ? 3 : snapshot.Match.some(m=>"weight" in m) ? 2 : 1
  writeFileSync(path,gzipSync(JSON.stringify({createdAt:new Date().toISOString(),schemaVersion,tables:snapshot})))
  console.log(JSON.stringify({path, counts:Object.fromEntries(Object.entries(snapshot).map(([table,rows]) => [table,rows.length]))},null,2))
}
main().catch(error => {console.error("Datenbanksicherung fehlgeschlagen.", {phase, type: error?.name, code: error?.code, message: typeof error?.message === "string" ? error.message.replace(/postgres(?:ql)?:\/\/\S+/gi,"[database]").slice(-700) : undefined});process.exitCode=1}).finally(() => db.$disconnect())
