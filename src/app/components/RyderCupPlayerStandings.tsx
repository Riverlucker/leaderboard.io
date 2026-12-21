"use client"

import type { MouseEvent } from "react"
import { Award } from "lucide-react"
import { calculateRyderCupPoints, formatCupScore } from "./RyderCupBoard"
import { PlayerAvatar } from "./PlayerAvatar"

type Standing = ReturnType<typeof calculateRyderCupPoints>["sortedMvp"][number]
type Player = Standing["participant"]

interface Props {
  competition: Parameters<typeof calculateRyderCupPoints>[0]
  view: "MVP" | "DONUTS"
  onContextMenuPlayer?: (event: MouseEvent, participant: Player) => void
  onSelectPlayer?: (participant: Player) => void
}

function playerName(player: Player) {
  return player.user?.name || player.dummyName || "Spieler"
}

export function RyderCupPlayerStandings({ competition, view, onContextMenuPlayer, onSelectPlayer }: Props) {
  const { diamondTeam, sortedMvp, sortedDonuts } = calculateRyderCupPoints(competition)
  const isDonut = view === "DONUTS"
  const standings = isDonut ? sortedDonuts : sortedMvp
  const title = isDonut ? "Donut-Wertung" : "MVP-Wertung"

  return (
    <section aria-label={title} className="overflow-hidden rounded-2xl border border-slate-300/80 bg-white/95 shadow-sm">
      <header className={`flex items-center justify-between gap-3 px-3 py-2.5 text-white sm:px-5 sm:py-3 ${isDonut ? "bg-rose-950" : "bg-slate-900"}`}>
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          {isDonut
            ? <span aria-hidden="true" className="text-xl leading-none">🍩</span>
            : <Award aria-hidden="true" size={20} className="shrink-0 text-amber-300" />}
          <div className="min-w-0">
            <h2 className="text-sm font-extrabold leading-tight sm:text-lg">{title}</h2>
            <p className={`mt-0.5 text-[11px] leading-tight ${isDonut ? "text-rose-100" : "text-slate-300"}`}>
              {isDonut ? "Wenigste Punkte zuerst" : "Meiste Punkte zuerst"}
            </p>
          </div>
        </div>
        <span className="shrink-0 text-[10px] font-bold uppercase tracking-wider sm:text-xs">Punkte</span>
      </header>

      <ol className="divide-y divide-slate-200/80">
        {standings.map((item, index) => {
          const { participant, partners, matches, wins, losses, ties, points } = item
          const name = partners ? "Lennox & Oliver Wulf" : playerName(participant)
          const isDiamond = item.teamId === diamondTeam.id
          const team = isDiamond ? "Diamond" : "Hearts"
          const isDonutKing = isDonut && index === 0 && points === 0
          const recordLabel = `${matches} Matches, ${wins} Siege, ${losses} Niederlagen, ${ties} geteilt`
          const pointsColor = isDonut ? "text-rose-800" : "text-slate-950"

          return (
            <li
              key={participant.id}
              onContextMenu={partners ? undefined : event => onContextMenuPlayer?.(event, participant)}
              className={`grid grid-cols-[1.25rem_minmax(0,1fr)_auto] items-center gap-x-2 px-2.5 py-1.5 sm:grid-cols-[2rem_minmax(0,1fr)_auto_5rem] sm:gap-x-4 sm:px-5 sm:py-2 ${index === 0 ? (isDonut ? "bg-rose-50" : "bg-amber-50/80") : "hover:bg-slate-50"}`}
            >
              <span className={`grid size-5 place-items-center rounded-md text-xs font-bold tabular-nums sm:size-7 sm:text-sm ${index === 0 ? (isDonut ? "bg-rose-200 text-rose-900" : "bg-amber-200 text-amber-950") : "text-slate-500"}`}>
                {index + 1}
              </span>
              <div className="flex min-w-0 items-center gap-2 sm:gap-3">
                {partners ? (
                  competition.showProfilePicture && (
                    <div className="flex shrink-0 -space-x-2">
                      {partners.map(player => (
                        <button key={player.id} type="button" onClick={() => onSelectPlayer?.(player)}
                          onContextMenu={event => onContextMenuPlayer?.(event, player)}
                          aria-label={`Profil von ${playerName(player)} öffnen`}
                          className="relative rounded-full focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-800">
                          <PlayerAvatar participant={player} size="xs" className="size-7! border-2 border-white sm:size-9!" />
                        </button>
                      ))}
                    </div>
                  )
                ) : competition.showProfilePicture && (
                  <PlayerAvatar participant={participant} size="xs" className="size-8! sm:size-10!" />
                )}
                <div className="min-w-0">
                  {partners ? (
                    <span className="block text-left text-[13px] font-extrabold leading-tight text-slate-900 sm:text-sm">{name}</span>
                  ) : (
                    <button type="button" onClick={() => onSelectPlayer?.(participant)}
                      className="block rounded-sm text-left text-[13px] font-extrabold leading-tight text-slate-900 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-800 sm:text-sm">
                      {name}
                    </button>
                  )}
                  <div className="mt-0.5 flex flex-wrap items-baseline gap-x-1.5 text-[10px] font-semibold leading-tight text-slate-600 sm:text-xs">
                    <span className={isDiamond ? "text-blue-800" : "text-rose-800"}>
                      {isDiamond ? "♦" : "♥"} {team}
                    </span>
                    <span aria-label={recordLabel} className="tabular-nums sm:hidden">{wins} S · {losses} N · {ties} G</span>
                    {!partners && participant.compHandicap != null && (
                      <span className="hidden sm:inline">HC {String(participant.compHandicap).replace(".", ",")}</span>
                    )}
                    {isDonutKing && <span className="font-bold text-rose-800">Donut-König</span>}
                  </div>
                </div>
              </div>
              <div aria-label={recordLabel} className="hidden gap-4 text-xs tabular-nums text-slate-600 sm:flex">
                <span>{matches} {matches === 1 ? "Match" : "Matches"}</span>
                <span>{wins} S · {losses} N · {ties} G</span>
              </div>
              <span className={`min-w-9 text-right text-lg font-black leading-none tabular-nums sm:text-xl ${pointsColor}`}>
                {formatCupScore(points)}
              </span>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
