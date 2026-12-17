import { beforeEach, describe, expect, it, vi } from "vitest"
import { issueRecoveryCode, RECOVERY_CODE_PREFIX, redeemRecoveryCode } from "@/lib/recovery-code"
import { invitationHash, newInvitationToken } from "@/lib/invitation-token"

const mocks = vi.hoisted(() => ({
  db: {
    user: { findMany: vi.fn(), updateMany: vi.fn() },
    profileInvitation: { deleteMany: vi.fn(), create: vi.fn(), findFirst: vi.fn(), updateMany: vi.fn() },
  },
  hash: vi.fn(),
}))
vi.mock("server-only", () => ({}))
vi.mock("@/lib/prisma", () => ({ default: mocks.db }))
vi.mock("@/lib/transaction", () => ({ atomic: (run: (db: typeof mocks.db) => unknown) => run(mocks.db) }))
vi.mock("bcryptjs", () => ({ default: { hash: mocks.hash } }))

const user = { id: "player", email: "Player@Example.org", sessionVersion: 3 }
const password = "ein-sicheres-passwort"
const invitations = mocks.db.profileInvitation

beforeEach(() => {
  vi.resetAllMocks()
  mocks.db.user.findMany.mockResolvedValue([user])
  mocks.db.user.updateMany.mockResolvedValue({ count: 1 })
  invitations.updateMany.mockResolvedValue({ count: 1 })
  mocks.hash.mockResolvedValue("password-hash")
})

async function issue() {
  const issued = await issueRecoveryCode(mocks.db as never, user.email)
  const record = invitations.create.mock.calls[0][0].data
  invitations.findFirst.mockResolvedValue({ tokenHash: record.tokenHash, user })
  return { ...issued, record }
}

describe("Einmalcodes zur Passwort-Wiederherstellung", () => {
  it("speichert keinen Klartextcode und hält Einladungs- und Rücksetzlinks getrennt", async () => {
    const { code, record } = await issue()
    expect(record.tokenHash).toMatch(new RegExp("^" + RECOVERY_CODE_PREFIX + invitationHash(code) + ":"))
    expect(JSON.stringify(record)).not.toContain(code)
    expect(invitations.deleteMany).toHaveBeenCalledWith({
      where: { userId: user.id, usedAt: null, tokenHash: { startsWith: RECOVERY_CODE_PREFIX } },
    })
  })

  it("setzt das Passwort und sperrt alte Sitzungen erst nach erfolgreicher Beanspruchung", async () => {
    const { code } = await issue()
    await expect(redeemRecoveryCode(code, password)).resolves.toBe(true)
    expect(mocks.db.user.updateMany).toHaveBeenCalledWith({
      where: { id: user.id, email: user.email, sessionVersion: 3 },
      data: { password: "password-hash", sessionVersion: { increment: 1 } },
    })
    expect(invitations.updateMany).toHaveBeenLastCalledWith({
      where: { userId: user.id, usedAt: null }, data: { usedAt: expect.any(Date) },
    })
    mocks.db.user.updateMany.mockClear()
    invitations.updateMany.mockResolvedValueOnce({ count: 0 })
    await expect(redeemRecoveryCode(code, password)).resolves.toBe(false)
    expect(mocks.db.user.updateMany).not.toHaveBeenCalled()
  })

  it("verweigert unbekannte, abgelaufene und durch eine E-Mail-Änderung ungültige Codes", async () => {
    const { code, record } = await issue()
    invitations.findFirst.mockResolvedValueOnce(null)
    await expect(redeemRecoveryCode(newInvitationToken(), password)).resolves.toBe(false)
    expect(invitations.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ expiresAt: { gt: expect.any(Date) }, usedAt: null }),
    }))
    invitations.findFirst.mockResolvedValueOnce({ tokenHash: record.tokenHash, user: { ...user, email: "other@example.org" } })
    await expect(redeemRecoveryCode(code, password)).resolves.toBe(false)
    expect(mocks.hash).not.toHaveBeenCalled()
  })
})
