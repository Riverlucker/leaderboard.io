import { beforeEach, describe, expect, it, vi } from "vitest"

const mock = vi.hoisted(() => ({
  auth:vi.fn(), db:{
    user:{findUnique:vi.fn()}, competition:{findUniqueOrThrow:vi.fn()},
    round:{findUniqueOrThrow:vi.fn(),findUnique:vi.fn()},
    participant:{findUniqueOrThrow:vi.fn(),findUnique:vi.fn(),findFirst:vi.fn()},
    hole:{findUniqueOrThrow:vi.fn()},match:{findMany:vi.fn()},
    score:{upsert:vi.fn(),findUnique:vi.fn(),findFirst:vi.fn()},auditLog:{create:vi.fn()},
    l7Setting:{findUnique:vi.fn()},l7Stats:{upsert:vi.fn(),updateMany:vi.fn()},
  },
}))
vi.mock("server-only",()=>({}))
vi.mock("@/auth",()=>({auth:mock.auth}))
vi.mock("@/lib/prisma",()=>({default:mock.db}))
vi.mock("@/lib/transaction",()=>({atomic:(work: (db:typeof mock.db)=>Promise<unknown>)=>work(mock.db)}))
vi.mock("next/cache",()=>({revalidatePath:vi.fn()}))
import { saveBatchScores, resetAllScores } from "@/app/actions/scores"
import { newL7 } from '@/lib/l7'

const input = {participantId:"player",roundId:"round",holeId:"hole",grossStrokes:4,status:null}
const tee={id:"tee",name:"Yellow",slope:113,courseRating:72}
beforeEach(()=>{
  vi.resetAllMocks()
  mock.auth.mockResolvedValue({user:{id:"user"}})
  mock.db.user.findUnique.mockResolvedValue({id:"user",name:"Echter Spieler",email:null,role:"USER"})
  mock.db.competition.findUniqueOrThrow.mockResolvedValue({type:"NETTO_STABLEFORD"})
  const round={id:"round",competitionId:"comp",courseId:"course",tee,holesPlayed:[1,2],ninePreset:"FRONT_9_TWICE",course:{tees:[tee],holes:[{id:"h1",courseId:"course",number:1,par:4,strokeIndex:1},{id:"hole",courseId:"course",number:2,par:4,strokeIndex:2}]}}
  mock.db.round.findUniqueOrThrow.mockResolvedValue(round)
  mock.db.round.findUnique.mockResolvedValue(round)
  const player={id:"player",competitionId:"comp",compHandicap:20,manualRoundHandicaps:[{roundId:"round",handicapValue:1,tee}],user:{name:"Mitspieler"}}
  mock.db.participant.findUniqueOrThrow.mockResolvedValue(player)
  mock.db.participant.findUnique.mockResolvedValue(player)
  mock.db.participant.findFirst.mockResolvedValue({id:"own"})
  mock.db.match.findMany.mockResolvedValue([{holeRange:"1-2",matchPlayers:[{participantId:"own"},{participantId:"player"}]}])
  mock.db.hole.findUniqueOrThrow.mockResolvedValue({id:"hole",number:2,par:4,strokeIndex:2,courseId:"course"})
  mock.db.score.upsert.mockResolvedValue({id:"saved"})
})

describe("Öffentliche Score-Action",()=>{
  it("sperrt nach Finalisierung auch für Admins Scoreänderungen und Resets", async () => {
    mock.db.user.findUnique.mockResolvedValue({id: "user", name: "Admin", email: null, role: "ADMIN"})
    mock.db.competition.findUniqueOrThrow.mockResolvedValue({type: "RYDER_CUP", finalizedAt: new Date()})
    await expect(saveBatchScores("comp", [input], "", "")).rejects.toThrow("abgeschlossen")
    await expect(resetAllScores("comp", "", "")).rejects.toThrow("abgeschlossen")
    expect(mock.db.score.upsert).not.toHaveBeenCalled()
    expect(mock.db.auditLog.create).not.toHaveBeenCalled()
  })
  const l7={values:{...newL7(4,4),puttLengths:[18,1.5]},revision:0,mutationId:'test-mutation-123'}
  it('verweigert Statistiken ohne aktiviertes Spielerflag',async()=>{
    await expect(saveBatchScores('comp',[{...input,l7}],'','')).rejects.toThrow('nicht aktiviert')
    expect(mock.db.score.upsert).not.toHaveBeenCalled()
  })
  it('speichert L7 zusammen mit dem Score und dem echten Autor',async()=>{
    mock.db.l7Setting.findUnique.mockResolvedValue({enabled:true})
    await saveBatchScores('comp',[{...input,l7}],'forged','forged')
    expect(mock.db.l7Stats.upsert).toHaveBeenCalledWith(expect.objectContaining({create:expect.objectContaining({scoreId:'saved',totalPutts:2,puttLengths:[18,1.5],enteredById:'user'})}))
  })
  it('quittiert wiederholte Übertragungen ohne erneute Scoreänderung',async()=>{
    mock.db.l7Setting.findUnique.mockResolvedValue({enabled:true})
    mock.db.score.findUnique.mockResolvedValue({id:'saved',l7Stats:{revision:1,lastMutationId:l7.mutationId}})
    await saveBatchScores('comp',[{...input,l7}],'','')
    expect(mock.db.score.upsert).not.toHaveBeenCalled()
    expect(mock.db.l7Stats.upsert).not.toHaveBeenCalled()
  })
  it('verweigert das Überschreiben einer neueren Statistik',async()=>{
    mock.db.l7Setting.findUnique.mockResolvedValue({enabled:true})
    mock.db.score.findUnique.mockResolvedValue({id:'saved',grossStrokes:4,status:null,l7Stats:{revision:2,lastMutationId:'other-mutation'}})
    await expect(saveBatchScores('comp',[{...input,l7}],'','')).rejects.toThrow('anderswo geändert')
    expect(mock.db.score.upsert).not.toHaveBeenCalled()
  })
  it('erhält L7 bei reinen Scoreänderungen und bereinigt Bogey<100 bei Par',async()=>{
    await saveBatchScores('comp',[input],'','')
    expect(mock.db.l7Stats.upsert).not.toHaveBeenCalled()
    expect(mock.db.l7Stats.updateMany).toHaveBeenCalledWith(expect.objectContaining({where:{scoreId:'saved',bogeyInside100:true},data:{bogeyInside100:false}}))
  })
  it('überschreibt bei verspäteter L7-Übertragung keinen neueren Score',async()=>{
    mock.db.l7Setting.findUnique.mockResolvedValue({enabled:true})
    mock.db.score.findUnique.mockResolvedValue({id:'saved',grossStrokes:5,status:null,l7Stats:null})
    await expect(saveBatchScores('comp',[{...input,l7}],'','')).rejects.toThrow('Score wurde inzwischen geändert')
    expect(mock.db.score.upsert).not.toHaveBeenCalled()
  })
  it("verweigert den direkten Aufruf ohne Anmeldung",async()=>{
    mock.auth.mockResolvedValue(null)
    await expect(saveBatchScores("comp",[input],"forged","Gefälscht")).rejects.toThrow("Nicht angemeldet")
    expect(mock.db.score.upsert).not.toHaveBeenCalled()
  })
  it("bezieht den Auditautor aus der Sitzung und speichert die Neun-Loch-Anpassung",async()=>{
    await saveBatchScores("comp",[input],"forged","Gefälscht")
    expect(mock.db.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({data:expect.objectContaining({userId:"user",userName:"Echter Spieler"})}))
    expect(mock.db.score.upsert).toHaveBeenCalledWith(expect.objectContaining({
      where:{participantId_roundId_holeId:{participantId:"player",roundId:"round",holeId:"hole"}},
      update:expect.objectContaining({points:3,netStrokes:3}),
    }))
  })
  it("verweigert ein Loch von einem fremden Platz",async()=>{
    mock.db.hole.findUniqueOrThrow.mockResolvedValue({courseId:"foreign"})
    await expect(saveBatchScores("comp",[{...input,holeId:"foreign"}],"","")).rejects.toThrow("Golfplatz")
    expect(mock.db.score.upsert).not.toHaveBeenCalled()
  })
  it("verweigert die Eingabe für ein fremdes Flight",async()=>{
    mock.db.match.findMany.mockResolvedValue([])
    await expect(saveBatchScores("comp",[input],"","")).rejects.toThrow("Flight")
    expect(mock.db.score.upsert).not.toHaveBeenCalled()
  })
  it("verwendet individuelle Abschläge und bewahrt manuelle Vorgabe null",async()=>{
    mock.db.participant.findUniqueOrThrow.mockResolvedValue({id:"player",competitionId:"comp",compHandicap:50,manualRoundHandicaps:[{roundId:"round",handicapValue:0,tee:{...tee,courseRating:80}}]})
    await saveBatchScores("comp",[input],"","")
    expect(mock.db.score.upsert).toHaveBeenCalledWith(expect.objectContaining({update:expect.objectContaining({points:2,netStrokes:4})}))
  })
  it("verwendet im Chapman für beide Partner denselben Lochscore", async () => {
    const round = await mock.db.round.findUniqueOrThrow()
    const player = {...await mock.db.participant.findUniqueOrThrow(), teamId: "team"}
    const partner = {...player, id: "partner"}
    mock.db.round.findUniqueOrThrow.mockResolvedValue({...round, matches: [{
      type: "CHAPMAN", holeRange: "1-2", matchPlayers: [{participant: player}, {participant: partner}],
    }]})
    mock.db.participant.findUniqueOrThrow.mockImplementation(async ({where}: {where: {id: string}}) => where.id === partner.id ? partner : player)
    mock.db.match.findMany.mockResolvedValue([{holeRange:"1-2", matchPlayers:[{participantId:"own"},{participantId:"player"},{participantId:"partner"}]}])
    await saveBatchScores("comp", [input], "", "")
    expect(mock.db.score.upsert).toHaveBeenLastCalledWith(expect.objectContaining({
      where: {participantId_roundId_holeId: {participantId: "partner", roundId: "round", holeId: "hole"}},
    }))
    mock.db.score.findFirst.mockResolvedValue({participantId: "player"})
    await saveBatchScores("comp", [{...input, participantId: "partner"}], "", "")
    expect(mock.db.score.upsert).toHaveBeenLastCalledWith(expect.objectContaining({
      where: {participantId_roundId_holeId: {participantId: "player", roundId: "round", holeId: "hole"}},
    }))
  })
})
