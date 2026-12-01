import {PGlite} from '@electric-sql/pglite'
import {readFileSync} from 'node:fs'
import {it,expect} from 'vitest'

it('speichert L7 relational, schützt Feldabhängigkeiten und löscht Statistiken mit ihrem Score',async()=>{
  const db=new PGlite()
  try {
    for(const migration of ['00000000000000_baseline','20261027160000_stabilize_scores','20261029160000_profile_invitations','20261201190000_l7_stats']) await db.exec(readFileSync(`prisma/migrations/${migration}/migration.sql`,'utf8'))
    await db.exec(`INSERT INTO "Course" (id,name) VALUES ('c','Test'); INSERT INTO "Hole" (id,"courseId",number,par,"strokeIndex") VALUES ('h','c',1,4,1); INSERT INTO "Competition" (id,"uniqueSlug",name,type,"extraLeaderboards") VALUES ('co','l7','Test','STROKEPLAY_GROSS','{}'); INSERT INTO "Participant" (id,"competitionId") VALUES ('p','co'); INSERT INTO "Round" (id,"competitionId","courseId",name,"holesPlayed") VALUES ('r','co','c','Test','{1}'); INSERT INTO "Score" (id,"participantId","roundId","holeId","grossStrokes","updatedAt") VALUES ('s','p','r','h',4,now()); INSERT INTO "L7Setting" ("participantId","roundId",enabled,"updatedAt") VALUES ('p','r',true,now()); INSERT INTO "L7Stats" ("scoreId","totalPutts","puttLengths","enteredById","lastMutationId","updatedAt") VALUES ('s',2,'{18,1.5}','actor','mutation-1',now());`)
    const rows=(await db.query<{totalPutts:number;puttLengths:number[]}>(`SELECT * FROM "L7Stats"`)).rows
    expect(rows[0]).toMatchObject({totalPutts:2,puttLengths:[18,1.5]})
    await expect(db.exec(`UPDATE "L7Stats" SET "totalPutts"=3`)).rejects.toThrow(/check/i)
    await expect(db.exec(`UPDATE "L7Stats" SET "puttLengths"='{18,2}'`)).rejects.toThrow(/check/i)
    await expect(db.exec(`UPDATE "L7Stats" SET penalty=1`)).rejects.toThrow(/check/i)
    await expect(db.exec(`UPDATE "L7Stats" SET gir=true,girp=false`)).rejects.toThrow(/check/i)
    await db.exec(`UPDATE "Score" SET "grossStrokes"=5`)
    expect((await db.query(`SELECT * FROM "L7Stats"`)).rows).toHaveLength(1)
    await db.exec(`DELETE FROM "Round" WHERE id='r'`)
    expect((await db.query(`SELECT * FROM "L7Stats"`)).rows).toHaveLength(0)
    expect((await db.query(`SELECT * FROM "L7Setting"`)).rows).toHaveLength(0)
  } finally {await db.close()}
},30000)
