import "server-only"
import { createHash } from "node:crypto"
import type { Prisma } from "@prisma/client"
import bcrypt from "bcryptjs"
import { invitationHash, newInvitationToken, validateProfilePassword } from "./invitation-token"
import { atomic } from "./transaction"

export const RECOVERY_CODE_PREFIX = "recovery:"
const RECOVERY_CODE_LIFETIME = 7 * 24 * 60 * 60 * 1000

function codePrefix(code: string) {
  return RECOVERY_CODE_PREFIX + invitationHash(code) + ":"
}

function codeKey(prefix: string, email: string, sessionVersion: number) {
  return prefix + createHash("sha256").update(email).digest("hex") + ":" + sessionVersion
}

/** Issue only from a trusted operator workflow, after checking the recipient address. */
export async function issueRecoveryCode(db: Prisma.TransactionClient, email: string, now = new Date()) {
  const users = await db.user.findMany({
    where: { email: { equals: email, mode: "insensitive" } },
    select: { id: true, email: true, sessionVersion: true },
    take: 2,
  })
  const user = users[0]
  if (users.length !== 1 || !user?.email) throw new Error("Die E-Mail-Adresse ist keinem eindeutigen Konto zugeordnet.")
  const code = newInvitationToken()
  const expiresAt = new Date(+now + RECOVERY_CODE_LIFETIME)
  await db.profileInvitation.deleteMany({
    where: { userId: user.id, usedAt: null, tokenHash: { startsWith: RECOVERY_CODE_PREFIX } },
  })
  await db.profileInvitation.create({
    data: { userId: user.id, tokenHash: codeKey(codePrefix(code), user.email, user.sessionVersion), expiresAt },
  })
  return { code, expiresAt }
}

export async function redeemRecoveryCode(rawCode: string, password: string) {
  const code = rawCode.trim()
  if (!/^[A-Za-z0-9_-]{43}$/.test(code)) return false
  validateProfilePassword(password)
  const prefix = codePrefix(code)
  return atomic(async db => {
    const now = new Date()
    const record = await db.profileInvitation.findFirst({
      where: { tokenHash: { startsWith: prefix }, usedAt: null, expiresAt: { gt: now } },
      select: { tokenHash: true, user: { select: { id: true, email: true, sessionVersion: true } } },
    })
    if (!record?.user.email || record.tokenHash !== codeKey(prefix, record.user.email, record.user.sessionVersion)) return false
    const claimed = await db.profileInvitation.updateMany({
      where: { tokenHash: record.tokenHash, usedAt: null, expiresAt: { gt: new Date() } },
      data: { usedAt: new Date() },
    })
    if (claimed.count !== 1) return false
    const updated = await db.user.updateMany({
      where: { id: record.user.id, email: record.user.email, sessionVersion: record.user.sessionVersion },
      data: { password: await bcrypt.hash(password, 12), sessionVersion: { increment: 1 } },
    })
    if (updated.count !== 1) throw new Error("Das Konto wurde zwischenzeitlich geändert.")
    await db.profileInvitation.updateMany({
      where: { userId: record.user.id, usedAt: null },
      data: { usedAt: new Date() },
    })
    return true
  })
}
