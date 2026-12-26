"use client"

import { useState, useEffect, useRef } from "react"
import { saveBatchScores } from "@/app/actions/scores"
import { Loader2, Play, Settings, Wifi, WifiOff } from "lucide-react"
import { calculateCourseHandicap, getHandicapStrokesOnHole, getRoundHoleInfo } from "@/lib/scoring"
import { getTeamColorConfig } from "@/lib/teamColors"
import { getMatchHoleStrokesMap, getPlayerCalculatedAllowance, getScoreEntryPlayerId, parseHoleRange } from "@/lib/matchplay"
import { L7Editor, L7OpenButton, L7Summary, L7HoleStatus, useL7Navigation, useScoringOffline } from './components/L7Scoring'
import { serializeScoreSync } from '@/lib/score-sync'

interface BulkScorecardEntryProps {
  round: any
  selectedParticipants: any[]
  session: any
  onScoreSaved: () => void
  initialFocusId?: string
  onToggleMode: (mode: 'LIVE' | 'BULK') => void
  onChangeFlight?: () => void
  holesToPlay?: number[]
  isTeamComp?: boolean
  competition?: any
}

export function BulkScorecardEntry({
  round,
  selectedParticipants,
  session,
  onScoreSaved,
  initialFocusId,
  onToggleMode,
  onChangeFlight,
  holesToPlay,
  isTeamComp = false,
  competition
}: BulkScorecardEntryProps) {
  const activeHoles = holesToPlay && holesToPlay.length > 0
    ? holesToPlay
    : (round.holesPlayed && round.holesPlayed.length > 0
        ? round.holesPlayed.sort((a: number, b: number) => a - b)
        : Array.from({ length: 18 }, (_, i) => i + 1))

  const course = round.course
  const [l7Holes, setL7Holes] = useState<Record<string, number>>({})
  const openL7=useL7Navigation()
  const {isOfflineMode,setIsOfflineMode,canSync}=useScoringOffline()
  const trackedPlayers=selectedParticipants.filter(p=>p.l7Settings?.some((s:{roundId:string;enabled:boolean})=>s.roundId===round.id&&s.enabled))
  const selectL7Hole=(holeNumber:number,participantId?:string)=>{
    const hole=course.holes.find((h:{number:number})=>h.number===holeNumber)
    const player=trackedPlayers.find(p=>p.id===participantId)||trackedPlayers[0]
    if(!hole||!player) return
    setL7Holes(prev=>({...prev,...Object.fromEntries(trackedPlayers.map(p=>[p.id,holeNumber]))}))
    openL7(player.id,hole.id)
  }
  const [savingCells, setSavingCells] = useState<Record<string, boolean>>({})
  const [localScores, setLocalScores] = useState<Record<string, string>>({}) // key: "partId-holeId", value: string (1-9, /, -)
  const [syncError,setSyncError] = useState('')
  const syncingRef = useRef(false)
  const queueKey = `leaderboard_queue_${round.id}`

  // Debounce and queue refs
  const pendingChangesRef = useRef<Record<string, { partId: string; holeId: string; value: string; timestamp:number }>>({})
  const saveTimeoutRef = useRef<any>(null)
  const dirtyKeysRef = useRef<Record<string, boolean>>({})

  // Focus effect when switched from Live
  useEffect(() => {
    if (initialFocusId) {
      setTimeout(() => {
        const el = document.getElementById(initialFocusId)
        if (el instanceof HTMLInputElement) {
          el.focus()
          el.select()
        }
      }, 50)
    }
  }, [initialFocusId])

  // Sync localScores from props when participants or round updates, without overwriting actively edited/unsaved cells
  useEffect(() => {
    setLocalScores(prev => {
      const scoresMap = { ...prev }
      for (const p of selectedParticipants) {
        for (const hole of course.holes) {
          const cellKey = `${p.id}-${hole.id}`
          if (dirtyKeysRef.current[cellKey]) {
            continue
          }
          const score = p.scores.find((s: any) => s.roundId === round.id && s.holeId === hole.id)
          if (score) {
            if (score.status === 'WIPED') {
              scoresMap[cellKey] = '/'
            } else if (score.status === 'NOT_PLAYED') {
              scoresMap[cellKey] = '-'
            } else if (score.grossStrokes !== null && score.grossStrokes !== undefined) {
              scoresMap[cellKey] = String(score.grossStrokes)
            } else {
              scoresMap[cellKey] = ''
            }
          } else {
            scoresMap[cellKey] = ''
          }
        }
      }
      return scoresMap
    })
  }, [selectedParticipants, round.id, course.holes])

  // Perform the batch save
  const performBatchSave = async () => {
    if(syncingRef.current||isOfflineMode||!navigator.onLine) return
    const queue = pendingChangesRef.current
    if (Object.keys(queue).length === 0) return
    syncingRef.current=true

    const batchToSave = { ...queue }
    pendingChangesRef.current = {}

    // Show indicator on saving cells
    setSavingCells(prev => {
      const next = { ...prev }
      for (const key of Object.keys(batchToSave)) {
        next[key] = true
      }
      return next
    })

    try {
      const updates = Object.values(batchToSave).sort((a, b) => a.timestamp - b.timestamp).map(item => {
        let grossStrokes: number | null = null
        let status: string | null = null
        if (item.value === '/') {
          status = 'WIPED'
        } else if (item.value === '-') {
          status = 'NOT_PLAYED'
        } else if (item.value === '') {
          grossStrokes = null
          status = null
        } else {
          grossStrokes = parseInt(item.value, 10)
        }
        return {
          participantId: item.partId,
          roundId: round.id,
          holeId: item.holeId,
          grossStrokes,
          status
        }
      })

      await serializeScoreSync(round.id,()=>saveBatchScores(
        round.competitionId,
        updates,
        session.user.id,
        session.user.name || session.user.email
      ),canSync)

      // Clear from dirty list after successful save
      for (const item of Object.values(batchToSave)) {
        const scorerId = getScoreEntryPlayerId(selectedParticipants, item.partId)
        const stillPending = Object.values(pendingChangesRef.current).some(pending =>
          pending.holeId === item.holeId && getScoreEntryPlayerId(selectedParticipants, pending.partId) === scorerId)
        if (!stillPending) delete dirtyKeysRef.current[`${scorerId}-${item.holeId}`]
      }
      const saved=Object.values(batchToSave)
      const persisted=JSON.parse(localStorage.getItem(queueKey)||'[]') as {participantId:string;holeId:string;timestamp:number}[]
      localStorage.setItem(queueKey,JSON.stringify(persisted.filter(item=>!saved.some(s=>s.partId===item.participantId&&s.holeId===item.holeId&&s.timestamp>=item.timestamp))))
      setSyncError('')

      onScoreSaved()
    } catch (err) {
      console.error("Failed to save batch scores:", err)
      setSyncError(err instanceof Error?err.message:'Übertragung fehlgeschlagen. Eingaben bleiben lokal gesichert.')
      // Restore to queue to try again
      pendingChangesRef.current = { ...batchToSave, ...pendingChangesRef.current }
    } finally {
      syncingRef.current=false
      setSavingCells(prev => {
        const next = { ...prev }
        for (const key of Object.keys(batchToSave)) {
          next[key] = false
        }
        return next
      })
    }
  }

  const batchSaveRef=useRef(performBatchSave)
  useEffect(()=>{batchSaveRef.current=performBatchSave})
  useEffect(()=>{if(!isOfflineMode) void batchSaveRef.current()},[isOfflineMode])
  useEffect(()=>{
    let active=true
    const restore=async()=>{
    await Promise.resolve()
    if(!active) return
    try {
      const stored=JSON.parse(localStorage.getItem(queueKey)||'[]') as {participantId:string;holeId:string;value:string;timestamp:number}[]
      const restored:Record<string,string>={}
      for(const item of stored) {
        const scorerId = getScoreEntryPlayerId(selectedParticipants, item.participantId)
        if(!selectedParticipants.some(p=>p.id===scorerId)) continue
        const key=`${item.participantId}-${item.holeId}`
        pendingChangesRef.current[key]={partId:item.participantId,holeId:item.holeId,value:item.value,timestamp:item.timestamp}
        dirtyKeysRef.current[`${scorerId}-${item.holeId}`]=true
        restored[`${scorerId}-${item.holeId}`]=item.value
      }
      setLocalScores(prev=>({...prev,...restored}))
    } catch {setSyncError('Lokale Score-Warteschlange konnte nicht gelesen werden.')}
    await batchSaveRef.current()
    }
    void restore()
    const timer=setInterval(()=>void batchSaveRef.current(),15000)
    const online=()=>void batchSaveRef.current()
    window.addEventListener('online',online)
    return ()=>{active=false;clearInterval(timer);window.removeEventListener('online',online)}
  },[queueKey,selectedParticipants])

  // Edits are durable already; the next mode resumes the same queue.
  useEffect(() => {
    return () => {
      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current)
      }
    }
  }, [])

  // Handle score change and auto-focus jump
  const handleInputChange = (
    pIndex: number,
    partId: string,
    holeId: string,
    holeNum: number,
    value: string,
    timestamp: number
  ) => {
    const isStrokeplay = (competition?.type || round?.competition?.type || '') === 'STROKEPLAY_GROSS' ||
                         (competition?.type || round?.competition?.type || '').includes('STROKEPLAY')

    const cleanVal = value.trim()
    if (isStrokeplay && cleanVal === "/") {
      return
    }

    if (cleanVal !== "" && cleanVal !== "-" && cleanVal !== "/") {
      const num = parseInt(cleanVal)
      if (isNaN(num) || num < 1 || num > 25) {
        return
      }
      const hole = course.holes.find((h: any) => h.id === holeId)
      if (hole && num < hole.par - 2) {
        return
      }
    } else if (cleanVal !== "" && !/^[/\-]$/.test(cleanVal)) {
      return
    }

    const cellKey = `${partId}-${holeId}`
    setL7Holes(prev=>({...prev,[partId]:holeNum}))
    setLocalScores(prev => ({ ...prev, [cellKey]: cleanVal }))
    
    // Mark key as dirty and add to queue
    dirtyKeysRef.current[cellKey] = true
    pendingChangesRef.current[cellKey] = { partId, holeId, value: cleanVal, timestamp }
    try {
      const stored=JSON.parse(localStorage.getItem(queueKey)||'[]') as {participantId:string;holeId:string}[]
      const grossStrokes=/^\d+$/.test(cleanVal)?Number(cleanVal):null
      localStorage.setItem(queueKey,JSON.stringify([...stored.filter(s=>!(s.participantId===partId&&s.holeId===holeId)),{
        participantId:partId,roundId:round.id,holeId,holeNumber:holeNum,grossStrokes,
        status:cleanVal==='/'?'WIPED':cleanVal==='-'?'NOT_PLAYED':null,value:cleanVal,timestamp,
        playerName:selectedParticipants.find(p=>p.id===partId)?.user?.name||'',
      }]))
    } catch {setSyncError('Lokale Sicherung fehlgeschlagen. Bitte die Seite bis zur Serverbestätigung offen lassen.')}

    // Reset debounce timer
    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current)
    }
    saveTimeoutRef.current = setTimeout(() => {
      performBatchSave()
    }, 2000)

    // Auto-focus next cell immediately for 2-digit scores or digits >= 3
    if (cleanVal !== "") {
      const isTwoDigitOrBig = cleanVal.length >= 2 || (cleanVal !== '1' && cleanVal !== '2' && cleanVal !== '-' && cleanVal !== '/')
      if (isTwoDigitOrBig) {
        const upcoming: number[] = activeHoles.slice(activeHoles.indexOf(holeNum) + 1)
        const nextHole = upcoming.find(h => !selectedParticipants[pIndex].singlesSegmentStrokes || selectedParticipants[pIndex].singlesSegmentStrokes[h])
        const nextPlayer = selectedParticipants[pIndex + 1]
        const nextPlayerHole = nextPlayer && activeHoles.find((h: number) => !nextPlayer.singlesSegmentStrokes || nextPlayer.singlesSegmentStrokes[h])
        const nextId = nextHole ? `input-${pIndex}-${nextHole}` : nextPlayerHole ? `input-${pIndex + 1}-${nextPlayerHole}` : null
        if (nextId) {
          const nextInput = document.getElementById(nextId)
          nextInput?.focus()
          if (nextInput instanceof HTMLInputElement) nextInput.select()
        }
      }
    }
  }

  return (
    <div id="bulk-scorecard-entry" className="bg-white/65 backdrop-blur-sm border border-slate-200 rounded-2xl p-4 md:p-6 shadow-sm space-y-5 w-full">
      {/* Network & Mode Controls Banner */}
      <div className="p-3 rounded-xl border bg-emerald-500/10 border-emerald-500/30 text-emerald-900 flex flex-wrap items-center justify-between gap-3 text-xs font-semibold">
        <div className="flex items-center gap-2">
          {isOfflineMode?<WifiOff size={16} className="text-amber-700 flex-shrink-0"/>:<Wifi size={16} className="text-emerald-600 flex-shrink-0" />}
          <div>
            <div className="font-extrabold flex items-center gap-1.5">
              <button type="button" onClick={()=>setIsOfflineMode(!isOfflineMode)} aria-label={isOfflineMode?'Online-Modus aktivieren':'Offline-Modus aktivieren'} className="min-h-9 rounded border border-current px-2">{isOfflineMode?'Offline · Scores & L7 lokal':'Online · Scores & L7 Auto-Sync'}</button>
            </div>
            <div className="text-[11px] opacity-80">
              Round: <span className="font-bold">{round.name}</span> | Course: <span className="font-bold">{course.name}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {onToggleMode && (
            <button
              type="button"
              onClick={() => onToggleMode('LIVE')}
              className="flex items-center space-x-1 text-xs text-emerald-750 hover:text-emerald-800 hover:bg-emerald-50 font-bold px-2.5 py-1 border border-emerald-200 rounded-lg bg-white transition-colors shadow-sm focus:outline-none cursor-pointer"
            >
              <Play size={12} />
              <span>Live Entry</span>
            </button>
          )}
          {onChangeFlight && (
            <button
              type="button"
              onClick={onChangeFlight}
              className="flex items-center space-x-1 text-xs text-slate-600 hover:text-emerald-700 font-bold px-2.5 py-1 border border-slate-200 rounded-lg bg-white hover:bg-slate-50 transition-colors shadow-sm focus:outline-none cursor-pointer"
            >
              <Settings size={12} />
              <span>Change Flight</span>
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4">
        <div>
          <h3 className="text-xl font-bold text-slate-850">Bulk Scorecard Entry</h3>
          <p className="text-xs text-slate-550 mt-1">
            Course: <span className="font-semibold text-emerald-600">{course.name}</span> | Round: {round.name}
          </p>
        </div>
        <div className="text-xs text-slate-655 font-mono bg-white/30 backdrop-blur-sm px-3 py-1.5 rounded-lg border border-slate-200/60 max-w-fit">
          Tip: Enter <span className="text-emerald-655 font-bold">1-9</span>, <span className="text-cyan-600 font-bold" title="wiped, no score">/</span> (wipe), or <span className="text-red-500 font-bold" title="hole not played">-</span> (not played)
        </div>
      </div>
      {syncError && <p role="alert" className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900">{syncError} <button type="button" className="font-bold underline" onClick={()=>void performBatchSave()}>Erneut übertragen</button></p>}
      <L7Summary round={{...round,holesPlayed:activeHoles}} players={selectedParticipants} expanded scoreFor={(playerId,holeId)=>localScores[`${playerId}-${holeId}`]||''} onSelectHole={selectL7Hole}/>

      <div className="overflow-x-auto rounded-xl border border-slate-200 scrollbar-thin w-full">
        <table className="w-full text-xs text-left border-collapse table-auto">
          <thead className="bg-slate-100/40 text-slate-600 uppercase tracking-wider text-[10px]">
            {/* Row 1: Hole */}
            <tr className="border-b border-slate-200">
              <th className="px-4 py-2 font-black text-slate-655 min-w-[155px] text-xs">Hole</th>
              <th className="px-4 py-2 text-center border-r border-slate-200 w-16 font-bold text-slate-400"></th>
              {activeHoles.map((holeNum: number) => {
                const hole=course.holes.find((h:{number:number})=>h.number===holeNum)
                return <th key={`head-hole-${holeNum}`} className="px-2 py-2 text-center border-r border-slate-200/80 font-black text-slate-700 min-w-[48px] w-[5%] text-xs">
                  <button type="button" disabled={!trackedPlayers.length} onClick={()=>selectL7Hole(holeNum)} aria-label={`Loch ${holeNum}: L7 eingeben`} className="flex min-h-10 w-full flex-col items-center justify-center gap-1 rounded hover:bg-slate-200 disabled:hover:bg-transparent">
                    <span className={trackedPlayers.length?'underline decoration-dotted underline-offset-4':''}>{holeNum}</span>
                    <L7HoleStatus round={round} players={selectedParticipants} hole={hole} scoreValues={Object.fromEntries(selectedParticipants.map(p=>[p.id,localScores[`${p.id}-${hole?.id}`]||'']))}/>
                  </button>
                </th>
              })}
            </tr>
            {/* Row 2: Par */}
            <tr className="border-b border-slate-200 text-slate-500 bg-white/20">
              <td className="px-4 py-1.5 font-bold text-slate-500">Par</td>
              <td className="px-4 py-1.5 border-r border-slate-200"></td>
              {activeHoles.map((holeNum: number) => {
                const hole = course.holes.find((h: any) => h.number === holeNum)
                return (
                  <td key={`head-par-${holeNum}`} className="px-2 py-1.5 text-center border-r border-slate-200/80 font-mono font-bold">
                    {hole?.par}
                  </td>
                )
              })}
            </tr>
            {/* Row 3: Index */}
            <tr className="border-b border-slate-200 text-slate-500 bg-white/20">
              <td className="px-4 py-1.5 font-bold text-slate-500">Index</td>
              <td className="px-4 py-1.5 border-r border-slate-200"></td>
              {activeHoles.map((holeNum: number) => {
                const hole = course.holes.find((h: any) => h.number === holeNum)
                return (
                  <td key={`head-idx-${holeNum}`} className="px-2 py-1.5 text-center border-r border-slate-200/80 font-mono">
                    {hole?.strokeIndex}
                  </td>
                )
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-250 bg-white/20 text-slate-800">
            {selectedParticipants.flatMap((p, pIndex) => {
              const playerName = p.userId ? (p.user?.name || p.user?.email) : p.dummyName

              // Calculate player course handicap
              const tee = round.tee || 
                          course.tees.find((t: any) => t.name.toLowerCase().includes('yellow')) ||
                          course.tees.find((t: any) => t.name.toLowerCase().includes('white')) ||
                          course.tees[0]

              const manualHcp = p.manualRoundHandicaps?.find((mr: any) => mr.roundId === round.id)
              const coursePar = course.holes.reduce((sum: number, h: any) => sum + h.par, 0)
              
              let courseHandicap = 0
              if (manualHcp !== undefined && manualHcp !== null) {
                courseHandicap = manualHcp.handicapValue
              } else if (tee && p.compHandicap !== null && p.compHandicap !== undefined) {
                courseHandicap = calculateCourseHandicap(p.compHandicap, tee, coursePar)
              }

              // Find player's matchplay match to calculate matchplay allowance
              let matchplayAllowance: number | null = null
              const playerMatch = round.matches?.find((m: any) =>
                m.matchPlayers.some((mp: any) => mp.participantId === p.id)
              )
              if (playerMatch) {
                const mp = playerMatch.matchPlayers.find((x: any) => x.participantId === p.id)
                if (mp) {
                  matchplayAllowance = getPlayerCalculatedAllowance(mp, playerMatch, round, competition?.participants || [])
                }
              }

              const usesFullNetto = competition?.type === "NETTO_STABLEFORD" && playerMatch?.type === "SINGLES"
              const displayHandicap = usesFullNetto ? courseHandicap : matchplayAllowance ?? courseHandicap
              const teamStrokes = playerMatch?.type === "CHAPMAN" || playerMatch?.type === "FOURSOMES"
                ? getMatchHoleStrokesMap(parseHoleRange(playerMatch.holeRange, round.holesPlayed), round, displayHandicap)
                : null

              const teamIdx = competition?.teams?.findIndex((t: any) => t.id === p.teamId) ?? -1
              const teamConfig = (isTeamComp && p.team) ? getTeamColorConfig(p.team.color, teamIdx === -1 ? pIndex : teamIdx) : null

              return [
                /* Sub-row 1: Shots received */
                <tr key={`shots-row-${p.id}`} className={`${teamConfig ? 'bg-white/5' : 'bg-white/10'} text-slate-700 hover:bg-white/20`}>
                  <td className={`px-4 py-2 font-black border-b border-slate-100/60 border-r border-slate-200/40 ${teamConfig ? `${teamConfig.bg} ${teamConfig.text} border-l-4 ${teamConfig.border}` : 'bg-white/10 text-slate-805'}`} rowSpan={2}>
                    <div className="truncate max-w-[145px] text-sm font-black">{playerName}</div>
                    {p.l7Settings?.some((s: {roundId:string;enabled:boolean}) => s.roundId===round.id && s.enabled) && <L7OpenButton playerId={p.id} holeId={course.holes.find((h:{number:number})=>h.number===(l7Holes[p.id]??activeHoles[0]))?.id} onSelect={()=>setL7Holes(prev=>({...prev,[p.id]:prev[p.id]??activeHoles[0]}))}/>}
                    <div className={`text-[10px] font-mono mt-0.5 font-normal ${teamConfig ? teamConfig.textLight : 'text-slate-500'}`}>
                      HC {p.compHandicap !== null ? p.compHandicap.toFixed(1) : "-"}{p.singlesSegmentStrokes ? "" : ` (${displayHandicap})`}
                    </div>
                    {usesFullNetto && <div className="mt-0.5 text-[10px] text-slate-600">Netto {courseHandicap} · Match {matchplayAllowance ?? 0}</div>}
                  </td>
                  <td className={`px-4 py-2 text-center border-r border-slate-200 text-xs font-mono font-bold border-b border-slate-100/60 ${teamConfig ? `${teamConfig.bg} ${teamConfig.textLight}` : 'bg-white/20 text-cyan-605'}`}>
                    Shots
                  </td>
                  {activeHoles.map((holeNum: number) => {
                    const hole = course.holes.find((h: any) => h.number === holeNum)
                    const adjusted = getRoundHoleInfo(round, holeNum)
                    const holeStrokeIndex = adjusted ? adjusted.strokeIndex : (hole?.strokeIndex || 1)
                    const hcpStrokes = p.singlesSegmentStrokes ? p.singlesSegmentStrokes[holeNum]?.strokes ?? 0
                      : teamStrokes ? teamStrokes[holeNum] ?? 0 : getHandicapStrokesOnHole(displayHandicap, holeStrokeIndex)
                    const shotsMarkup = hcpStrokes > 0 ? "|".repeat(Math.min(2, Math.floor(hcpStrokes))) + (hcpStrokes % 1 ? "½" : "") : ""
                    return (
                      <td key={`shots-${p.id}-${holeNum}`} className={`p-1 text-center border-r border-slate-200/80 border-b border-slate-100/60 text-xs font-mono font-black ${teamConfig ? `${teamConfig.bg} ${teamConfig.textLight}` : 'bg-white/10 text-cyan-650'}`}>
                        {shotsMarkup}
                      </td>
                    )
                  })}
                </tr>,

                /* Sub-row 2: Strokes Input */
                <tr key={`strokes-row-${p.id}`} className={`${teamConfig ? 'bg-white/5' : 'bg-white/10'} hover:bg-white/20`}>
                  <td className={`px-4 py-3.5 text-center border-r border-slate-200 text-xs font-mono font-bold ${teamConfig ? `${teamConfig.bg} ${teamConfig.textLight}` : 'bg-white/10 text-slate-400'}`}>
                    Strokes
                  </td>
                  {activeHoles.map((holeNum: number) => {
                    if (p.singlesSegmentStrokes && !p.singlesSegmentStrokes[holeNum]) {
                      return <td key={holeNum} className="p-1 border-r border-slate-200/80 text-center text-slate-400" aria-label="Spieler nicht eingeteilt">–</td>
                    }
                    const hole = course.holes.find((h: any) => h.number === holeNum)
                    const cellKey = `${p.id}-${hole.id}`
                    const isSaving = savingCells[cellKey]
                    const val = localScores[cellKey] || ""

                    const adjusted = getRoundHoleInfo(round, holeNum)
                    const holePar = adjusted ? adjusted.par : (hole?.par || 4)

                    let diff = 0
                    let isWiped = false
                    let hasScore = false

                    if (val !== "" && val !== "-") {
                      if (val === '/') {
                        isWiped = true
                        hasScore = true
                      } else {
                        const scoreInt = parseInt(val)
                        if (!isNaN(scoreInt)) {
                          diff = scoreInt - holePar
                          hasScore = true
                        }
                      }
                    }

                    let markerMarkup = null
                    if (hasScore) {
                      if (isWiped) {
                        markerMarkup = (
                          <div className="absolute inset-1 border border-dashed border-red-500 bg-red-50/30 rounded pointer-events-none" />
                        )
                      } else {
                        if (diff === -1) {
                          markerMarkup = (
                            <div className="absolute inset-1 border border-emerald-500 rounded-full pointer-events-none" />
                          )
                        } else if (diff <= -2) {
                          markerMarkup = (
                            <div className="absolute inset-0.5 border-2 border-double border-emerald-500 rounded-full pointer-events-none" />
                          )
                        } else if (diff === 1) {
                          markerMarkup = (
                            <div className="absolute inset-1 border border-red-400 pointer-events-none rounded-none" />
                          )
                        } else if (diff === 2) {
                          markerMarkup = (
                            <div className="absolute inset-0.5 border-2 border-double border-red-500 pointer-events-none rounded-none" />
                          )
                        } else if (diff >= 3) {
                          markerMarkup = (
                            <div className="absolute inset-0.5 border border-dashed border-red-700 bg-red-50/30 pointer-events-none rounded-none" />
                          )
                        }
                      }
                    }

                    // Tooltips
                    let titleTooltip = ""
                    if (val === '-') titleTooltip = "hole not played"
                    if (val === '/') titleTooltip = "wiped, no score"

                    return (
                      <td key={`strokes-${p.id}-${holeNum}`} className={`p-1 border-r border-slate-200/80 text-center relative ${teamConfig ? teamConfig.bg : 'bg-white/25'}`}>
                        <div className="w-10 h-10 mx-auto relative flex items-center justify-center">
                          {markerMarkup}

                          <input
                            id={`input-${pIndex}-${holeNum}`}
                            type="text"
                            value={val}
                            maxLength={1}
                            title={titleTooltip}
                            onChange={e => handleInputChange(pIndex, p.id, hole.id, holeNum, e.target.value, Date.now())}
                            onClick={e => {
                              e.currentTarget.select()
                            }}
                            onFocus={() => {if(localScores[cellKey]) setL7Holes(prev=>({...prev,[p.id]:holeNum}))}}
                            className={`w-full h-full text-center bg-transparent border-0 focus:outline-none focus:ring-0 focus:border-0 font-black text-base relative z-10 uppercase ${
                              teamConfig ? teamConfig.text : 'text-slate-800'
                            } ${isWiped ? 'text-red-650 font-black' : ''}`}
                          />
                          {isSaving && (
                            <div className="absolute right-0 bottom-0 text-slate-400 z-25">
                              <Loader2 size={8} className="animate-spin text-emerald-500" />
                            </div>
                          )}
                        </div>
                      </td>
                    )
                  })}
                </tr>
              ]
            })}
          </tbody>
        </table>
      </div>
      {selectedParticipants.map(p=>{
        const holeNum=l7Holes[p.id]??activeHoles[0]
        const hole=course.holes.find((h:{number:number})=>h.number===holeNum)
        if(!hole || !p.l7Settings?.some((s:{roundId:string;enabled:boolean})=>s.roundId===round.id&&s.enabled)) return null
        return <div key={p.id} className="rounded-xl border border-slate-200 bg-white p-3">
          <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#163a63]">
            <span>{p.user?.name||p.dummyName} · L7</span>
            <span>Loch {holeNum}</span>
          </div>
          <div className="mt-2 flex flex-wrap gap-1" aria-label="L7 Loch auswählen">{activeHoles.map((number:number)=><button type="button" key={number} aria-pressed={number===holeNum} onClick={()=>selectL7Hole(number,p.id)} className={`min-h-9 min-w-9 rounded-lg border px-2 text-xs font-bold ${number===holeNum?'border-[#163a63] bg-[#163a63] text-[#c9a227]':'border-slate-200 text-[#163a63]'}`}>{number}</button>)}</div>
          <L7Editor round={round} player={p} hole={hole} scoreValue={localScores[`${p.id}-${hole.id}`]||''}/>
        </div>
      })}
    </div>
  )
}
