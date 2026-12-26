"use client"

import { calculatePointsPerHole, sortPointsPerHole, type PointsCup, type PointsPlayer } from "@/lib/points-per-hole"
import { PlayerAvatar } from "./PlayerAvatar"

export function RyderCupPointsPerHole({
  competition, mode, onSelectPlayer,
}: {
  competition: PointsCup
  mode: "NETTO" | "BRUTTO"
  onSelectPlayer?: (player: PointsPlayer) => void
}) {
  const {entries, matchesWithoutHoleScores} = calculatePointsPerHole(competition)
  const standings = sortPointsPerHole(entries, mode)
  const netto = mode === "NETTO"
  const title = netto ? "Netto Points per Hole" : "Brutto Points per Hole"
  const number = new Intl.NumberFormat("de-DE", {minimumFractionDigits: 2, maximumFractionDigits: 3})

  return (
    <section aria-label={title} className="overflow-hidden rounded-2xl border border-slate-300/80 bg-white/95 shadow-sm">
      <header className="bg-slate-900 px-3 py-3 text-white sm:px-5">
        <h2 className="text-sm font-extrabold sm:text-lg">{title}</h2>
        <p className="mt-1 text-[11px] leading-relaxed text-slate-300 sm:text-xs">
          {netto ? "Stableford mit voller Platzvorgabe · Chapman mit 60/40-Teamvorgabe" : "Brutto-Stableford pro gespieltem Loch"}
        </p>
      </header>
      <div className="grid grid-cols-[1.25rem_minmax(0,1fr)_2.75rem_4rem] items-center gap-x-2 border-b border-slate-200 bg-slate-50 px-2.5 py-2 text-[10px] font-bold text-slate-600 sm:grid-cols-[2rem_minmax(0,1fr)_4rem_6rem] sm:gap-x-4 sm:px-5 sm:text-xs">
        <span aria-label="Rang">#</span><span>Spieler</span><span className="text-right">Löcher</span><span className="text-right">Ø Punkte</span>
      </div>
      <ol className="divide-y divide-slate-200/80">
        {standings.map((item, index) => {
          const {participant, holesPlayed} = item
          const average = netto ? item.nettoAverage : item.bruttoAverage
          const total = netto ? item.nettoPoints : item.bruttoPoints
          const team = competition.teams.find(team => team.id === participant.teamId)
          const isDiamond = /diamond/i.test(team?.name ?? "")
          return (
            <li key={participant.id} className="grid grid-cols-[1.25rem_minmax(0,1fr)_2.75rem_4rem] items-center gap-x-2 px-2.5 py-2 first:bg-amber-50/80 sm:grid-cols-[2rem_minmax(0,1fr)_4rem_6rem] sm:gap-x-4 sm:px-5">
              <span className="text-xs font-bold tabular-nums text-slate-500">{holesPlayed ? index + 1 : "–"}</span>
              <button type="button" onClick={() => onSelectPlayer?.(participant)}
                className="flex min-w-0 items-center gap-2 rounded-sm text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-800">
                <PlayerAvatar participant={participant} size="xs" className="size-7! sm:size-10!" />
                <span className="min-w-0">
                  <span className="block text-[12px] font-extrabold leading-tight text-slate-900 sm:text-sm">
                    {participant.user?.name || participant.dummyName || "Spieler"}
                  </span>
                  <span className="mt-0.5 block text-[10px] font-semibold leading-tight text-slate-600 sm:text-xs">
                    <span className={isDiamond ? "text-blue-800" : "text-rose-800"}>{isDiamond ? "♦" : "♥"}</span>{" "}
                    {new Intl.NumberFormat("de-DE", {maximumFractionDigits: 1}).format(total)} Punkte
                  </span>
                </span>
              </button>
              <span className="text-right text-sm font-bold tabular-nums text-slate-700">{holesPlayed}</span>
              <span className="text-right text-base font-black tabular-nums text-slate-950 sm:text-xl">{average == null ? "–" : number.format(average)}</span>
            </li>
          )
        })}
      </ol>
      <footer className="space-y-1 border-t border-slate-200 px-3 py-2 text-[10px] leading-relaxed text-slate-600 sm:px-5 sm:text-xs">
        <p>Punkte ÷ erfasste, gespielte Löcher. Bei gleichem Schnitt führen mehr gespielte Löcher. Gestrichene Löcher zählen mit 0 Punkten.</p>
        {matchesWithoutHoleScores > 0 && (
          <p>{matchesWithoutHoleScores} Partien haben nur einen gemeldeten Endstand. Für sie fehlen Lochscores zur Punkteberechnung.</p>
        )}
      </footer>
    </section>
  )
}
