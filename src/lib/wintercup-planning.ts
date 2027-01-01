export const WINTERCUP_SLUG = "wintercup-26-27"
export const HOURS_3 = 3 * 60 * 60 * 1000
export type AvailabilityWindow = {start: number; end: number}
export function mergeAvailabilityWindows(windows: AvailabilityWindow[]) {
  const merged: AvailabilityWindow[] = []
  for (const window of [...windows].sort((a, b) => a.start - b.start)) {
    const last = merged.at(-1)
    if (last && window.start <= last.end) last.end = Math.max(last.end, window.end)
    else merged.push({...window})
  }
  return merged
}
export function simulatorHandicap(handicap: number) {
  const raw = (handicap + 4) * 0.75 - 4
  const magnitude = Math.round(Math.abs(raw))
  return magnitude === 0 ? 0 : Math.sign(raw) * magnitude
}
export function assertWintercupWindow(start: Date, end: Date, roundName = "Vorrunde 1", booked: number[] = []) {
  const s = +start, e = +end
  const period = WINTERCUP_PERIODS.find(p => p.roundName === roundName)
  if (!period || !Number.isFinite(s) || !Number.isFinite(e) || e - s < HOURS_3) throw new Error("Ein Verfügbarkeitsblock muss mindestens drei Stunden umfassen.")
  const localStart = new Date(s + 3600000).toISOString(), localEnd = new Date(e + 3600000).toISOString()
  if (localStart.slice(0, 10) !== localEnd.slice(0, 10) || localStart.slice(11, 19) < "09:00:00" || localEnd.slice(11, 19) > "23:00:00") throw new Error("Spielzeit täglich 09:00–23:00 Uhr; letzter Matchstart 20:00 Uhr.")
  if (s < +new Date(`${period.startDate}T00:00:00+01:00`) || e > +new Date(`${period.endDate}T23:59:59.999+01:00`)) throw new Error("Der vollständige Block muss im Spielzeitraum liegen.")
  if (s < +BLACKOUT_END && e > +BLACKOUT_START) throw new Error("Gesperrt: 25.02., 00:00 bis 28.02., 15:00 Uhr (Wien).")
  if (booked.some(b => s < b + HOURS_3 && b < e)) throw new Error("Dieser Zeitraum ist bereits durch eine 3-Stunden-Partie belegt.")
}
export const REGISTRATION_END = new Date("2027-01-08T00:00:00+01:00")
export const AVAILABILITY_END = new Date("2027-01-10T00:00:00+01:00")
export const PRELIM_START = new Date("2027-01-10T00:00:00+01:00")
export const PRELIM_END = new Date("2027-02-28T00:00:00+01:00")
export const BLACKOUT_START = new Date("2027-02-25T00:00:00+01:00")
export const BLACKOUT_END = new Date("2027-02-28T15:00:00+01:00")
export const WINTERCUP_PERIODS = [
  ...[1, 2, 3, 4].map(n => ({roundName: `Vorrunde ${n}`, startDate: "2027-01-10", endDate: "2027-02-27"})),
  {roundName: "Zwischenrunde", startDate: "2027-02-28", endDate: "2027-03-03"},
  {roundName: "Viertelfinale", startDate: "2027-03-04", endDate: "2027-03-06"},
  {roundName: "Halbfinale", startDate: "2027-03-07", endDate: "2027-03-07"},
  {roundName: "Finale", startDate: "2027-03-07", endDate: "2027-03-07"},
]
export function isDummyPlayer(p: {dummyName?: string | null; user?: {name?: string | null} | null}) {
  return /^Player \d+$/i.test(p.dummyName || p.user?.name || "")
}
export function overlaps(a: number, b: number, duration = HOURS_3) { return a < b + duration && b < a + duration }
export function viennaInput(value: string) {
  // All tournament dates precede the March daylight-saving switch.
  if (!/^2027-\d\d-\d\dT\d\d:\d\d$/.test(value)) throw new Error("Ungültiger Termin.")
  const date = new Date(`${value}:00+01:00`)
  if (!Number.isFinite(date.getTime()) || new Date(date.getTime() + 3600000).toISOString().slice(0, 16) !== value) throw new Error("Ungültiger Termin.")
  return date
}
export function assertWintercupSlot(start: Date, roundName = "Vorrunde 1", booked: number[] = []) {
  assertWintercupWindow(start, new Date(+start + HOURS_3), roundName, booked)
}
export function wintercupHonor(userId?: string | null) {
  const awards: Record<string, {color: string; label: string}> = {
    cmqzkhv39001gazs4ayurlxum: {color: "#d79b00", label: "Sieger Wintercup 25/26"},
    cmth12k1s0002az2sfe9o12op: {color: "#8492a6", label: "Finalist Wintercup 25/26"},
    cmux1klug000oazz06qxszjgc: {color: "#7c3f1d", label: "Halbfinalist Wintercup 25/26"},
    cmux1km7f000razz0u57vfnzm: {color: "#7c3f1d", label: "Halbfinalist Wintercup 25/26"},
  }
  return userId ? awards[userId] : undefined
}

type DrawPlayer = {id: string; handicap: number}
const shuffled = <T>(list: T[], random: () => number) => {
  const result = [...list]
  for (let i = result.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [result[i], result[j]] = [result[j], result[i]] }
  return result
}
/** Four appearances, eight distinct opponents; choose the fairest of multiple valid draws. */
export function balancedWintercupDraw(players: DrawPlayer[], random = Math.random): string[][][] {
  if (players.length < 9 || players.length > 24 || players.length % 3 || new Set(players.map(p => p.id)).size !== players.length) throw new Error("Für vier Dreier-Runden werden 9 bis 24 Spieler benötigt; die Anzahl muss durch drei teilbar sein.")
  const pairKey = (a: string, b: string) => [a, b].sort().join("|")
  const average = players.reduce((s, p) => s + p.handicap, 0) / players.length
  const hcp = new Map(players.map(p => [p.id, p.handicap]))
  let best: string[][][] | null = null, bestCost = Infinity
  for (let attempt = 0; attempt < 160; attempt++) {
    const used = new Set<string>(), rounds: string[][][] = []
    let nodes = 0
    for (let r = 0; r < 4; r++) {
      const groups: string[][] = []
      const fill = (remaining: string[]): boolean => {
        if (!remaining.length) return true
        if (++nodes > 12000) return false
        const [a, ...rest] = remaining
        for (let i = 0; i < rest.length - 1; i++) for (let j = i + 1; j < rest.length; j++) {
          const b = rest[i], c = rest[j], keys = [pairKey(a, b), pairKey(a, c), pairKey(b, c)]
          if (keys.some(k => used.has(k))) continue
          keys.forEach(k => used.add(k)); groups.push([a, b, c])
          if (fill(rest.filter((_, n) => n !== i && n !== j))) return true
          groups.pop(); keys.forEach(k => used.delete(k))
        }
        return false
      }
      if (!fill(shuffled(players.map(p => p.id), random))) break
      rounds.push(groups)
    }
    if (rounds.length !== 4) continue
    let cost = 0
    for (const player of players) {
      const opponents = rounds.flat().filter(g => g.includes(player.id)).flat().filter(id => id !== player.id).map(id => hcp.get(id)!)
      const target = (average * players.length - player.handicap) / (players.length - 1)
      cost += (opponents.reduce((a, b) => a + b, 0) / 8 - target) ** 2
      // Avoid four flights consisting only of one handicap band.
      for (const threshold of [average - 5, average + 5]) {
        const expected = players.filter(p => p.id !== player.id && p.handicap < threshold).length * 8 / (players.length - 1)
        cost += (opponents.filter(h => h < threshold).length - expected) ** 2 * 0.4
      }
    }
    if (cost < bestCost) { best = rounds; bestCost = cost }
  }
  if (!best) throw new Error("Keine wiederholungsfreie Auslosung gefunden. Bitte erneut versuchen.")
  return best
}

export type PlanningMatch = {id: string; players: string[]}
/** Shared three-hour windows, including staggered starts within overlapping proposals. */
export function commonWintercupSlots(players: string[], availability: Record<string, (number | AvailabilityWindow)[]>) {
  if (!players.length) return []
  const windows = Object.fromEntries(players.map(id => {
    const merged: {start: number; end: number}[] = []
    for (const {start, end} of (availability[id] || []).map(w => typeof w === "number" ? {start: w, end: w + HOURS_3} : w).sort((a, b) => a.start - b.start)) {
      const last = merged.at(-1)
      if (last && start <= last.end) last.end = Math.max(last.end, end)
      else merged.push({start, end})
    }
    return [id, merged]
  }))
  const slots = new Set<number>()
  for (const window of windows[players[0]]) {
    for (let candidate = window.start; candidate + HOURS_3 <= window.end; candidate += 1800000) {
      if (players.every(id => windows[id].some(w => w.start <= candidate && w.end >= candidate + HOURS_3))) slots.add(candidate)
    }
  }
  return [...slots].sort((a, b) => a - b)
}
/** Bounded maximum-cardinality search; retain best feasible solution when the budget is reached. */
export function scheduleWintercup(matches: PlanningMatch[], availability: Record<string, (number | AvailabilityWindow)[]>, booked: number[] = [], budget = 12000) {
  const candidates = matches.map(m => ({...m, slots: commonWintercupSlots(m.players, availability).filter(s => !booked.some(b => overlaps(s, b)))}))
  let best: {id: string; startsAt: number}[] = [], nodes = 0, exhausted = false
  const deadline = Date.now() + 750
  const lowerBound = (values: number[], target: number) => {
    let low = 0, high = values.length
    while (low < high) {const mid = (low + high) >>> 1;if (values[mid] < target) low = mid + 1;else high = mid}
    return low
  }
  // Start with a complete greedy solution, so even a bounded search retains a useful plan.
  for (const match of [...candidates].sort((a, b) => a.slots.length - b.slots.length)) {
    const slot = match.slots.find(s => !best.some(c => overlaps(s, c.startsAt)))
    if (slot !== undefined) best.push({id: match.id, startsAt: slot})
  }
  const visit = (remaining: typeof candidates, chosen: typeof best) => {
    if (chosen.length > best.length) best = [...chosen]
    if (!remaining.length || chosen.length + remaining.length <= best.length) return
    if (++nodes > budget || Date.now() > deadline) { exhausted = true; return }
    const viable = remaining.map(m => ({...m, slots: m.slots.filter(s => !chosen.some(c => overlaps(s, c.startsAt)))})).sort((a, b) => a.slots.length - b.slots.length)
    const [next, ...rest] = viable
    const ranked = next.slots.map(s => ({s, impact: rest.reduce((n, m) => n + lowerBound(m.slots, s + HOURS_3) - lowerBound(m.slots, s - HOURS_3 + 1), 0)})).sort((a, b) => a.impact - b.impact || a.s - b.s)
    for (const {s} of ranked) {
      visit(rest, [...chosen, {id: next.id, startsAt: s}])
      if (best.length === candidates.length || exhausted) break
    }
    if (!exhausted) visit(rest, chosen)
  }
  visit(candidates, [])
  return {assignments: best, unscheduled: matches.filter(m => !best.some(b => b.id === m.id)).map(m => m.id), searchLimited: exhausted}
}
