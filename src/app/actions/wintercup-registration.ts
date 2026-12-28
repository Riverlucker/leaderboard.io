"use server"

import bcrypt from "bcryptjs"
import { revalidatePath } from "next/cache"
import type { Prisma } from "@prisma/client"
import { auth } from "@/auth"
import { requireAdmin, requireUser, assertCompetitionOpen } from "@/lib/access"
import { atomic } from "@/lib/transaction"
import prisma from "@/lib/prisma"
import { invitationHash, validateProfileEmail, validateProfilePassword } from "@/lib/invitation-token"
import { prepareProfileImage } from "@/lib/profile-image"
import { WINTERCUP_SLUG, REGISTRATION_END, AVAILABILITY_END, PRELIM_START, HOURS_3, assertWintercupSlot, assertWintercupWindow, mergeAvailabilityWindows, viennaInput, isDummyPlayer, balancedWintercupDraw, scheduleWintercup } from "@/lib/wintercup-planning"

type JoinInput = {token: string; name: string; email: string; handicap: number; image?: string; password?: string; currentPassword?: string; confirmed: boolean; createAccount: boolean}
const refresh = () => revalidatePath("/")
const failure = (error: unknown) => ({success: false as const, error: error instanceof Error && error.name === "Error" ? error.message : "Speichern fehlgeschlagen. Bitte erneut versuchen."})

export async function joinWintercup(input: JoinInput) {
  try {
    if (!input.confirmed) throw new Error("Bitte den Beitritt zum Wintercup 26/27 bestätigen.")
    if (new Date() >= REGISTRATION_END) throw new Error("Der Anmeldeschluss war am 07.01.2027.")
    const tokenHash = invitationHash(input.token), email = validateProfileEmail(input.email)
    const name = input.name.trim()
    if (name.length < 3 || name.length > 100 || !Number.isFinite(input.handicap) || input.handicap < -10 || input.handicap > 54) throw new Error("Bitte Namen und ein gültiges Handicap (−10 bis 54) angeben.")
    const session = await auth()
    if (!input.createAccount && !session?.user?.id) throw new Error("Bitte zuerst einloggen.")
    if (input.createAccount) validateProfilePassword(input.password || "")
    const password = input.createAccount ? await bcrypt.hash(input.password!, 12) : undefined
    const image = await prepareProfileImage(input.image)
    await atomic(async db => {
      const now = new Date()
      const invitation = await db.competitionAdmission.findUnique({where: {tokenHash}, include: {competition: true, participant: {include: {user: {select: {name: true}}}}}})
      if (!invitation || invitation.competition.uniqueSlug !== WINTERCUP_SLUG || invitation.usedAt || invitation.expiresAt <= now || !isDummyPlayer(invitation.participant)) throw new Error("Dieser Einladungslink ist abgelaufen oder bereits verwendet.")
      await assertCompetitionOpen(invitation.competitionId, db)
      if (now >= REGISTRATION_END) throw new Error("Die Anmeldung ist geschlossen.")
      const duplicate = await db.user.findFirst({where: {email: {equals: email, mode: "insensitive"}}, select: {id: true}})
      let userId: string
      if (input.createAccount) {
        if (invitation.claimUserId) {
          const target = await db.user.findUniqueOrThrow({where: {id: invitation.claimUserId}})
          if (target.password || target.role !== "USER") throw new Error("Für dieses Konto bitte mit dem bestehenden Passwort einloggen. Bei vergessenem Passwort Christoph kontaktieren.")
          if (duplicate && duplicate.id !== target.id) throw new Error("Diese E-Mail-Adresse ist bereits vergeben.")
          if (await db.participant.findFirst({where: {competitionId: invitation.competitionId, userId: target.id}})) throw new Error("Du bist bereits im Wintercup angemeldet. Dieser Link bleibt unbenutzt.")
          const initialized = await db.user.updateMany({where: {id: target.id, role: "USER", OR: [{password: null}, {password: ""}]}, data: {name, email, password, image, handicap: input.handicap, sessionVersion: {increment: 1}}})
          if (initialized.count !== 1) throw new Error("Inzwischen wurde bereits ein Passwort gesetzt. Bitte einloggen.")
          userId = target.id
          await db.profileInvitation.updateMany({where: {userId, usedAt: null}, data: {usedAt: now}})
        } else {
          if (duplicate) throw new Error("Für dein bestehendes Konto bitte einloggen oder Christoph um einen persönlichen Link zum Passwortsetzen bitten.")
          userId = (await db.user.create({data: {name, email, password, image, handicap: input.handicap}})).id
        }
      } else {
        const user = await db.user.findUniqueOrThrow({where: {id: session!.user.id}})
        if (invitation.claimUserId && invitation.claimUserId !== user.id) throw new Error("Diese Einladung gehört zu einem anderen Konto. Bitte das Konto wechseln.")
        if (duplicate && duplicate.id !== user.id) throw new Error("Diese E-Mail-Adresse ist bereits vergeben.")
        if (email !== user.email && (!user.password || !await bcrypt.compare(input.currentPassword || "", user.password))) throw new Error("Für eine andere E-Mail-Adresse bitte das aktuelle Passwort bestätigen.")
        userId = user.id
        if (await db.participant.findFirst({where: {competitionId: invitation.competitionId, userId}})) throw new Error("Du bist bereits im Wintercup angemeldet. Dieser Link bleibt unbenutzt.")
        await db.user.update({where: {id: userId}, data: {name, email, image, handicap: input.handicap}})
      }
      const count = await db.participant.count({where: {competitionId: invitation.competitionId}})
      if (count > 24) throw new Error("Die maximale Teilnehmerzahl ist erreicht.")
      const claim = await db.competitionAdmission.updateMany({where: {tokenHash, usedAt: null, expiresAt: {gt: now}}, data: {usedAt: now}})
      if (claim.count !== 1) throw new Error("Dieser Einladungslink wurde bereits verwendet.")
      await db.participant.update({where: {id: invitation.participantId}, data: {userId, dummyName: null, compHandicap: input.handicap}})
      await db.auditLog.create({data: {competitionId: invitation.competitionId, action: "WINTERCUP_JOIN", details: "Einmalige Einladung eingelöst; Dummy-Platz ersetzt.", userId, userName: name}})
    })
    refresh()
    return {success: true as const}
  } catch (error) { return failure(error) }
}

async function member(db: Prisma.TransactionClient, userId: string) {
  const p = await db.participant.findFirst({where: {userId, competition: {uniqueSlug: WINTERCUP_SLUG}}, include: {user: {select: {name: true}}}})
  if (!p || isDummyPlayer(p)) throw new Error("Bitte zuerst dem Wintercup beitreten.")
  return p
}

export async function getWintercupAvailability() {
  const actor = await requireUser(), p = await member(prisma, actor.id)
  const [slots, matches] = await Promise.all([
    prisma.availability.findMany({where: {participantId: p.id}, orderBy: {startsAt: "asc"}}),
    prisma.match.findMany({where: {round: {competitionId: p.competitionId}, scheduledDate: {not: null}}, select: {id: true, scheduledDate: true, matchPlayers: {select: {participantId: true}}}}),
  ])
  return {slots: slots.map(s => s.startsAt.toISOString()), blocks: slots.map(s => ({start: s.startsAt.toISOString(), end: s.endsAt.toISOString()})), submitted: !!p.availabilitySubmittedAt, closed: new Date() >= AVAILABILITY_END,
    booked: matches.map(m => ({id: m.id, startsAt: m.scheduledDate!.toISOString(), own: m.matchPlayers.some(mp => mp.participantId === p.id)}))}
}

async function scheduleInTransaction(db: Prisma.TransactionClient, competitionId: string) {
  const comp = await db.competition.findUniqueOrThrow({where: {id: competitionId}})
  const config = JSON.parse(comp.cssConfig || "{}") as Record<string, unknown>
  if (!config.wintercupDrawnAt) throw new Error("Bitte zuerst die echte Auslosung durchführen.")
  const participants = await db.participant.findMany({where: {competitionId}, include: {availability: true, user: {select: {name: true}}}})
  if (participants.some(p => isDummyPlayer(p) || !p.availabilitySubmittedAt || p.availability.length < 8)) throw new Error("Für die automatische Planung müssen alle Teilnehmer mindestens acht Termine bestätigt haben.")
  const matches = await db.match.findMany({where: {round: {competitionId}}, include: {round: true, matchPlayers: true}})
  const booked = matches.filter(m => m.scheduledDate).map(m => +m.scheduledDate!)
  const availability = Object.fromEntries(participants.map(p => [p.id, p.availability.map(a => ({start: +a.startsAt, end: +a.endsAt})).filter(w => {try {assertWintercupWindow(new Date(w.start), new Date(w.end));return true} catch {return false}})]))
  const pending = matches.filter(m => !m.scheduledDate && m.round.name.startsWith("Vorrunde"))
  const result = scheduleWintercup(pending.map(m => ({id: m.id, players: m.matchPlayers.map(p => p.participantId)})), availability, booked)
  for (const assignment of result.assignments) {
    assertWintercupSlot(new Date(assignment.startsAt), "Vorrunde 1", booked)
    await db.match.update({where: {id: assignment.id}, data: {scheduledDate: new Date(assignment.startsAt)}})
    booked.push(assignment.startsAt)
  }
  await db.auditLog.create({data: {competitionId, action: "WINTERCUP_AUTO_SCHEDULE", details: JSON.stringify({scheduled: result.assignments.length, remaining: result.unscheduled.length, searchLimited: result.searchLimited})}})
  return {scheduled: result.assignments.length, remaining: result.unscheduled.length, searchLimited: result.searchLimited}
}

export async function saveWintercupAvailability(values: (string | {start: string; end: string})[], confirm: boolean) {
  try {
    const actor = await requireUser()
    if (new Date() >= AVAILABILITY_END) throw new Error("Die Eingabefrist endete am 09.01.2027. Bitte Christoph kontaktieren.")
    if (values.length > 250) throw new Error("Bitte höchstens 250 Vorschläge eingeben.")
    const raw = values.map(v => typeof v === "string" ? {start: +viennaInput(v), end: +viennaInput(v) + HOURS_3} : {start: +viennaInput(v.start), end: +viennaInput(v.end)})
    for (const w of raw) {
      assertWintercupWindow(new Date(w.start), new Date(w.end))
      if ([w.start, w.end].some(t => t % 1800000 !== 0)) throw new Error("Bitte Zeiten zur vollen oder halben Stunde wählen.")
    }
    const windows = mergeAvailabilityWindows(raw)
    if (confirm && windows.length < 8) throw new Error("Bitte mindestens acht verschiedene Verfügbarkeitsblöcke vorschlagen.")
    const result = await atomic(async db => {
      const p = await member(db, actor.id)
      await assertCompetitionOpen(p.competitionId, db)
      if (new Date() >= AVAILABILITY_END) throw new Error("Die Eingabefrist ist abgelaufen.")
      const booked = await db.match.findMany({where: {round: {competitionId: p.competitionId}, scheduledDate: {not: null}}, select: {scheduledDate: true}})
      const previous = await db.availability.findMany({where: {participantId: p.id}, select: {startsAt: true, endsAt: true}})
      const previousWindows = new Set(previous.map(a => `${+a.startsAt}/${+a.endsAt}`))
      // Existing proposals may have become bookings since the last save; only new choices must avoid them.
      for (const w of windows) assertWintercupWindow(new Date(w.start), new Date(w.end), "Vorrunde 1", previousWindows.has(`${w.start}/${w.end}`) ? [] : booked.map(m => +m.scheduledDate!))
      await db.availability.deleteMany({where: {participantId: p.id}})
      await db.availability.createMany({data: windows.map(w => ({participantId: p.id, startsAt: new Date(w.start), endsAt: new Date(w.end)}))})
      await db.participant.update({where: {id: p.id}, data: {availabilitySubmittedAt: confirm ? new Date() : null}})
      let planning: {scheduled: number; remaining: number; searchLimited: boolean} | undefined
      if (confirm) {
        const comp = await db.competition.findUniqueOrThrow({where: {id: p.competitionId}, include: {participants: {include: {_count: {select: {availability: true}}}}}})
        const cfg = JSON.parse(comp.cssConfig || "{}") as Record<string, unknown>
        if (cfg.wintercupDrawnAt && comp.participants.every(p => p.availabilitySubmittedAt && p._count.availability >= 8)) planning = await scheduleInTransaction(db, comp.id)
      }
      return {planning}
    })
    refresh()
    return {success: true as const, planning: result.planning}
  } catch (error) { return failure(error) }
}

export async function drawWintercup() {
  try {
    const actor = await requireAdmin()
    const now = new Date()
    if (now < REGISTRATION_END || now >= PRELIM_START) throw new Error("Die echte Auslosung ist ab 08.01. und vor dem Vorrundenstart am 10.01. möglich.")
    const result = await atomic(async db => {
      const comp = await db.competition.findUniqueOrThrow({where: {uniqueSlug: WINTERCUP_SLUG}, include: {participants: {include: {user: {select: {name: true, handicap: true}}, _count: {select: {availability: true}}}}, rounds: {include: {_count: {select: {scores: true}}, matches: true}}}})
      await assertCompetitionOpen(comp.id, db)
      const config = JSON.parse(comp.cssConfig || "{}") as Record<string, unknown>
      if (config.wintercupDrawnAt || comp.rounds.some(r => r._count.scores > 0)) throw new Error("Auslosung bereits erfolgt oder Ergebnisse vorhanden.")
      const real = comp.participants.filter(p => !isDummyPlayer(p))
      if (real.length < 12) throw new Error("Für das geplante Format mit Zwischenrunde (Plätze 5–12) werden mindestens zwölf Spieler benötigt.")
      if (real.some(p => p.compHandicap == null && p.user?.handicap == null)) throw new Error("Für alle Teilnehmer wird ein Handicap benötigt.")
      const draw = balancedWintercupDraw(real.map(p => ({id: p.id, handicap: p.compHandicap ?? p.user?.handicap ?? 54})))
      const rounds = comp.rounds.filter(r => r.name.startsWith("Vorrunde")).sort((a, b) => a.name.localeCompare(b.name))
      if (rounds.length !== 4) throw new Error("Es werden vier Vorrunden benötigt.")
      await db.competitionAdmission.updateMany({where: {competitionId: comp.id, usedAt: null}, data: {expiresAt: now}})
      await db.participant.deleteMany({where: {id: {in: comp.participants.filter(isDummyPlayer).map(p => p.id)}}})
      for (let r = 0; r < 4; r++) {
        await db.match.deleteMany({where: {roundId: rounds[r].id}})
        for (const group of draw[r]) await db.match.create({data: {roundId: rounds[r].id, type: "GROUP_3", matchPlayers: {create: group.map(participantId => ({participantId}))}}})
      }
      config.wintercupDrawnAt = now.toISOString()
      await db.competition.update({where: {id: comp.id}, data: {cssConfig: JSON.stringify(config)}})
      await db.auditLog.create({data: {competitionId: comp.id, action: "WINTERCUP_DRAW", details: `${real.length} Spieler, vier Runden, keine wiederholten Gegner. Veröffentlichung 10.01.`, userId: actor.id, userName: actor.name}})
      const ready = real.every(p => !!p.availabilitySubmittedAt && p._count.availability >= 8)
      const planning = ready ? await scheduleInTransaction(db, comp.id) : undefined
      return {participants: real.length, planning}
    })
    refresh()
    return {success: true as const, ...result}
  } catch (error) { return failure(error) }
}

export async function runWintercupScheduler() {
  try {
    await requireAdmin()
    const result = await atomic(async db => {
      const comp = await db.competition.findUniqueOrThrow({where: {uniqueSlug: WINTERCUP_SLUG}})
      await assertCompetitionOpen(comp.id, db)
      return scheduleInTransaction(db, comp.id)
    })
    refresh()
    return {success: true as const, ...result}
  } catch (error) { return failure(error) }
}
