import { describe, expect, it } from "vitest"
import { assertWintercupSlot, assertWintercupWindow, mergeAvailabilityWindows, simulatorHandicap, balancedWintercupDraw, commonWintercupSlots, HOURS_3, isDummyPlayer, overlaps, scheduleWintercup, viennaInput, wintercupHonor } from "@/lib/wintercup-planning"
import { WINTERCUP_COURSES, wintercupCourseForRound } from "@/lib/wintercup-courses"

const start = (value: string) => +viennaInput(`2027-${value}`)
function seeded(seed: number) {return () => {seed = (1664525 * seed + 1013904223) >>> 0;return seed / 4294967296}}

describe("Wintercup Kalender", () => {
  it("behandelt Wiener Ortszeit und lehnt ungültige Kalendertage ab", () => {
    expect(viennaInput("2027-01-10T10:00").toISOString()).toBe("2027-01-10T09:00:00.000Z")
    expect(() => viennaInput("2027-02-30T10:00")).toThrow()
    expect(() => viennaInput("2027-01-10T24:00")).toThrow()
  })
  it("prüft vollständige Termine, Sperrgrenzen und die Zwischenrunde", () => {
    expect(() => assertWintercupSlot(viennaInput("2027-01-09T23:00"))).toThrow()
    expect(() => assertWintercupSlot(viennaInput("2027-02-24T20:00"))).not.toThrow()
    expect(() => assertWintercupSlot(viennaInput("2027-02-24T21:30"))).toThrow()
    expect(() => assertWintercupSlot(viennaInput("2027-02-25T10:00"))).toThrow()
    expect(() => assertWintercupSlot(viennaInput("2027-02-28T14:30"), "Zwischenrunde")).toThrow()
    expect(() => assertWintercupSlot(viennaInput("2027-02-28T15:00"), "Zwischenrunde")).not.toThrow()
    expect(() => assertWintercupSlot(viennaInput("2027-03-06T15:00"), "Halbfinale")).toThrow()
  })
  it("belegt drei Stunden, angrenzende Termine bleiben frei", () => {
    const booked = start("01-10T10:00")
    expect(() => assertWintercupSlot(new Date(start("01-10T12:30")), "Vorrunde 1", [booked])).toThrow()
    expect(() => assertWintercupSlot(new Date(start("01-10T13:00")), "Vorrunde 1", [booked])).not.toThrow()
  })
})

describe("Verfügbarkeitsblöcke", () => {
  it("erlaubt 09–14 als einen Block und plant passende dreistündige Fenster darin", () => {
    const window = {start: start("01-10T09:00"), end: start("01-10T14:00")}
    expect(() => assertWintercupWindow(new Date(window.start), new Date(window.end))).not.toThrow()
    const slots = commonWintercupSlots(["a", "b"], {a: [window], b: [{start: start("01-10T10:00"), end: start("01-10T15:00")}]})
    expect(slots).toEqual([start("01-10T10:00"), start("01-10T10:30"), start("01-10T11:00")])
  })
  it("begrenzt alle Matchstarts auf 09–20 Uhr und das Ende auf 23 Uhr", () => {
    expect(() => assertWintercupSlot(viennaInput("2027-01-10T08:30"))).toThrow()
    expect(() => assertWintercupSlot(viennaInput("2027-01-10T09:00"))).not.toThrow()
    expect(() => assertWintercupSlot(viennaInput("2027-01-10T20:00"))).not.toThrow()
    expect(() => assertWintercupSlot(viennaInput("2027-01-10T20:30"))).toThrow()
    expect(() => assertWintercupWindow(viennaInput("2027-01-10T09:00"), viennaInput("2027-01-10T11:30"))).toThrow()
  })
  it("prüft Kollisionen im gesamten Block, auch nach den ersten drei Stunden", () => {
    expect(() => assertWintercupWindow(viennaInput("2027-01-10T09:00"), viennaInput("2027-01-10T16:00"), "Vorrunde 1", [start("01-10T14:00")])).toThrow()
    expect(mergeAvailabilityWindows([{start: 1, end: 5}, {start: 3, end: 8}, {start: 10, end: 12}])).toEqual([{start: 1, end: 8}, {start: 10, end: 12}])
  })
})
it("berechnet die angeforderten Simulator-Handicaps exakt und ordnet die Plätze wiederholt zu", () => {
  expect([0, 5, 10, 20, 30].map(simulatorHandicap)).toEqual([-1, 3, 7, 14, 22])
  for (const [i, stage] of ["Zwischenrunde", "Viertelfinale", "Halbfinale", "Finale"].entries()) expect(wintercupCourseForRound(stage)).toBe(WINTERCUP_COURSES[i])
  expect(WINTERCUP_COURSES.map(c => [c.yellow, c.red])).toEqual([[5582, 4807], [5533, 4780], [5670, 4587], [5830, 4861]])
})
it("rundet Simulator-Handicaps kaufmännisch, auch bei negativen halben Schlägen", () => {
  expect(simulatorHandicap(2)).toBe(1)
  expect(simulatorHandicap(-2)).toBe(-3)
  expect(simulatorHandicap(1.5)).toBe(0)
  expect(Object.is(simulatorHandicap(1), -0)).toBe(false)
})

describe("Auslosung", () => {
  for (const n of [9, 12, 15, 18, 21, 24]) it(`${n} Spieler: vier Runden und keine wiederholten Gegner`, () => {
    const players = Array.from({length: n}, (_, i) => ({id: `p${i}`, handicap: i * 1.5}))
    const rounds = balancedWintercupDraw(players, seeded(n))
    expect(rounds).toHaveLength(4)
    for (const r of rounds) {expect(r).toHaveLength(n / 3);expect(new Set(r.flat()).size).toBe(n)}
    for (const p of players) {
      const flights = rounds.flat().filter(g => g.includes(p.id))
      expect(flights).toHaveLength(4)
      const opponents = flights.flat().filter(id => id !== p.id)
      expect(new Set(opponents).size).toBe(8)
    }
  })
  it("lehnt nicht spielbare Teilnehmerzahlen ab", () => {
    expect(() => balancedWintercupDraw(Array.from({length: 23}, (_, i) => ({id: `${i}`, handicap: i})))).toThrow("durch drei")
  })
})

describe("Terminoptimierung", () => {
  it("findet versetzte gemeinsame Termine in zusammenhängenden Fenstern", () => {
    const ten = start("01-10T10:00"), eleven = start("01-10T11:00")
    expect(commonWintercupSlots(["a", "b", "c"], {a: [ten, ten + HOURS_3], b: [eleven], c: [eleven]})).toEqual([eleven])
    expect(commonWintercupSlots(["a", "b"], {a: [ten], b: [eleven]})).toEqual([])
  })
  it("reserviert den einzigen Termin der eingeschränkten Partie und lässt die flexible ausweichen", () => {
    const a = start("01-10T10:00"), b = start("01-11T10:00")
    const availability = {p1: [a, b], p2: [a, b], p3: [a, b], p4: [a], p5: [a], p6: [a]}
    const result = scheduleWintercup([{id: "flex", players: ["p1", "p2", "p3"]}, {id: "fixed", players: ["p4", "p5", "p6"]}], availability)
    expect(result.unscheduled).toEqual([])
    expect(result.assignments).toContainEqual({id: "fixed", startsAt: a})
    expect(result.assignments).toContainEqual({id: "flex", startsAt: b})
  })
  it("verhindert globale Überschneidungen und meldet fehlende Schnittmengen", () => {
    const a = start("01-10T10:00"), b = a + 1800000
    const result = scheduleWintercup([{id: "a", players: ["p1"]}, {id: "b", players: ["p2"]}, {id: "none", players: ["missing"]}], {p1: [a], p2: [b]})
    expect(result.assignments).toHaveLength(1)
    expect(result.unscheduled).toHaveLength(2)
    expect(scheduleWintercup([{id: "a", players: ["p1"]}], {p1: [a]}, [a]).assignments).toHaveLength(0)
    expect(overlaps(a, a + HOURS_3)).toBe(false)
  })
})
it("erkennt Platzhalter auch mit einem verknüpften Dummy-Benutzer und vergibt Ehrungen per Benutzer-ID", () => {
  expect(isDummyPlayer({dummyName: "Player 12", user: {name: "Player 12"}})).toBe(true)
  expect(isDummyPlayer({dummyName: null, user: {name: "Christoph Strehl"}})).toBe(false)
  expect(wintercupHonor("cmqzkhv39001gazs4ayurlxum")?.label).toBe("Sieger Wintercup 25/26")
  expect(wintercupHonor("a-different-user")).toBeUndefined()
})
