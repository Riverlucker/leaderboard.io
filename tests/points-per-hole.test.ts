import {describe, expect, it} from "vitest"
import {calculatePointsPerHole, sortPointsPerHole, type PointsCup, type PointsPlayer} from "@/lib/points-per-hole"

const holes = Array.from({length: 18}, (_, i) => ({id: "h" + (i + 1), number: i + 1, par: 4, strokeIndex: i + 1}))
const tee = {name: "Yellow", slope: 113, courseRating: 72}
const makePlayer = (id: string, teamId: string, handicap: number, gross: (number | null)[]): PointsPlayer => ({
  id, teamId, compHandicap: handicap, dummyName: id,
  scores: gross.map((grossStrokes, i) => ({roundId: "r", holeId: holes[i].id, grossStrokes})),
})
function cup(players: PointsPlayer[], type = "SINGLES", overrides = {}): PointsCup {
  return {
    participants: players,
    teams: [{id: "d", name: "Diamond"}, {id: "h", name: "Hearts"}],
    rounds: [{
      id: "r", name: "Round", tee, holesPlayed: holes.map(h => h.number), course: {holes, tees: [tee]},
      matches: [{id: "m", type, holeRange: "1-18", matchPlayers: players.map(p => ({participantId: p.id, handicapAllowance: 0})), ...overrides}],
    }],
  }
}

describe("Punkte pro tatsächlich gespieltem Loch", () => {
  it("stoppt mit dem Match auf Loch 15 und nutzt für Netto die volle Platzvorgabe", () => {
    const gross = Array(11).fill(4).concat(Array(4).fill(3), Array(3).fill(1))
    const result = calculatePointsPerHole(cup([makePlayer("a", "d", 18, gross), makePlayer("b", "h", 0, Array(18).fill(4))]))
    expect(result.entries[0]).toMatchObject({holesPlayed: 15, bruttoPoints: 34, nettoPoints: 49, nettoAverage: 49 / 15})
    expect(result.entries[1].holesPlayed).toBe(15)
  })

  it("zählt gestrichene Löcher mit null und überspringt fehlende und nicht gespielte Löcher", () => {
    const player = makePlayer("a", "d", 0, [0, null, null, 4])
    player.scores[0].status = "WIPED"
    player.scores[1].status = "NOT_PLAYED"
    const result = calculatePointsPerHole(cup([player, makePlayer("b", "h", 0, [4, 4, 4, 4])]))
    expect(result.entries[0]).toMatchObject({holesPlayed: 2, nettoPoints: 2, bruttoPoints: 2, nettoAverage: 1})
  })

  it("schreibt den Chapman-Team-Score beiden Partnern einmal mit gemeinsamer 60/40-Vorgabe gut", () => {
    const players = [makePlayer("a1", "d", 0, [4]), makePlayer("a2", "d", 18, Array(9).fill(4)),
      makePlayer("b1", "h", 0, Array(9).fill(4)), makePlayer("b2", "h", 0, [])]
    const competition = cup(players, "CHAPMAN", {holeRange: "1-9"})
    competition.rounds[0].holesPlayed = holes.slice(0, 9).map(h => h.number)
    const result = calculatePointsPerHole(competition)
    expect(result.entries[0]).toMatchObject({holesPlayed: 9, bruttoPoints: 18, nettoPoints: 25})
    expect(result.entries[1]).toMatchObject({holesPlayed: 9, bruttoPoints: 18, nettoPoints: 25})
    expect(result.entries[2].nettoPoints).toBe(18)
    expect(result.entries[3].holesPlayed).toBe(9)
  })

  it("beachtet beim Gegnerwechsel die Lochbereiche der beiden Wulfs", () => {
    const players = [makePlayer("a", "d", 0, Array(18).fill(4)),
      makePlayer("b", "h", 0, Array(18).fill(4)), makePlayer("c", "h", 0, Array(18).fill(4))]
    const result = calculatePointsPerHole(cup(players, "SINGLES", {singlesSegments: [
      {holeRange: "1-9", players: ["a", "b"], allowances: [0, 0]},
      {holeRange: "10-18", players: ["a", "c"], allowances: [0, 0]},
    ]}))
    expect(result.entries.map(entry => entry.holesPlayed)).toEqual([18, 9, 9])
  })

  it("erfindet bei einem gemeldeten Endstand keine Lochscores", () => {
    const result = calculatePointsPerHole(cup([makePlayer("a", "d", 0, []), makePlayer("b", "h", 0, [])], "CHAPMAN", {
      holeRange: "1-9", officialResult: {winnerTeamId: "d", receivingTeamId: "h", strokes: 2.5, margin: 5, holesRemaining: 3},
    }))
    expect(result.matchesWithoutHoleScores).toBe(1)
    expect(result.entries[0]).toMatchObject({holesPlayed: 0, nettoAverage: null})
  })

  it("sortiert ungerundete Durchschnitte und bei Gleichstand die Lochzahl absteigend", () => {
    const {entries} = calculatePointsPerHole(cup([
      makePlayer("one", "d", 0, [4]), makePlayer("two", "h", 0, [4, 4]),
    ]))
    expect(sortPointsPerHole(entries, "NETTO").map(entry => entry.participant.id)).toEqual(["two", "one"])
    expect(sortPointsPerHole(entries, "BRUTTO").map(entry => entry.participant.id)).toEqual(["two", "one"])
  })
})
