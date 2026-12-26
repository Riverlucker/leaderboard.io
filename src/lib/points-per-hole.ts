import { calculateStablefordPoints, getHandicapStrokesOnHole, getRoundHoleInfo, type Hole, type Tee } from "./scoring"
import { getPlayingHandicap, getPlayerTeeForRound, getSharedBallScorer, getSharedBallScorecard, parseHoleRange, readSinglesSegments, usesSharedBall } from "./matchplay"
import { computeRyderCupStatus } from "./ryder-cup-status"
import type { ProfileParticipant } from "./profile-player"

interface HoleScore {
  roundId: string
  holeId: string
  grossStrokes: number | null
  status?: string | null
}
export interface PointsPlayer extends ProfileParticipant {
  id: string
  teamId?: string | null
  compHandicap?: number | null
  scores: HoleScore[]
  manualRoundHandicaps?: {
    roundId: string
    handicapValue?: number | null
    teamHandicapValue?: number | null
    teeId?: string | null
    tee?: Tee | null
  }[]
}
interface CupMatch {
  id: string
  type: string
  holeRange?: string | null
  allowanceType?: string | null
  handicapAllowance?: number | null
  playUntilEnd?: boolean
  officialResult?: unknown
  singlesSegments?: unknown
  matchPlayers: {participantId: string; handicapAllowance?: number | null; halfStrokeAllowance?: boolean}[]
}
interface CupRound {
  id: string
  name: string
  holesPlayed: number[]
  ninePreset?: string | null
  tee?: Tee | null
  course: {holes: (Hole & {id: string})[]; tees?: (Tee & {id?: string})[]}
  matches: CupMatch[]
}
export interface PointsCup {
  shortTrackLimit?: number | null
  participants: PointsPlayer[]
  teams: {id: string; name: string; color?: string | null}[]
  rounds: CupRound[]
}
export interface PointsPerHoleEntry {
  participant: PointsPlayer
  holesPlayed: number
  nettoPoints: number
  bruttoPoints: number
  nettoAverage: number | null
  bruttoAverage: number | null
}

function isPlayed(score: HoleScore) {
  return score.status !== "NOT_PLAYED" && (score.status === "WIPED" || score.grossStrokes != null)
}

function sharedCourseHandicap(players: PointsPlayer[], round: CupRound, type: string) {
  const override = players.map(player => player.manualRoundHandicaps?.find(h => h.roundId === round.id)?.teamHandicapValue)
    .find(value => value != null)
  if (override != null) return override
  const handicaps = players.map(player => {
    const stored = getPlayingHandicap(player, round)
    const tee = getPlayerTeeForRound(player, round)
    if (!tee || player.compHandicap == null) return stored
    const par = round.course.holes.reduce((total, hole) => total + hole.par, 0)
    const unrounded = player.compHandicap * tee.slope / 113 + (tee.courseRating - par)
    return Math.round(unrounded) === stored ? unrounded : stored
  }).sort((a, b) => a - b)
  if (handicaps.length === 1) return handicaps[0]
  return Math.round(type === "CHAPMAN"
    ? handicaps[0] * .6 + handicaps[1] * .4
    : (handicaps[0] + handicaps[1]) / 2)
}

export function calculatePointsPerHole(competition: PointsCup) {
  const entries = new Map(competition.participants.map(participant => [participant.id, {
    participant, holesPlayed: 0, nettoPoints: 0, bruttoPoints: 0, nettoAverage: null, bruttoAverage: null,
  } as PointsPerHoleEntry]))
  const counted = new Set<string>()
  const diamond = competition.teams.find(team => /diamond/i.test(team.name) || team.color === "blue") ?? competition.teams[0]
  const hearts = competition.teams.find(team => /heart/i.test(team.name) || team.color === "red") ?? competition.teams[1]
  let matchesWithoutHoleScores = 0

  for (const round of competition.rounds) for (const match of round.matches) {
    const players = match.matchPlayers.flatMap(entry => {
      const player = entries.get(entry.participantId)?.participant
      return player ? [player] : []
    })
    if (!players.length || !diamond || !hearts) continue
    const holes = parseHoleRange(match.holeRange, round.holesPlayed)
    const status = computeRyderCupStatus(match, round, competition, diamond.id, hearts.id)
    const end = status.finishedOnHole
    const eligibleHoles = end == null ? holes : holes.slice(0, holes.indexOf(end) + 1)
    const eligibleIds = new Set(round.course.holes.filter(hole => eligibleHoles.includes(hole.number)).map(hole => hole.id))
    const segments = readSinglesSegments(match)
    const shared = usesSharedBall(match.type)
    const groups = shared
      ? [...new Set(players.map(player => player.teamId))].map(teamId => players.filter(player => player.teamId === teamId))
      : players.map(player => [player])
    let recorded = false

    for (const side of groups) {
      const scorer = getSharedBallScorer(side)
      if (!scorer) continue
      const scores = shared ? getSharedBallScorecard(scorer, side, round.id) : scorer.scores.filter(score => score.roundId === round.id)
      const handicap = shared ? sharedCourseHandicap(side, round, match.type) : getPlayingHandicap(scorer, round)
      for (const score of scores) {
        if (!eligibleIds.has(score.holeId) || !isPlayed(score)) continue
        const hole = round.course.holes.find(hole => hole.id === score.holeId)
        if (!hole) continue
        const adjusted = getRoundHoleInfo(round, hole.number) ?? hole
        for (const player of side) {
          if (segments.length && !segments.some(segment => segment.players.includes(player.id)
            && parseHoleRange(segment.holeRange, holes).includes(hole.number))) continue
          const key = player.id + ":" + round.id + ":" + hole.id
          if (counted.has(key)) continue
          counted.add(key)
          recorded = true
          const entry = entries.get(player.id)!
          const wiped = score.status === "WIPED"
          const strokes = getHandicapStrokesOnHole(handicap, adjusted.strokeIndex)
          entry.holesPlayed++
          entry.nettoPoints += wiped ? 0 : calculateStablefordPoints(score.grossStrokes, adjusted.par, strokes) ?? 0
          entry.bruttoPoints += wiped ? 0 : calculateStablefordPoints(score.grossStrokes, adjusted.par, 0, false) ?? 0
        }
      }
    }
    if (!recorded && match.officialResult) matchesWithoutHoleScores++
  }
  for (const entry of entries.values()) {
    if (!entry.holesPlayed) continue
    entry.nettoAverage = entry.nettoPoints / entry.holesPlayed
    entry.bruttoAverage = entry.bruttoPoints / entry.holesPlayed
  }
  return {entries: [...entries.values()], matchesWithoutHoleScores}
}

export function sortPointsPerHole(entries: PointsPerHoleEntry[], mode: "NETTO" | "BRUTTO") {
  const points = mode === "NETTO" ? "nettoPoints" : "bruttoPoints"
  return [...entries].sort((a, b) => {
    if (!a.holesPlayed || !b.holesPlayed) return b.holesPlayed - a.holesPlayed
    const difference = b[points] * a.holesPlayed - a[points] * b.holesPlayed
    return difference || b.holesPlayed - a.holesPlayed
  })
}
