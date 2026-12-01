import {PrismaClient} from '@prisma/client'

const db=new PrismaClient()
async function main(){
  const day=process.argv[2]
  if(!day || !/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(Date.parse(`${day}T12:00:00Z`))) throw new Error('Datum als YYYY-MM-DD angeben.')
  const slug=`l7-altentann-${day}`
  await db.$transaction(async tx=>{
    if(await tx.competition.findUnique({where:{uniqueSlug:slug}})) return
    const players=await Promise.all(['Christoph Strehl','Lee Peregrine'].map(async name=>{
      const found=await tx.user.findMany({where:{name},select:{id:true,name:true,handicap:true}})
      if(found.length!==1) throw new Error(`Spieler nicht eindeutig: ${name}`)
      return found[0]
    }))
    const courses=await tx.course.findMany({where:{name:'Gut Altentann'},include:{holes:true,tees:true}})
    if(courses.length!==1) throw new Error('Gut Altentann ist nicht eindeutig vorhanden.')
    const course=courses[0], holes=Array.from({length:9},(_,i)=>i+1)
    if(holes.some(n=>!course.holes.some(h=>h.number===n))) throw new Error('Die ersten neun Löcher fehlen.')
    const tee=course.tees.find(t=>t.name==='Yellow')
    if(!tee) throw new Error('Gelber Abschlag fehlt.')
    const date=new Date(`${day}T12:00:00Z`)
    const competition=await tx.competition.create({data:{uniqueSlug:slug,name:`[TEST] L7 · Lee & Christoph · Altentann ${day}`,type:'STROKEPLAY_GROSS',startDate:date,endDate:date,extraLeaderboards:[],
      participants:{create:players.map(p=>({userId:p.id,compHandicap:p.handicap}))}},include:{participants:true}})
    const round=await tx.round.create({data:{competitionId:competition.id,courseId:course.id,teeId:tee.id,
      name:'L7-Testrunde · 9 Loch',startDate:date,endDate:date,holesPlayed:holes,
      matches:{create:{type:'GROUP',holeRange:'1-9',scheduledDate:date,matchPlayers:{create:competition.participants.map(p=>({participantId:p.id}))}}}}})
    await tx.l7Setting.createMany({data:competition.participants.map(p=>({participantId:p.id,roundId:round.id,enabled:true}))})
    await tx.auditLog.create({data:{competitionId:competition.id,action:'L7_PREVIEW_CREATED',userId:players[0].id,userName:players[0].name,
      details:JSON.stringify({roundId:round.id,holesPlayed:holes,purpose:'Vom Betreiber angeforderte L7-Testvorschau',date:day})}})
  },{isolationLevel:'Serializable',timeout:30000})
  const result=await db.competition.findUniqueOrThrow({where:{uniqueSlug:slug},include:{participants:{include:{user:{select:{name:true}},l7Settings:true}},rounds:{include:{course:{select:{name:true}},_count:{select:{scores:true}},matches:{include:{matchPlayers:true}}}}}})
  console.log(JSON.stringify({slug:result.uniqueSlug,name:result.name,players:result.participants.map(p=>({name:p.user?.name,l7:p.l7Settings.some(s=>s.enabled)})),rounds:result.rounds.map(r=>({name:r.name,course:r.course.name,date:r.startDate,holes:r.holesPlayed,existingScores:r._count.scores,flightPlayers:r.matches.flatMap(m=>m.matchPlayers).length}))},null,2))
}
main().catch(e=>{console.error(e instanceof Error?e.message:'Testrunde konnte nicht angelegt werden.');process.exitCode=1}).finally(()=>db.$disconnect())
