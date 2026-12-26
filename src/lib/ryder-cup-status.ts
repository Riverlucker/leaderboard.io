import {formatOfficialRyderCupResult, readOfficialRyderCupResult} from "./cup-scoring"
import {
  getPlayingHandicap,
  getStoredMatchPlayerAllowance,
  getSharedBallScorer,
  getSharedBallScorecard,
  usesSharedBall,
  readSinglesSegments,
  getSinglesSegmentStrokes,
  getMatchAllowance,
  getMatchHoleStrokesMap,
  parseHoleRange,
  parseAllowancePercentage
} from "./matchplay"
import type {ProfileParticipant} from "./profile-player"
import type {Hole, Tee} from "./scoring"

interface MatchScore {
  roundId: string
  holeId: string
  grossStrokes: number | null
  status?: string | null
  hole?: {number: number} | null
}
type RyderPlayer = Parameters<typeof getPlayingHandicap>[0] & ProfileParticipant & {
  id: string
  teamId?: string | null
  scores?: MatchScore[]
}
interface RyderMatch {
  type: string
  allowanceType?: string | null
  handicapAllowance?: number | null
  playUntilEnd?: boolean
  holeRange?: string | null
  officialResult?: unknown
  singlesSegments?: unknown
  matchPlayers: {participantId: string; handicapAllowance?: number | null; halfStrokeAllowance?: boolean}[]
}
interface RyderRound {
  id: string
  holesPlayed?: number[]
  ninePreset?: string | null
  tee?: Tee | null
  course?: {holes: (Hole & {id: string})[]; tees?: (Tee & {id?: string})[]} | null
}

export function computeRyderCupStatus(match: RyderMatch, round: RyderRound, competition: {participants: RyderPlayer[]; shortTrackLimit?: number | null}, diamondTeamId: string, heartsTeamId: string) {
  const isFoursomes = match.type === "FOURSOMES"
  const sharedBall = usesSharedBall(match.type)
  const isTeamMatchplay = isFoursomes || match.type === 'TEAM_MATCHPLAY' || match.type === 'CHAPMAN' || (match.matchPlayers && match.matchPlayers.length === 4)

  const getPlayerMPAllowance = (pId: string, defVal: number) => {
    const mp = match.matchPlayers?.find(x => x.participantId === pId)
    return getStoredMatchPlayerAllowance(mp) ?? defVal
  }

  if (isTeamMatchplay) {
    const pIds = match.matchPlayers.map(mp => mp.participantId)
    const players = pIds.map(id => competition.participants.find(p => p.id === id)).filter((p): p is RyderPlayer => p != null)

    let t1Players = players.filter(p => p.teamId === diamondTeamId)
    let t2Players = players.filter(p => p.teamId === heartsTeamId)
    const soloFoursomes = isFoursomes && players.length === 3 && t1Players.length >= 1 && t2Players.length >= 1
    if (players.length < 4 && !soloFoursomes) {
      return {
        statusText: "Setup Pending",
        holesPlayed: 0,
        totalHoles: 18,
        lead: 0,
        isFinished: false,
        isTeamMatchplay: true,
        team1Players: [],
        team2Players: [],
        team1Allowance: [0, 0],
        team2Allowance: [0, 0],
        decidedInfo: null,
        finishedOnHole: null,
      }
    }

    if (!soloFoursomes && (t1Players.length !== 2 || t2Players.length !== 2)) {
      t1Players = [players[0], players[1]]
      t2Players = [players[2], players[3]]
    }

    const hcp1_1 = getPlayingHandicap(t1Players[0], round)
    const hcp1_2 = getPlayingHandicap(t1Players[1] ?? t1Players[0], round)
    const hcp2_1 = getPlayingHandicap(t2Players[0], round)
    const hcp2_2 = getPlayingHandicap(t2Players[1] ?? t2Players[0], round)

    const minPH = Math.min(hcp1_1, hcp1_2, hcp2_1, hcp2_2)
    const percentage = parseAllowancePercentage(match.allowanceType)

    const allow1_1 = getPlayerMPAllowance(t1Players[0].id, Math.round((hcp1_1 - minPH) * percentage))
    const allow1_2 = t1Players[1] ? getPlayerMPAllowance(t1Players[1].id, Math.round((hcp1_2 - minPH) * percentage)) : 0
    const allow2_1 = getPlayerMPAllowance(t2Players[0].id, Math.round((hcp2_1 - minPH) * percentage))
    const allow2_2 = t2Players[1] ? getPlayerMPAllowance(t2Players[1].id, Math.round((hcp2_2 - minPH) * percentage)) : 0

    const roundHoles = round.holesPlayed && round.holesPlayed.length > 0
      ? [...round.holesPlayed].sort((a: number, b: number) => a - b)
      : Array.from({ length: 18 }, (_, i) => i + 1)
    const matchHoles = parseHoleRange(match.holeRange, roundHoles)
    const official = readOfficialRyderCupResult(match.officialResult, matchHoles.length, [diamondTeamId, heartsTeamId])
    if (official) {
      const statusText = formatOfficialRyderCupResult(official)
      const diamondStrokes = official.receivingTeamId === diamondTeamId ? official.strokes : 0
      const heartsStrokes = official.receivingTeamId === heartsTeamId ? official.strokes : 0
      return {
        statusText,
        holesPlayed: matchHoles.length - official.holesRemaining,
        totalHoles: matchHoles.length,
        lead: official.winnerTeamId === diamondTeamId ? official.margin : -official.margin,
        isFinished: true,
        isTeamMatchplay: true,
        team1Players: t1Players,
        team2Players: t2Players,
        team1Allowance: [diamondStrokes, diamondStrokes],
        team2Allowance: [heartsStrokes, heartsStrokes],
        decidedInfo: statusText,
        finishedOnHole: matchHoles[matchHoles.length - official.holesRemaining - 1] ?? null,
      }
    }

    const strokesMap1_1 = getMatchHoleStrokesMap(matchHoles, round, allow1_1)
    const strokesMap1_2 = getMatchHoleStrokesMap(matchHoles, round, allow1_2)
    const strokesMap2_1 = getMatchHoleStrokesMap(matchHoles, round, allow2_1)
    const strokesMap2_2 = getMatchHoleStrokesMap(matchHoles, round, allow2_2)
    const sharedSide = (players: typeof t1Players, allowances: number[]) => {
      const scorer = getSharedBallScorer(players)
      if (!scorer) return null
      return {
        scores: getSharedBallScorecard(scorer, players, round.id),
        strokes: getMatchHoleStrokesMap(matchHoles, round, allowances[players.indexOf(scorer)] ?? 0),
      }
    }
    const shared1 = sharedBall ? sharedSide(t1Players, [allow1_1, allow1_2]) : null
    const shared2 = sharedBall ? sharedSide(t2Players, [allow2_1, allow2_2]) : null

    const getMatchHoleStrokes = (score?: MatchScore) => {
      if (!score) return null
      if (score.status === 'WIPED') return 99
      if (score.status === 'NOT_PLAYED') return null
      return score.grossStrokes
    }

    let t1Up = 0
    let t2Up = 0
    let holesPlayedCount = 0
    let decidedHole: number | null = null
    let decidedInfo: string | null = null

    const totalHoles = matchHoles.length

    for (let i = 0; i < totalHoles; i++) {
      const holeNum = matchHoles[i]
      const remainingHoles = totalHoles - (holesPlayedCount + 1)
      const hole = round.course?.holes?.find(h => h.number === holeNum)
      if (!hole) continue

      const s1_1 = t1Players[0]?.scores?.find(s => s.roundId === round.id && (s.holeId === hole.id || s.hole?.number === holeNum))
      const s1_2 = t1Players[1]?.scores?.find(s => s.roundId === round.id && (s.holeId === hole.id || s.hole?.number === holeNum))
      const s2_1 = t2Players[0]?.scores?.find(s => s.roundId === round.id && (s.holeId === hole.id || s.hole?.number === holeNum))
      const s2_2 = t2Players[1]?.scores?.find(s => s.roundId === round.id && (s.holeId === hole.id || s.hole?.number === holeNum))

      const gross1_1 = getMatchHoleStrokes(s1_1)
      const gross1_2 = getMatchHoleStrokes(s1_2)
      const gross2_1 = getMatchHoleStrokes(s2_1)
      const gross2_2 = getMatchHoleStrokes(s2_2)

      const net1_1 = gross1_1 !== null && gross1_1 !== undefined ? (gross1_1 === 99 ? 99 : gross1_1 - (strokesMap1_1[holeNum] || 0)) : 999
      const net1_2 = gross1_2 !== null && gross1_2 !== undefined ? (gross1_2 === 99 ? 99 : gross1_2 - (strokesMap1_2[holeNum] || 0)) : 999
      const net2_1 = gross2_1 !== null && gross2_1 !== undefined ? (gross2_1 === 99 ? 99 : gross2_1 - (strokesMap2_1[holeNum] || 0)) : 999
      const net2_2 = gross2_2 !== null && gross2_2 !== undefined ? (gross2_2 === 99 ? 99 : gross2_2 - (strokesMap2_2[holeNum] || 0)) : 999

      const sharedNet = (side: NonNullable<typeof shared1>) => {
        const gross = getMatchHoleStrokes(side.scores.find(score => score.holeId === hole.id))
        return gross == null ? 999 : gross === 99 ? 99 : gross - (side.strokes[holeNum] ?? 0)
      }
      const best1 = shared1 ? sharedNet(shared1) : Math.min(net1_1, net1_2)
      const best2 = shared2 ? sharedNet(shared2) : Math.min(net2_1, net2_2)

      // Only count hole if both sides have entered at least one score on this hole
      if (best1 === 999 || best2 === 999) continue

      holesPlayedCount++

      if (best1 < best2) t1Up++
      else if (best2 < best1) t2Up++

      if (competition.shortTrackLimit != null) {
        if (t1Up - t2Up > competition.shortTrackLimit) t1Up = t2Up + competition.shortTrackLimit
        if (t2Up - t1Up > competition.shortTrackLimit) t2Up = t1Up + competition.shortTrackLimit
      }
      const diff = Math.abs(t1Up - t2Up)
      if (!match.playUntilEnd && diff > remainingHoles && decidedHole === null) {
        decidedHole = holeNum
        decidedInfo = remainingHoles ? `${diff}&${remainingHoles}` : `${diff}UP`
        break
      }
    }

    const lead = t1Up - t2Up
    const isFinished = decidedHole !== null || (holesPlayedCount >= totalHoles && totalHoles > 0)

    let statusText = "A/S"
    if (lead > 0) {
      statusText = decidedInfo ? decidedInfo : `${lead}UP`
    } else if (lead < 0) {
      const absLead = Math.abs(lead)
      statusText = decidedInfo ? decidedInfo : `${absLead}UP`
    } else {
      statusText = holesPlayedCount > 0 ? "A/S" : "Not Started"
    }

    return {
      statusText,
      holesPlayed: holesPlayedCount,
      totalHoles,
      lead,
      isFinished,
      isTeamMatchplay: true,
      team1Players: t1Players,
      team2Players: t2Players,
      team1Allowance: [allow1_1, allow1_2],
      team2Allowance: [allow2_1, allow2_2],
      decidedInfo,
      finishedOnHole: decidedHole,
    }
  } else {
    // Singles
    const pIds = match.matchPlayers.map(mp => mp.participantId)
    const players = pIds.map(id => competition.participants.find(p => p.id === id)).filter((p): p is RyderPlayer => p != null)

    if (players.length < 2) {
      return {
        statusText: "Not Started",
        holesPlayed: 0,
        totalHoles: 18,
        lead: 0,
        isFinished: false,
        isTeamMatchplay: false,
        team1Players: players.filter(p => p.teamId === diamondTeamId),
        team2Players: players.filter(p => p.teamId === heartsTeamId),
        team1Allowance: [0],
        team2Allowance: [0],
        decidedInfo: null,
        finishedOnHole: null,
      }
    }

    const p1 = players.find(p => p.teamId === diamondTeamId) || players[0]
    const p2 = players.find(p => p.teamId === heartsTeamId) || players[1]
    const segments = readSinglesSegments(match)
    type Opponent = typeof p2 & {id: string}
    const opponents: Opponent[] = segments.length
      ? segments.map(segment => players.find(p => p.id === segment.players[1])).filter((p): p is RyderPlayer => p != null)
      : [p2]

    const hcp1 = getPlayingHandicap(p1, round)
    const hcp2 = getPlayingHandicap(p2, round)

    const roundHoles = round.holesPlayed && round.holesPlayed.length > 0
      ? [...round.holesPlayed].sort((a: number, b: number) => a - b)
      : Array.from({ length: 18 }, (_, i) => i + 1)
    const matchHoles = parseHoleRange(match.holeRange, roundHoles)

    const allowance = getMatchAllowance(match, hcp1, hcp2)

    let allowD = 0
    let allowH = 0
    if (hcp1 > hcp2) allowD = getPlayerMPAllowance(p1.id, allowance)
    else if (hcp2 > hcp1) allowH = getPlayerMPAllowance(p2.id, allowance)

    const strokesMapD = getMatchHoleStrokesMap(matchHoles, round, allowD)
    const strokesMapH = getMatchHoleStrokesMap(matchHoles, round, allowH)
    const segmentStrokesD = getSinglesSegmentStrokes(segments, p1.id, round)
    const segmentStrokesH = new Map(opponents.map(p => [p.id, getSinglesSegmentStrokes(segments, p.id, round)]))

    const getMatchHoleStrokes = (score?: MatchScore) => {
      if (!score) return null
      if (score.status === 'WIPED') return 99
      if (score.status === 'NOT_PLAYED') return null
      return score.grossStrokes
    }

    let dUp = 0
    let hUp = 0
    let holesPlayedCount = 0
    let decidedHole: number | null = null
    let decidedInfo: string | null = null

    const totalHoles = matchHoles.length

    for (let i = 0; i < totalHoles; i++) {
      const holeNum = matchHoles[i]
      const remainingHoles = totalHoles - (holesPlayedCount + 1)
      const hole = round.course?.holes?.find(h => h.number === holeNum)
      if (!hole) continue

      const sD = p1.scores?.find(s => s.roundId === round.id && (s.holeId === hole.id || s.hole?.number === holeNum))
      const opponent = segments.length ? opponents.find(p => segmentStrokesH.get(p.id)?.[holeNum]) : p2
      const sH = opponent?.scores?.find(s => s.roundId === round.id && (s.holeId === hole.id || s.hole?.number === holeNum))

      const grossD = getMatchHoleStrokes(sD)
      const grossH = getMatchHoleStrokes(sH)

      if (grossD === null || grossD === undefined || grossH === null || grossH === undefined) continue

      holesPlayedCount++

      const strokesD = segments.length ? segmentStrokesD[holeNum]?.strokes : strokesMapD[holeNum]
      const strokesH = segments.length ? (opponent ? segmentStrokesH.get(opponent.id)?.[holeNum]?.strokes : 0) : strokesMapH[holeNum]
      const netD = grossD === 99 ? 99 : grossD - (strokesD ?? 0)
      const netH = grossH === 99 ? 99 : grossH - (strokesH ?? 0)

      if (netD < netH) dUp++
      else if (netH < netD) hUp++

      if (competition.shortTrackLimit != null) {
        if (dUp - hUp > competition.shortTrackLimit) dUp = hUp + competition.shortTrackLimit
        if (hUp - dUp > competition.shortTrackLimit) hUp = dUp + competition.shortTrackLimit
      }
      const diff = Math.abs(dUp - hUp)
      if (!match.playUntilEnd && diff > remainingHoles && decidedHole === null) {
        decidedHole = holeNum
        decidedInfo = remainingHoles ? `${diff}&${remainingHoles}` : `${diff}UP`
        break
      }
    }

    const lead = dUp - hUp
    const isFinished = decidedHole !== null || (holesPlayedCount >= totalHoles && totalHoles > 0)

    let statusText = "A/S"
    if (lead > 0) {
      statusText = decidedInfo ? decidedInfo : `${lead}UP`
    } else if (lead < 0) {
      const absLead = Math.abs(lead)
      statusText = decidedInfo ? decidedInfo : `${absLead}UP`
    } else {
      statusText = holesPlayedCount > 0 ? "A/S" : "Not Started"
    }

    return {
      statusText,
      holesPlayed: holesPlayedCount,
      totalHoles,
      lead,
      isFinished,
      isTeamMatchplay: false,
      team1Players: [p1],
      team2Players: opponents,
      team1Allowance: [segments.length ? segments.reduce((sum, segment) => sum + segment.allowances[0], 0) : allowD],
      team2Allowance: segments.length ? segments.map(segment => segment.allowances[1]) : [allowH],
      decidedInfo,
      finishedOnHole: decidedHole,
    }
  }
}
