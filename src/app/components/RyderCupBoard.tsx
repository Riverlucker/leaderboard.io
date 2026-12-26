"use client"
import { formatCupScore, getRyderCupMatchWeight, getRyderCupWinningPoints } from "@/lib/cup-scoring"
export { formatCupScore } from "@/lib/cup-scoring"


import React from "react"
import { Sparkles, Calendar } from "lucide-react"
import { readSinglesSegments } from "@/lib/matchplay"
import { computeRyderCupStatus } from "@/lib/ryder-cup-status"
export { computeRyderCupStatus } from "@/lib/ryder-cup-status"
import { PlayerAvatar } from "./PlayerAvatar"
import { PlayerStars } from "./PlayerStars"
import { RyderCupCelebration } from "./RyderCupCelebration"
import type { ProfileParticipant } from "@/lib/profile-player"



type RankedPlayer = ProfileParticipant & {id: string; compHandicap?: number | null; teamId?: string | null}

interface PlayerStanding {
  participant: RankedPlayer
  teamId?: string | null
  points: number
  matches: number
  wins: number
  ties: number
  losses: number
  partners?: RankedPlayer[]
}

function recordPlayerMatch(standing: PlayerStanding, outcome: number, weight: number) {
  standing.matches++
  if (outcome > 0) {
    standing.points += weight
    standing.wins++
  } else if (outcome < 0) {
    standing.losses++
  } else {
    standing.points += weight / 2
    standing.ties++
  }
}

export function calculateRyderCupPoints(competition: any) {
  const teams = competition.teams || []
  const diamondTeam = teams.find((t: any) => t.name.toLowerCase().includes("diamond") || t.color === "blue") || teams[0] || { id: "team1", name: "Team Diamond", color: "blue" }
  const heartsTeam = teams.find((t: any) => t.name.toLowerCase().includes("heart") || t.color === "red") || teams[1] || { id: "team2", name: "Team Hearts", color: "red" }

  let diamondPoints = 0
  let heartsPoints = 0

  const allMatchesList: { round: any; match: any; status: any; weight: number }[] = []

  const rounds = competition.rounds || []
  rounds.forEach((r: any) => {
    (r.matches || []).forEach((m: any) => {
      const status = computeRyderCupStatus(m, r, competition, diamondTeam.id, heartsTeam.id)
      const weight = getRyderCupMatchWeight(m, r)
      allMatchesList.push({ round: r, match: m, status, weight })

      if (status.isFinished) {
        if (status.lead > 0) diamondPoints += weight
        else if (status.lead < 0) heartsPoints += weight
        else {
          diamondPoints += weight / 2
          heartsPoints += weight / 2
        }
      }
    })
  })

  const individualStats: Record<string, PlayerStanding> = {}
  const participants: RankedPlayer[] = competition.participants ?? []
  for (const p of participants) {
    individualStats[p.id] = {
      participant: p,
      teamId: p.teamId,
      points: 0,
      matches: 0,
      wins: 0,
      ties: 0,
      losses: 0
    }
  }

  const wulfPlayers = competition.uniqueSlug?.toLowerCase() === "trrc26"
    ? ["Lennox Wulf", "Oliver Wulf"].flatMap(name => {
        const entry = Object.values(individualStats).find(item =>
          item.teamId === heartsTeam.id && (item.participant.user?.name || item.participant.dummyName) === name)
        return entry ? [entry.participant] : []
      })
    : []
  const wulfIds = new Set(wulfPlayers.map(player => player.id))
  const wulfStanding: PlayerStanding | null = wulfPlayers.length === 2 ? {
    participant: wulfPlayers[0], partners: wulfPlayers, teamId: heartsTeam.id,
    matches: 0, wins: 0, losses: 0, ties: 0, points: 0,
  } : null

  allMatchesList.forEach(({ status, weight }) => {
    if (!status.isFinished) return
    const dPlayerIds = status.team1Players.map((p: any) => p.id)
    const hPlayerIds = status.team2Players.map((p: any) => p.id)
    for (const id of new Set<string>(dPlayerIds)) {
      if (individualStats[id]) recordPlayerMatch(individualStats[id], status.lead, weight)
    }
    for (const id of new Set<string>(hPlayerIds)) {
      if (individualStats[id]) recordPlayerMatch(individualStats[id], -status.lead, weight)
    }
    if (wulfStanding && hPlayerIds.some((id: string) => wulfIds.has(id))) {
      recordPlayerMatch(wulfStanding, -status.lead, weight)
    }
  })

  const standings = Object.values(individualStats)
  const mvpStandings = wulfStanding
    ? [...standings.filter(item => !wulfIds.has(item.participant.id)), wulfStanding]
    : [...standings]
  const sortedMvp = mvpStandings.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points
    if (b.wins !== a.wins) return b.wins - a.wins
    return a.matches - b.matches
  })

  const sortedDonuts = standings.sort((a, b) => {
    if (a.points !== b.points) return a.points - b.points
    if (b.losses !== a.losses) return b.losses - a.losses
    return b.matches - a.matches
  })

  const totalPoints = allMatchesList.reduce((total, match) => total + match.weight, 0)
  const winningPoints = getRyderCupWinningPoints(totalPoints, allMatchesList.some(match => match.weight === 0.5))
  return {
    diamondTeam,
    heartsTeam,
    diamondPoints,
    heartsPoints,
    totalPoints,
    winningPoints,
    allMatchesList,
    sortedMvp,
    sortedDonuts
  }
}

// 1. HERO BANNER (Shown at the top of the Leaderboard tab)
export function RyderCupHeroBanner({ competition }: { competition: any }) {
  const { diamondTeam, diamondPoints, heartsPoints, totalPoints, winningPoints } = calculateRyderCupPoints(competition)
  if (competition.uniqueSlug?.toLowerCase() === "trrc26") {
    const players = (competition.participants ?? []).filter((player: {teamId?: string | null}) => player.teamId === diamondTeam.id)
    return <RyderCupCelebration diamondPoints={diamondPoints} heartsPoints={heartsPoints} players={players} />
  }
  const barTotal = totalPoints || 1

  return (
    <div className="bg-white/45 backdrop-blur-md rounded-2xl border border-slate-250 shadow-sm overflow-hidden mb-4">
      {/* Top Gold Ribbon */}
      <div className="bg-gradient-to-r from-amber-100 via-amber-200 to-amber-100 text-amber-950 font-black tracking-widest text-center py-1.5 text-[11px] sm:text-xs uppercase border-b border-amber-300/50 flex items-center justify-center gap-2">
        <Sparkles size={13} className="text-amber-700" />
        <span>THE REAL RYDER CUP 2026 · OFFICIAL SCOREBOARD</span>
        <Sparkles size={13} className="text-amber-700" />
      </div>

      <div className="p-3 sm:p-4">
        {/* Compact Centered Layout - Tight Spacing */}
        <div className="flex flex-col md:flex-row items-center justify-center gap-2 sm:gap-4 md:gap-6 max-w-4xl mx-auto">
          {/* Diamond (Blue) */}
          <div className="w-full md:w-auto md:flex-1 max-w-[310px] flex items-center justify-between gap-3 bg-blue-50/80 p-3 sm:p-4 rounded-2xl border border-blue-200/80 shadow-xs">
            <div className="flex items-center gap-3 text-left md:text-right flex-1 md:justify-end">
              <span className="text-3xl sm:text-4xl text-blue-600 select-none leading-none shrink-0 drop-shadow-xs">♦</span>
              <div>
                <div className="text-blue-700 font-black text-sm sm:text-base tracking-wide uppercase leading-tight">
                  TEAM DIAMOND
                </div>
                <div className="text-xs text-blue-600/70 font-medium">7 Spieler · Blau</div>
              </div>
            </div>
            <div className="bg-blue-600 text-white font-black text-3xl sm:text-4xl min-w-[64px] sm:min-w-[74px] h-[56px] sm:h-[64px] rounded-xl flex items-center justify-center shadow-md tracking-wider border border-blue-500 shrink-0">
              {formatCupScore(diamondPoints)}
            </div>
          </div>

          {/* Center Logo & Target (Tight & Large Centerpiece) */}
          <div className="flex flex-col items-center justify-center text-center order-first md:order-none shrink-0">
            {/* Top Target Pill */}
            <div className="mb-1 inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-white/90 border border-amber-300 text-[11px] sm:text-xs text-slate-700 font-bold shadow-xs">
              {winningPoints !== null && <span className="text-amber-600 font-black tracking-wide">🏆 {formatCupScore(winningPoints)} PKT ZUM SIEG</span>}
              <span className="text-slate-300">·</span>
              <span className="text-slate-500 font-medium">{formatCupScore(totalPoints)} Gesamt</span>
            </div>

            {/* Large Transparent TRRC Emblem tightly placed */}
            <div className="w-48 h-48 sm:w-60 sm:h-60 md:w-72 md:h-72 lg:w-80 lg:h-80 flex items-center justify-center transition-transform duration-300 hover:scale-105 filter drop-shadow-[0_10px_25px_rgba(0,0,0,0.12)]">
              <img 
                src="/trrc.png" 
                alt="TRRC Logo" 
                className="w-full h-full object-contain"
                onError={(e) => {
                  const target = e.target as HTMLImageElement;
                  if (target.src.endsWith('.png')) {
                    target.src = '/trrc.jpg';
                  } else {
                    target.style.display = 'none';
                  }
                }}
              />
            </div>
          </div>

          {/* Hearts (Red) */}
          <div className="w-full md:w-auto md:flex-1 max-w-[310px] flex items-center justify-between gap-3 bg-red-50/80 p-3 sm:p-4 rounded-2xl border border-red-200/80 shadow-xs">
            <div className="bg-red-600 text-white font-black text-3xl sm:text-4xl min-w-[64px] sm:min-w-[74px] h-[56px] sm:h-[64px] rounded-xl flex items-center justify-center shadow-md tracking-wider border border-red-500 order-last md:order-first shrink-0">
              {formatCupScore(heartsPoints)}
            </div>
            <div className="flex items-center gap-3 text-right md:text-left flex-1 justify-end md:justify-start">
              <div>
                <div className="text-red-700 font-black text-sm sm:text-base tracking-wide uppercase leading-tight">
                  TEAM HEARTS
                </div>
                <div className="text-xs text-red-600/70 font-medium">7 Spieler · Rot</div>
              </div>
              <span className="text-3xl sm:text-4xl text-red-600 select-none leading-none shrink-0 drop-shadow-xs">♥</span>
            </div>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="mt-2 pt-2 border-t border-slate-200/80 max-w-4xl mx-auto">
          <div className="flex justify-between items-center text-[11px] font-bold text-slate-600 mb-1 font-mono">
            <span className="text-blue-600">♦ Diamond: {diamondPoints} Pkt</span>
            <span className="text-amber-700 font-semibold">{formatCupScore(totalPoints - diamondPoints - heartsPoints)} Pkt offen</span>
            <span className="text-red-600">{heartsPoints} Pkt :Hearts ♥</span>
          </div>
          <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden flex p-0.5 border border-slate-200 shadow-inner">
            <div className="bg-blue-600 rounded-l-full transition-all duration-500" style={{ width: `${(diamondPoints / barTotal) * 100}%` }} />
            <div className="bg-slate-200 flex-1 transition-all duration-500" />
            <div className="bg-red-600 rounded-r-full transition-all duration-500" style={{ width: `${(heartsPoints / barTotal) * 100}%` }} />
          </div>
        </div>
      </div>
    </div>
  )
}

// Helper to determine match tee time from official tournament plan (Strict 24h format, no AM/PM)
export function getMatchTeeTime(match: any, round: any, mIdx: number): string {
  const rName = (round?.name || "").toLowerCase()
  const cName = (round?.course?.name || "").toLowerCase()

  if (rName.includes("nm") || rName.includes("nachmittag") || rName.includes("chapman")) {
    const nmTimes = ["14:10", "14:20", "14:30", "14:40"]
    return nmTimes[mIdx] || "14:10"
  }
  if (rName.includes("final") || cName.includes("calvia") || cName.includes("calviá")) {
    if (match?.scheduledDate) {
      return new Date(match.scheduledDate).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" })
    }
    const finalTimes = ["11:00", "11:00", "11:10", "11:10", "11:20", "11:20"]
    return finalTimes[mIdx] || "11:00"
  }
  if (rName.includes("vm") || rName.includes("vormittag") || rName.includes("best ball")) {
    const vmTimes = ["08:50", "09:00", "09:10", "09:20"]
    return vmTimes[mIdx] || "08:50"
  }
  if (match?.scheduledDate) {
    return new Date(match.scheduledDate).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', hour12: false })
  }
  if (round?.startDate) {
    const baseDate = new Date(round.startDate)
    const matchDate = new Date(baseDate.getTime() + mIdx * 10 * 60 * 1000)
    return matchDate.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', hour12: false })
  }
  return "TEE"
}

// 2. MAIN STANDINGS (Exact TV Broadcast Layout from Screenshot)
export function RyderCupMainStandings({
  competition,
  selectedRoundFilter,
  onSelectMatch,
  onContextMenuMatch,
  onSelectPlayer
}: {
  competition: any
  selectedRoundFilter: string
  onSelectMatch: (match: any, round: any) => void
  onContextMenuMatch?: (e: React.MouseEvent, match: any) => void
  onSelectPlayer?: (participant: any) => void
}) {
  const { diamondTeam, heartsTeam } = calculateRyderCupPoints(competition)
  const participants: (ProfileParticipant & { id: string })[] = competition.participants ?? []
  const wulfCandidates = competition.uniqueSlug?.toLowerCase() === "trrc26"
    ? ["Lennox Wulf", "Oliver Wulf"].flatMap(name => {
      const player = participants.find(p => (p.user?.name || p.dummyName) === name)
      return player ? [player] : []
    })
    : []
  const rounds = competition.rounds || []

  // Filter rounds according to standard dropdown value
  const displayedRounds = rounds.filter((r: any) => {
    if (selectedRoundFilter === "TOTAL" || !selectedRoundFilter) return true
    if (selectedRoundFilter === "DAY_1") {
      return r.name.toLowerCase().includes("tag 1") || r.course?.name?.toLowerCase().includes("palma")
    }
    if (selectedRoundFilter === "DAY_2") {
      return r.name.toLowerCase().includes("tag 2") || r.course?.name?.toLowerCase().includes("gual")
    }
    if (selectedRoundFilter === "DAY_3") {
      return r.name.toLowerCase().includes("final") || r.name.toLowerCase().includes("tag 3") || r.course?.name?.toLowerCase().includes("calvia")
    }
    return r.id === selectedRoundFilter
  })

  if (displayedRounds.length === 0) {
    return (
      <div className="p-8 text-center text-slate-500 bg-white rounded-2xl border border-slate-200">
        Keine Runden für die gewählte Auswahl gefunden.
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {displayedRounds.map((round: any) => {
        const teeTimeOrder = (match: { scheduledDate?: string | Date | null }) =>
          match.scheduledDate ? new Date(match.scheduledDate).getTime() : Infinity
        const matches = [...(round.matches || [])].sort((a, b) => teeTimeOrder(a) - teeTimeOrder(b) || a.id.localeCompare(b.id))
        if (matches.length === 0) return null

        let rDiamondPts = 0
        let rHeartsPts = 0
        matches.forEach((m: any) => {
          const status = computeRyderCupStatus(m, round, competition, diamondTeam.id, heartsTeam.id)
          const weight = getRyderCupMatchWeight(m, round)
          if (status.isFinished) {
            if (status.lead > 0) rDiamondPts += weight
            else if (status.lead < 0) rHeartsPts += weight
            else {
              rDiamondPts += weight / 2
              rHeartsPts += weight / 2
            }
          }
        })

        const showRoundStandings = selectedRoundFilter !== "TOTAL" && Boolean(selectedRoundFilter)

        return (
          <div 
            key={round.id} 
            className="bg-white rounded-2xl shadow-lg border border-slate-200 overflow-hidden"
          >
            {/* Header Ribbon (Yellow/Gold bar from Screenshot) */}
            <div className="bg-[#f0cb46] text-slate-950 px-5 py-3 flex items-center justify-between font-black uppercase text-base sm:text-xl tracking-wider shadow-sm">
              <div className="flex items-center gap-2">
                <Calendar size={18} className="text-slate-950" />
                <span>{round.name.toUpperCase()}</span>
              </div>
              <div className="text-xs sm:text-sm font-extrabold text-slate-900 tracking-normal normal-case">
                {round.course?.name} · {round.holesPlayed?.length || 18} Loch
              </div>
            </div>

            {/* Team Score Sub-Header (Only shown if a specific round/day is selected, skipped on 'All Rounds (Cum)') */}
            {showRoundStandings && (
              <div className="grid grid-cols-2 gap-2 sm:gap-4 p-2.5 sm:p-3 bg-stone-100 border-b border-stone-200">
                {/* Left: Diamonds */}
                <div className="flex items-stretch rounded-md overflow-hidden shadow-sm">
                  <div className="flex-1 bg-[#3765e9] text-white font-black text-xs sm:text-base py-2 px-3 uppercase tracking-wider flex items-center">
                    <span>♦ DIAMONDS</span>
                  </div>
                  <div className="bg-[#f0cb46] text-slate-950 font-black text-base sm:text-xl px-3 sm:px-4 py-2 min-w-[42px] sm:min-w-[52px] flex items-center justify-center">
                    {formatCupScore(rDiamondPts)}
                  </div>
                </div>

                {/* Right: Hearts */}
                <div className="flex items-stretch rounded-md overflow-hidden shadow-sm">
                  <div className="bg-[#f0cb46] text-slate-950 font-black text-base sm:text-xl px-3 sm:px-4 py-2 min-w-[42px] sm:min-w-[52px] flex items-center justify-center">
                    {formatCupScore(rHeartsPts)}
                  </div>
                  <div className="flex-1 bg-[#cb3838] text-white font-black text-xs sm:text-base py-2 px-3 uppercase tracking-wider flex items-center justify-end">
                    <span>HEARTS ♥</span>
                  </div>
                </div>
              </div>
            )}

            {/* 5-Column Match Rows (Clean White Design from Screenshot) */}
            <div className="divide-y divide-stone-200 bg-white">
              {matches.map((match: any, mIdx: number) => {
                const status = computeRyderCupStatus(match, round, competition, diamondTeam.id, heartsTeam.id)
                const isFinished = status.isFinished
                const playersPerSide = status.isTeamMatchplay ? 2 : 1
                const soloFoursomes = match.type === "FOURSOMES" && status.team1Players.length + status.team2Players.length === 3
                const segments = readSinglesSegments(match)
                const isPairingPending = !soloFoursomes && !segments.length && (status.team1Players.length !== playersPerSide || status.team2Players.length !== playersPerSide)
                const lead = status.lead
                const holesPlayed = status.holesPlayed

                const diamondLead = lead > 0
                const heartsLead = lead < 0
                const isAllSquare = holesPlayed > 0 && lead === 0

                const pendingOpponent = playersPerSide === 1 && status.team1Players.length + status.team2Players.length === 1
                  && typeof match.pendingOpponentName === "string" && match.pendingOpponentName.trim()
                const isWulfSlot = pendingOpponent === "Wulf" && wulfCandidates.length === 2
                const canShowAssignedPlayers = !isPairingPending || Boolean(pendingOpponent)
                const namesForSide = (players: ProfileParticipant[]) => {
                  if (isPairingPending && !pendingOpponent) return Array<string>(playersPerSide).fill("Spieler (TBD)")
                  if (pendingOpponent && !players.length) return [isWulfSlot ? "Lennox/Oliver Wulf" : pendingOpponent + " (offen)"]
                  return players.map(p => p.user?.name || p.dummyName || "Spieler")
                }
                const t1Names = namesForSide(status.team1Players)
                const t2Names = namesForSide(status.team2Players)

                const teeTime = getMatchTeeTime(match, round, mIdx)

                return (
                  <div
                    key={match.id}
                    onClick={isPairingPending ? undefined : () => onSelectMatch(match, round)}
                    onContextMenu={isPairingPending ? undefined : (e) => onContextMenuMatch?.(e, match)}
                    className={`flex items-stretch min-h-[50px] sm:min-h-[56px] hover:bg-stone-50 transition-colors select-none group ${
                      isPairingPending ? "cursor-default" : "cursor-pointer"
                    }`}
                    title={isPairingPending ? "Paarungen werden noch bekanntgegeben" : "Scorecard anzeigen (Rechtsklick für Spielerprofile)"}
                  >
                    {/* Col 1: Left Standing (Diamond) */}
                    <div className="w-14 sm:w-20 shrink-0 flex items-center justify-center font-black text-xs sm:text-base">
                      {diamondLead ? (
                        <div className="w-full h-full bg-[#3765e9] text-white flex items-center justify-center font-black tracking-wider">
                          {status.statusText}
                        </div>
                      ) : isAllSquare ? (
                        <div className="w-full h-full bg-white text-slate-950 flex items-center justify-center font-black tracking-wider border-r border-stone-200">
                          A/S
                        </div>
                      ) : (
                        <div className="w-full h-full bg-white border-r border-stone-100" />
                      )}
                    </div>

                    {/* Col 2: Diamond Players (Clean: Without Handicap Allowances) */}
                    <div className={`flex-1 px-1 sm:px-4 py-2 flex flex-col-reverse sm:flex-row items-center justify-center sm:justify-end gap-1 sm:gap-2.5 min-w-0 transition-colors ${
                      diamondLead ? "bg-[#3765e9] text-white" : "bg-white text-slate-900"
                    }`}>
                      <div className="flex flex-col justify-center items-center sm:items-end text-center sm:text-right min-w-0 max-w-full">
                        {t1Names.map((name: string, i: number) => {
                          const p = status.team1Players[i]
                          return (
                            <div 
                              key={i} 
                              onClick={(e) => {
                                if (canShowAssignedPlayers && onSelectPlayer && p) {
                                  e.stopPropagation()
                                  onSelectPlayer(p)
                                }
                              }}
                              className={`flex max-w-full items-center gap-1.5 uppercase font-black text-xs sm:text-sm tracking-tight leading-snug ${
                                canShowAssignedPlayers && p ? "hover:underline cursor-pointer" : ""
                              } ${
                                diamondLead ? "text-white" : "text-slate-900"
                              }`}
                              title={canShowAssignedPlayers && p ? `Profil von ${name} anzeigen` : undefined}
                            >
                              <PlayerStars stars={p?.stars} enabled={competition.hasBadges && canShowAssignedPlayers} onColor={diamondLead} />
                              <span className="min-w-0 truncate">{name}</span>
                            </div>
                          )
                        })}
                      </div>

                      {/* Diamond Profile Pictures (centrally to the right of the names) */}
                      {competition.showProfilePicture && canShowAssignedPlayers && status.team1Players.length > 0 && (
                        <div className="flex items-center gap-1 shrink-0">
                          {status.team1Players.map((p: any) => (
                            <PlayerAvatar 
                              key={p.id} 
                              participant={p} 
                              className={`w-8! h-8! sm:w-14! sm:h-14! ${diamondLead ? "border-blue-300 ring-white/20" : ""}`}
                            />
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Col 3: Center Status Box (Clean TV Style) */}
                    {isFinished ? (
                      <div className="w-12 sm:w-16 shrink-0 bg-[#f0cb46] text-slate-950 font-black flex items-center justify-center border-x border-amber-300 text-sm sm:text-lg">
                        <span>F</span>
                      </div>
                    ) : holesPlayed > 0 ? (
                      <div className="w-12 sm:w-16 shrink-0 bg-[#f0cb46] text-slate-950 font-black flex items-center justify-center border-x border-amber-300 text-sm sm:text-lg">
                        <span>{holesPlayed}</span>
                      </div>
                    ) : (
                      <div className="w-12 sm:w-16 shrink-0 bg-stone-200 text-stone-700 font-extrabold flex items-center justify-center border-x border-stone-300 text-xs sm:text-sm font-mono">
                        <span>{teeTime}</span>
                      </div>
                    )}

                    {/* Col 4: Hearts Players (Clean: Without Handicap Allowances) */}
                    <div className={`flex-1 px-1 sm:px-4 py-2 flex flex-col sm:flex-row items-center justify-center sm:justify-start gap-1 sm:gap-2.5 min-w-0 transition-colors ${
                      heartsLead ? "bg-[#cb3838] text-white" : "bg-white text-slate-900"
                    }`}>
                      {/* Hearts Profile Pictures (centrally to the left of the names) */}
                      {competition.showProfilePicture && isWulfSlot && !status.team2Players.length && (
                        <div
                          role="img"
                          aria-label="Geteiltes Profilbild von Lennox und Oliver Wulf"
                          title="Lennox oder Oliver Wulf · Besetzung offen"
                          className="relative size-8 shrink-0 overflow-hidden rounded-full border border-slate-300 shadow-xs sm:size-14"
                        >
                          {wulfCandidates.map((p, i) => (
                            <div key={p.id} aria-hidden="true" className={`absolute inset-y-0 w-1/2 overflow-hidden ${i === 0 ? "left-0" : "right-0"}`}>
                              <PlayerAvatar participant={p} className={`absolute top-0 h-full! w-[200%]! max-w-none rounded-none! border-0! ring-0! shadow-none! ${i === 0 ? "left-0" : "right-0"}`} />
                            </div>
                          ))}
                          <span aria-hidden="true" className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-white" />
                        </div>
                      )}
                      {competition.showProfilePicture && canShowAssignedPlayers && status.team2Players.length > 0 && (
                        <div className="flex items-center gap-1 shrink-0">
                          {status.team2Players.map((p: any) => (
                            <PlayerAvatar 
                              key={p.id} 
                              participant={p} 
                              className={`w-8! h-8! sm:w-14! sm:h-14! ${heartsLead ? "border-red-300 ring-white/20" : ""}`}
                            />
                          ))}
                        </div>
                      )}

                      <div className="flex flex-col justify-center items-center sm:items-start text-center sm:text-left min-w-0 max-w-full">
                        {t2Names.map((name: string, i: number) => {
                          const p = status.team2Players[i]
                          return (
                            <div 
                              key={i} 
                              onClick={(e) => {
                                if (canShowAssignedPlayers && onSelectPlayer && p) {
                                  e.stopPropagation()
                                  onSelectPlayer(p)
                                }
                              }}
                              className={`flex max-w-full items-center gap-1.5 uppercase font-black text-xs sm:text-sm tracking-tight leading-snug ${
                                canShowAssignedPlayers && p ? "hover:underline cursor-pointer" : ""
                              } ${
                                heartsLead ? "text-white" : "text-slate-900"
                              }`}
                              title={canShowAssignedPlayers && p ? `Profil von ${name} anzeigen` : undefined}
                            >
                              <span className={isWulfSlot && !p ? "min-w-0 wrap-break-word" : "min-w-0 truncate"}>{name}</span>
                              {segments[i] && <span className="shrink-0 text-[9px] font-semibold">Loch {segments[i].holeRange}</span>}
                              <PlayerStars stars={p?.stars} enabled={competition.hasBadges && canShowAssignedPlayers} onColor={heartsLead} />
                            </div>
                          )
                        })}
                      </div>
                    </div>

                    {/* Col 5: Right Standing (Hearts) */}
                    <div className="w-14 sm:w-20 shrink-0 flex items-center justify-center font-black text-xs sm:text-base">
                      {heartsLead ? (
                        <div className="w-full h-full bg-[#cb3838] text-white flex items-center justify-center font-black tracking-wider">
                          {status.statusText}
                        </div>
                      ) : isAllSquare ? (
                        <div className="w-full h-full bg-white text-slate-950 flex items-center justify-center font-black tracking-wider border-l border-stone-200">
                          A/S
                        </div>
                      ) : (
                        <div className="w-full h-full bg-white border-l border-stone-100" />
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )
      })}
    </div>
  )
}
