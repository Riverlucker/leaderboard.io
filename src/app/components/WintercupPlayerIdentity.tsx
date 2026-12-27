"use client"
import { PlayerAvatar } from "./PlayerAvatar"
import { wintercupHonor } from "@/lib/wintercup-planning"
export type WintercupPerson = {userId?: string | null; dummyName?: string | null; compHandicap?: number | null; user?: {id?: string; name?: string | null; image?: string | null; handicap?: number | null} | null}
export function WintercupPlayerIdentity({participant, honors = false}: {participant: WintercupPerson; honors?: boolean}) {
  const name = participant.dummyName || participant.user?.name || "Spieler"
  const hcp = participant.compHandicap ?? participant.user?.handicap
  const honor = honors ? wintercupHonor(participant.userId || participant.user?.id) : undefined
  return <span className="inline-flex min-w-0 items-center gap-2 text-left align-middle">
    <PlayerAvatar participant={participant} name={name} size="xs" />
    <span className="min-w-0"><span className="font-extrabold text-sm text-slate-900">{name}</span>{honor && <span tabIndex={0} title={honor.label} aria-label={honor.label} style={{color: honor.color}} className="ml-1 inline-block cursor-help text-lg leading-none">★</span>}
      <span className="block text-[11px] font-semibold text-slate-500">Hcp {hcp === null || hcp === undefined ? "—" : hcp.toLocaleString("de-AT")}</span>
    </span>
  </span>
}
