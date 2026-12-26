"use server"

import { requireUser, assertScoreAccess, assertCompetitionOpen } from '@/lib/access'
import prisma from '@/lib/prisma'
import { atomic } from '@/lib/transaction'
import { revalidatePath } from 'next/cache'
import { saveBatchScores } from './scores'
import type { L7Values } from '@/lib/l7'

export async function saveL7Score(competitionId:string, input:{participantId:string;roundId:string;holeId:string;grossStrokes:number;status:null;l7:{values:L7Values;revision:number;mutationId:string}}) {
  try {
    await saveBatchScores(competitionId,[input],'','')
    return {ok:true as const}
  } catch(error) {
    // Expected validation errors must remain readable in production builds as well.
    return {ok:false as const,error:error instanceof Error && !error.name.startsWith('Prisma') ? error.message : 'L7 konnte nicht gespeichert werden. Bitte erneut versuchen.'}
  }
}

export async function setL7Enabled(competitionId: string, roundId: string, participantId: string, enabled: boolean) {
  const actor = await requireUser()
  if (typeof enabled !== 'boolean') throw new Error('Ungültige L7-Aktivierung.')
  await atomic(async db => {
    await assertCompetitionOpen(competitionId, db)
    await assertScoreAccess(actor, participantId, roundId, competitionId, undefined, db)
    await db.l7Setting.upsert({where: {participantId_roundId: {participantId, roundId}},
      create: {participantId, roundId, enabled}, update: {enabled}})
    await db.auditLog.create({data: {competitionId, action:'L7_SETTING', userId:actor.id,
      userName:actor.name || actor.email || 'Spieler', details:JSON.stringify({roundId,participantId,enabled})}})
  })
  revalidatePath('/')
}

export async function loadL7Round(competitionId: string, roundId: string, participantIds: string[]) {
  const actor = await requireUser()
  if (!Array.isArray(participantIds) || participantIds.length > 4) throw new Error('Ungültige Spielerauswahl.')
  const permissions = new Map<string, Set<number>>()
  for (const id of participantIds) await assertScoreAccess(actor, id, roundId, competitionId, undefined, prisma, permissions)
  const scores = await prisma.score.findMany({where: {roundId, participantId: {in: participantIds}, l7Stats: {isNot: null}},
    select: {participantId:true, holeId:true, hole:{select:{number:true}}, grossStrokes:true, status:true, l7Stats:true}})
  return scores.filter(s => {
    // Restrict data to the holes in this scorer's flight as well.
    return permissions.get(`${competitionId}:${roundId}:${s.participantId}`)?.has(s.hole.number)
  }).map(s => ({participantId:s.participantId, holeId:s.holeId, grossStrokes:s.grossStrokes, status:s.status,
    stats: s.l7Stats && {totalPutts:s.l7Stats.totalPutts, puttLengths:s.l7Stats.puttLengths, gir:s.l7Stats.gir, girp:s.l7Stats.girp,
      penalty:s.l7Stats.penalty, penaltyType:s.l7Stats.penaltyType, twoChips:s.l7Stats.twoChips, twoChipsLie:s.l7Stats.twoChipsLie,
      bogeyInside100:s.l7Stats.bogeyInside100, mentalMistake:s.l7Stats.mentalMistake, notes:s.l7Stats.notes,
      revision:s.l7Stats.revision, lastMutationId:s.l7Stats.lastMutationId}}))
}
