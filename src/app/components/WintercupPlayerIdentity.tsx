"use client"
import { PlayerAvatar } from "./PlayerAvatar"
import { wintercupHonor, simulatorHandicap } from "@/lib/wintercup-planning"
export type WintercupPerson = {userId?: string | null; dummyName?: string | null; compHandicap?: number | null; user?: {id?: string; name?: string | null; image?: string | null; handicap?: number | null} | null}
export function WintercupPlayerIdentity({participant, honors = false, compact = false, showSimulator = false}: {participant: WintercupPerson; honors?: boolean; compact?: boolean; showSimulator?: boolean}) {
  const name = participant.dummyName || participant.user?.name || "Spieler"
  const hcp = participant.compHandicap ?? participant.user?.handicap
  const honor = honors ? wintercupHonor(participant.userId || participant.user?.id) : undefined
  return <span className="inline-flex min-w-0 items-center gap-2 text-left align-middle">
    <PlayerAvatar participant={participant} name={name} size="xs" className={compact ? "!h-7 !w-7" : ""} />
    <span className="min-w-0"><span className={`font-extrabold text-slate-900 ${compact ? "text-xs leading-4" : "text-sm"}`}>{name}</span>{honor && <span tabIndex={0} title={honor.label} aria-label={honor.label} style={{color: honor.color}} className="ml-1 inline-block cursor-help text-lg leading-none">★</span>}
      <span className={`block whitespace-nowrap font-semibold text-slate-500 ${compact ? "text-[10px] leading-3" : "text-[11px]"}`}><span title="Echtes Handicap">Hcp {hcp === null || hcp === undefined ? "—" : hcp.toLocaleString("de-AT")}</span>{showSimulator && <span className="text-emerald-700" title="Simulator-Handicap = (Echtes Handicap + 4) × 0,75 − 4; kaufmännisch auf ganze Schläge gerundet"> · Sim {hcp === null || hcp === undefined ? "—" : simulatorHandicap(hcp).toLocaleString("de-AT")}</span>}</span>
    </span>
  </span>
}
