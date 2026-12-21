import { describe, expect, it } from "vitest"
import { computeRyderCupStatus, calculateRyderCupPoints } from "@/app/components/RyderCupBoard"

const holes=Array.from({length:18},(_,i)=>({id:`h${i+1}`,number:i+1,par:4,strokeIndex:i+1}))
const round={id:"r",name:"Finale",holesPlayed:holes.map(h=>h.number),course:{holes,tees:[]}}
function fixture(a:number[],b:number[],overrides={}) {
  const players=[{id:"a",teamId:"diamonds",compHandicap:0,manualRoundHandicaps:[{roundId:"r",handicapValue:0}],scores:a.map((grossStrokes,i)=>({roundId:"r",holeId:holes[i].id,grossStrokes}))},
    {id:"b",teamId:"hearts",compHandicap:0,manualRoundHandicaps:[{roundId:"r",handicapValue:0}],scores:b.map((grossStrokes,i)=>({roundId:"r",holeId:holes[i].id,grossStrokes}))}]
  const match={id:"m",type:"SINGLES",allowanceType:"75%",matchPlayers:[{participantId:"a"},{participantId:"b"}],...overrides}
  return {players,match,competition:{participants:players,teams:[{id:"diamonds",name:"Diamonds"},{id:"hearts",name:"Hearts"}],rounds:[{...round,matches:[match]}]}}
}

describe("Ryder-Cup-Matchabschluss",()=>{
  it("erkennt das vorzeitige 10&8 und wertet spätere Eingaben nicht weiter",()=>{
    const {match,competition}=fixture(Array(18).fill(3),Array(18).fill(4))
    expect(computeRyderCupStatus(match,round,competition,"diamonds","hearts")).toMatchObject({isFinished:true,holesPlayed:10,lead:10,statusText:"10&8"})
  })
  it("respektiert das Weiterspielen bis zum Ende",()=>{
    const {match,competition}=fixture(Array(10).fill(3),Array(10).fill(4),{playUntilEnd:true})
    expect(computeRyderCupStatus(match,round,competition,"diamonds","hearts").isFinished).toBe(false)
  })
  it("beendet ein Match nicht bei einer einzelnen Eingabe am letzten Loch",()=>{
    const {match,competition,players}=fixture([],[])
    players[0].scores=[{roundId:"r",holeId:"h18",grossStrokes:3}]
    players[1].scores=[{roundId:"r",holeId:"h18",grossStrokes:4}]
    expect(computeRyderCupStatus(match,round,competition,"diamonds","hearts")).toMatchObject({isFinished:false,holesPlayed:1})
  })
  it("berücksichtigt manuelle Matchvorgaben im Teamstand",()=>{
    const {match,competition,players}=fixture([4],[4],{handicapAllowance:18})
    players[1].compHandicap=18
    players[1].manualRoundHandicaps[0].handicapValue=18
    expect(computeRyderCupStatus(match,round,competition,"diamonds","hearts")).toMatchObject({lead:-1,team2Allowance:[18]})
  })
  it("teilt ein halbes Match in Viertelpunkte für Team und MVP",()=>{
    const {competition}=fixture(Array(18).fill(4),Array(18).fill(4),{weight:.5})
    const result=calculateRyderCupPoints(competition)
    expect(result.diamondPoints).toBe(.25)
    expect(result.heartsPoints).toBe(.25)
    expect(result.sortedMvp.map(p=>p.points)).toEqual([.25,.25])
  })
  it("wertet gemeldete Chapman-Endstände samt halber Vorgabe ohne Lochscores",()=>{
    const { players } = fixture([],[])
    const match = {
      id: "chapman", type: "CHAPMAN", weight: 1, holeRange: "1-9",
      matchPlayers: ["a", "a2", "b", "b2"].map(participantId => ({ participantId })),
      officialResult: { winnerTeamId: "hearts", margin: 4, holesRemaining: 3, receivingTeamId: "diamonds", strokes: 2.5 },
    }
    const chapmanRound = { ...round, holesPlayed: holes.slice(0, 9).map(h => h.number), matches: [match] }
    const competition = {
      participants: [players[0], { ...players[0], id: "a2" }, players[1], { ...players[1], id: "b2" }],
      teams: [{ id: "diamonds", name: "Diamond" }, { id: "hearts", name: "Hearts" }],
      rounds: [chapmanRound],
    }
    expect(computeRyderCupStatus(match, chapmanRound, competition, "diamonds", "hearts")).toMatchObject({
      isFinished: true, holesPlayed: 6, statusText: "4&3", lead: -4, team1Allowance: [2.5, 2.5], team2Allowance: [0, 0],
    })
    expect(calculateRyderCupPoints(competition)).toMatchObject({ diamondPoints: 0, heartsPoints: 1 })
  })
  it("verteilt 1½ Chapman-Schläge auf die beiden schwersten Löcher und entscheidet Gleichstand brutto",()=>{
    const {players}=fixture([5,5],[5,5])
    const match={id:"m",type:"CHAPMAN",holeRange:"1-9",matchPlayers:[
      {participantId:"a"},{participantId:"aa"},{participantId:"b",handicapAllowance:1,halfStrokeAllowance:true},
      {participantId:"bb",handicapAllowance:1,halfStrokeAllowance:true},
    ]}
    const competition={participants:[...players,{...players[0],id:"aa",scores:[]},{...players[1],id:"bb",scores:[]}]}
    expect(computeRyderCupStatus(match,round,competition,"diamonds","hearts")).toMatchObject({
      holesPlayed:2,lead:-2,team2Allowance:[1.5,1.5],
    })
  })
  it("wertet einen Einzelspieler gegen einen klassischen Vierer als ein Match",()=>{
    const {players}=fixture([4],[4])
    const match={id:"m",type:"FOURSOMES",holeRange:"1-9",matchPlayers:[
      {participantId:"a",handicapAllowance:0},{participantId:"b",handicapAllowance:5},{participantId:"bb",handicapAllowance:5},
    ]}
    const competition={participants:[...players,{...players[1],id:"bb",scores:[]}]}
    const result=computeRyderCupStatus(match,round,competition,"diamonds","hearts")
    expect(result).toMatchObject({holesPlayed:1,lead:-1,isTeamMatchplay:true})
    expect(result.team1Players).toHaveLength(1)
    expect(result.team2Players).toHaveLength(2)
  })
  it("wertet beim Gegnerwechsel nur den für das Loch eingeteilten Gegner", () => {
    const {players} = fixture(Array(18).fill(5), Array(18).fill(4))
    players[1].scores = players[1].scores.map(score => ({...score, grossStrokes: 5}))
    const back = {...players[1], id: "back", scores: Array(18).fill(0).map((_, i) => ({
      roundId: round.id, holeId: holes[i].id, grossStrokes: i < 9 ? 3 : 6,
    }))}
    const match = {
      id: "split", type: "SINGLES", holeRange: "1-18", weight: 1, playUntilEnd: true,
      matchPlayers: [{participantId: "a"}, {participantId: "back"}, {participantId: "b"}],
      singlesSegments: [
        {holeRange: "1-9", players: ["a", "b"], allowances: [1, 0]},
        {holeRange: "10-18", players: ["a", "back"], allowances: [0, 0]},
      ],
    }
    const competition = {
      participants: [...players, back], teams: [{id: "diamonds", name: "Diamond"}, {id: "hearts", name: "Hearts"}],
      rounds: [{...round, matches: [match]}],
    }
    const result = computeRyderCupStatus(match, round, competition, "diamonds", "hearts")
    expect(result).toMatchObject({isFinished: true, isTeamMatchplay: false, holesPlayed: 18, lead: 10})
    expect(result.team2Players.map((player: {id: string}) => player.id)).toEqual(["b", "back"])
    expect(calculateRyderCupPoints(competition)).toMatchObject({diamondPoints: 1, heartsPoints: 0})
  })
  it("führt beide Wulfs im TRRC-MVP zusammen und zählt die gemeinsame Partie einmal", () => {
    const {players} = fixture([], [])
    const enzo = {...players[0], scores: Array(18).fill(0).map((_, i) => ({roundId: round.id, holeId: holes[i].id, grossStrokes: 5}))}
    const lennox = {...players[1], user: {name: "Lennox Wulf"}, scores: enzo.scores.map(score => ({...score, grossStrokes: 4}))}
    const oliver = {...lennox, id: "c", user: {name: "Oliver Wulf"}}
    const match = {
      id: "split", type: "SINGLES", holeRange: "1-18", weight: 1, playUntilEnd: true,
      matchPlayers: [{participantId: "a"}, {participantId: "b"}, {participantId: "c"}],
      singlesSegments: [
        {holeRange: "1-9", players: ["a", "b"], allowances: [0, 0]},
        {holeRange: "10-18", players: ["a", "c"], allowances: [0, 0]},
      ],
    }
    const result = calculateRyderCupPoints({
      uniqueSlug: "TRRC26",
      participants: [enzo, lennox, oliver],
      teams: [{id: "diamonds", name: "Diamond"}, {id: "hearts", name: "Hearts"}],
      rounds: [{...round, matches: [match]}],
    })
    expect(result.heartsPoints).toBe(1)
    expect(result.sortedMvp).toHaveLength(2)
    expect(result.sortedMvp[0]).toMatchObject({partners: [{id: "b"}, {id: "c"}], points: 1, wins: 1, matches: 1})
    expect(result.sortedDonuts).toHaveLength(3)
  })
})
