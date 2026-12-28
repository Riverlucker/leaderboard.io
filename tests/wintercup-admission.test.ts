import { beforeEach, afterEach, expect, it, vi } from "vitest"
const mock = vi.hoisted(() => ({
  session: {user: {id: "existing-user"}}, rolledBack: false,
  db: {
    competitionAdmission: {findUnique: vi.fn(), updateMany: vi.fn()},
    participant: {findFirst: vi.fn(), count: vi.fn(), update: vi.fn()},
    user: {findFirst: vi.fn(), findUniqueOrThrow: vi.fn(), create: vi.fn(), update: vi.fn(), updateMany: vi.fn()},
    profileInvitation: {updateMany: vi.fn()},
    auditLog: {create: vi.fn()},
    availability: {findMany: vi.fn(), deleteMany: vi.fn(), createMany: vi.fn()},
    match: {findMany: vi.fn()},
  },
}))
vi.mock("server-only", () => ({}))
vi.mock("@/auth", () => ({auth: async () => mock.session}))
vi.mock("@/lib/prisma", () => ({default: mock.db}))
vi.mock("@/lib/access", () => ({requireAdmin: vi.fn(), requireUser: vi.fn().mockResolvedValue({id: "existing-user"}), assertCompetitionOpen: vi.fn()}))
vi.mock("@/lib/profile-image", () => ({prepareProfileImage: vi.fn().mockResolvedValue(undefined)}))
vi.mock("@/lib/transaction", () => ({atomic: async (work: (db: typeof mock.db) => Promise<unknown>) => {try {return await work(mock.db)} catch (e) {mock.rolledBack = true;throw e}}}))
vi.mock("next/cache", () => ({revalidatePath: vi.fn()}))
vi.mock("bcryptjs", () => ({default: {hash: vi.fn().mockResolvedValue("hashed-password"), compare: vi.fn().mockResolvedValue(false)}}))
import { joinWintercup, saveWintercupAvailability } from "@/app/actions/wintercup-registration"

const input = {token: "a".repeat(43), name: "Existing Player", email: "player@example.com", handicap: 12.4, confirmed: true, createAccount: false}
beforeEach(() => {
  vi.useFakeTimers();vi.setSystemTime(new Date("2027-01-03T12:00:00Z"));vi.clearAllMocks();mock.rolledBack = false
  mock.db.competitionAdmission.findUnique.mockResolvedValue({competitionId: "wintercup", participantId: "dummy-slot", usedAt: null, expiresAt: new Date("2027-01-08"), competition: {uniqueSlug: "wintercup-26-27"}, participant: {dummyName: "Player 2"}})
  mock.db.competitionAdmission.updateMany.mockResolvedValue({count: 1})
  mock.db.user.findFirst.mockResolvedValue({id: "existing-user"})
  mock.db.user.findUniqueOrThrow.mockResolvedValue({id: "existing-user", email: "player@example.com"})
  mock.db.user.updateMany.mockResolvedValue({count: 1})
  mock.db.participant.findFirst.mockResolvedValue(null)
  mock.db.participant.count.mockResolvedValue(24)
})
afterEach(() => vi.useRealTimers())
it("ersetzt genau den reservierten Dummy in derselben Transaktion wie den bedingten Claim", async () => {
  expect(await joinWintercup(input)).toMatchObject({success: true})
  expect(mock.db.participant.update).toHaveBeenCalledWith({where: {id: "dummy-slot"}, data: {userId: "existing-user", dummyName: null, compHandicap: 12.4}})
  expect(mock.db.competitionAdmission.updateMany).toHaveBeenCalledWith(expect.objectContaining({where: expect.objectContaining({usedAt: null})}))
  expect(mock.db.user.create).not.toHaveBeenCalled()
})
it("verbraucht für bereits angemeldete Spieler keinen weiteren Link", async () => {
  mock.db.participant.findFirst.mockResolvedValue({id: "already-joined"})
  expect(await joinWintercup(input)).toMatchObject({success: false, error: expect.stringContaining("bereits")})
  expect(mock.db.competitionAdmission.updateMany).not.toHaveBeenCalled()
  expect(mock.db.participant.update).not.toHaveBeenCalled()
})
it("lehnt den zweiten gleichzeitigen Claim ab und lässt die Transaktion zurückrollen", async () => {
  mock.db.competitionAdmission.updateMany.mockResolvedValue({count: 0})
  expect(await joinWintercup(input)).toMatchObject({success: false})
  expect(mock.rolledBack).toBe(true)
  expect(mock.db.participant.update).not.toHaveBeenCalled()
})
it("lehnt gebrauchte Einladungen und Beitritte ohne Bestätigung ab", async () => {
  mock.db.competitionAdmission.findUnique.mockResolvedValueOnce({usedAt: new Date(), competition: {uniqueSlug: "wintercup-26-27"}})
  expect(await joinWintercup(input)).toMatchObject({success: false})
  expect(await joinWintercup({...input, confirmed: false})).toMatchObject({success: false})
  expect(mock.db.competitionAdmission.updateMany).not.toHaveBeenCalled()
})
it("schließt die Anmeldung zur Wiener Mitternacht am Ende des 07.01.", async () => {
  vi.setSystemTime(new Date("2027-01-07T23:00:00Z"))
  expect(await joinWintercup(input)).toMatchObject({success: false, error: expect.stringContaining("Anmeldeschluss")})
  expect(mock.db.competitionAdmission.findUnique).not.toHaveBeenCalled()
})
it("legt bei Neuanmeldung ein gewöhnliches Konto an und ordnet denselben reservierten Teilnehmer zu", async () => {
  mock.db.user.findFirst.mockResolvedValue(null)
  mock.db.user.create.mockResolvedValue({id: "new-user"})
  expect(await joinWintercup({...input, createAccount: true, password: "new-password-123"})).toMatchObject({success: true})
  expect(mock.db.user.create).toHaveBeenCalledWith({data: {name: input.name, email: input.email, password: "hashed-password", image: undefined, handicap: 12.4}})
  expect(mock.db.participant.update).toHaveBeenCalledWith({where: {id: "dummy-slot"}, data: {userId: "new-user", dummyName: null, compHandicap: 12.4}})
})
it("leitet vorhandene E-Mail-Konten in den Login-Pfad und verbraucht keinen Link", async () => {
  expect(await joinWintercup({...input, createAccount: true, password: "new-password-123"})).toMatchObject({success: false, error: expect.stringContaining("einloggen")})
  expect(mock.db.user.create).not.toHaveBeenCalled()
  expect(mock.db.competitionAdmission.updateMany).not.toHaveBeenCalled()
})
it("setzt mit kontogebundener Einladung das erste Passwort und erhält die bestehende Benutzer-ID", async () => {
  mock.db.competitionAdmission.findUnique.mockResolvedValue({competitionId: "wintercup", participantId: "dummy-slot", claimUserId: "existing-user", usedAt: null, expiresAt: new Date("2027-01-08"), competition: {uniqueSlug: "wintercup-26-27"}, participant: {dummyName: "Player 2"}})
  mock.db.user.findUniqueOrThrow.mockResolvedValue({id: "existing-user", email: input.email, role: "USER", password: null})
  expect(await joinWintercup({...input, createAccount: true, password: "new-password-123"})).toMatchObject({success: true})
  expect(mock.db.user.create).not.toHaveBeenCalled()
  expect(mock.db.user.updateMany).toHaveBeenCalledWith(expect.objectContaining({where: {id: "existing-user", role: "USER", OR: [{password: null}, {password: ""}]}, data: expect.objectContaining({password: "hashed-password", sessionVersion: {increment: 1}})}))
  expect(mock.db.profileInvitation.updateMany).toHaveBeenCalled()
  expect(mock.db.participant.update).toHaveBeenCalledWith({where: {id: "dummy-slot"}, data: {userId: "existing-user", dummyName: null, compHandicap: 12.4}})
})
it("überschreibt bei einer kontogebundenen Einladung niemals ein vorhandenes Passwort", async () => {
  mock.db.competitionAdmission.findUnique.mockResolvedValue({competitionId: "wintercup", participantId: "dummy-slot", claimUserId: "existing-user", usedAt: null, expiresAt: new Date("2027-01-08"), competition: {uniqueSlug: "wintercup-26-27"}, participant: {dummyName: "Player 2"}})
  mock.db.user.findUniqueOrThrow.mockResolvedValue({id: "existing-user", role: "USER", password: "existing-hash"})
  expect(await joinWintercup({...input, createAccount: true, password: "new-password-123"})).toMatchObject({success: false})
  expect(mock.db.user.updateMany).not.toHaveBeenCalled()
  expect(mock.db.competitionAdmission.updateMany).not.toHaveBeenCalled()
})
it("erkennt ein inzwischen gesetztes Passwort und rollt den gesamten Beitritt zurück", async () => {
  mock.db.competitionAdmission.findUnique.mockResolvedValue({competitionId: "wintercup", participantId: "dummy-slot", claimUserId: "existing-user", usedAt: null, expiresAt: new Date("2027-01-08"), competition: {uniqueSlug: "wintercup-26-27"}, participant: {dummyName: "Player 2"}})
  mock.db.user.findUniqueOrThrow.mockResolvedValue({id: "existing-user", role: "USER", password: null})
  mock.db.user.updateMany.mockResolvedValue({count: 0})
  expect(await joinWintercup({...input, createAccount: true, password: "new-password-123"})).toMatchObject({success: false})
  expect(mock.rolledBack).toBe(true)
  expect(mock.db.participant.update).not.toHaveBeenCalled()
})
it("verweigert den Beitritt mit dem falschen angemeldeten Konto", async () => {
  mock.db.competitionAdmission.findUnique.mockResolvedValue({competitionId: "wintercup", participantId: "dummy-slot", claimUserId: "someone-else", usedAt: null, expiresAt: new Date("2027-01-08"), competition: {uniqueSlug: "wintercup-26-27"}, participant: {dummyName: "Player 2"}})
  expect(await joinWintercup(input)).toMatchObject({success: false, error: expect.stringContaining("anderen Konto")})
  expect(mock.db.user.update).not.toHaveBeenCalled()
})
it("erlaubt über einen ungebundenen Link keine Übernahme eines Kontos ohne Passwort", async () => {
  mock.db.user.findUniqueOrThrow.mockResolvedValue({id: "existing-user", role: "USER", password: null})
  expect(await joinWintercup({...input, createAccount: true, password: "new-password-123"})).toMatchObject({success: false})
  expect(mock.db.user.updateMany).not.toHaveBeenCalled()
})
it("initialisiert keine privilegierten Konten über eine Spieler-Einladung", async () => {
  mock.db.competitionAdmission.findUnique.mockResolvedValue({competitionId: "wintercup", participantId: "dummy-slot", claimUserId: "existing-user", usedAt: null, expiresAt: new Date("2027-01-08"), competition: {uniqueSlug: "wintercup-26-27"}, participant: {dummyName: "Player 2"}})
  mock.db.user.findUniqueOrThrow.mockResolvedValue({id: "existing-user", role: "ADMIN", password: null})
  expect(await joinWintercup({...input, createAccount: true, password: "new-password-123"})).toMatchObject({success: false})
  expect(mock.db.user.updateMany).not.toHaveBeenCalled()
})
it("verweigert eine fremde bereits vergebene E-Mail beim ersten Passwortsetzen", async () => {
  mock.db.competitionAdmission.findUnique.mockResolvedValue({competitionId: "wintercup", participantId: "dummy-slot", claimUserId: "existing-user", usedAt: null, expiresAt: new Date("2027-01-08"), competition: {uniqueSlug: "wintercup-26-27"}, participant: {dummyName: "Player 2"}})
  mock.db.user.findUniqueOrThrow.mockResolvedValue({id: "existing-user", role: "USER", password: null})
  mock.db.user.findFirst.mockResolvedValue({id: "another-user"})
  expect(await joinWintercup({...input, createAccount: true, password: "new-password-123"})).toMatchObject({success: false})
  expect(mock.db.user.updateMany).not.toHaveBeenCalled()
})
it("verbraucht für bereits beigetretene Konten ohne Passwort keinen zweiten Platz", async () => {
  mock.db.competitionAdmission.findUnique.mockResolvedValue({competitionId: "wintercup", participantId: "dummy-slot", claimUserId: "existing-user", usedAt: null, expiresAt: new Date("2027-01-08"), competition: {uniqueSlug: "wintercup-26-27"}, participant: {dummyName: "Player 2"}})
  mock.db.user.findUniqueOrThrow.mockResolvedValue({id: "existing-user", role: "USER", password: null})
  mock.db.participant.findFirst.mockResolvedValue({id: "joined"})
  expect(await joinWintercup({...input, createAccount: true, password: "new-password-123"})).toMatchObject({success: false})
  expect(mock.db.user.updateMany).not.toHaveBeenCalled()
  expect(mock.db.competitionAdmission.updateMany).not.toHaveBeenCalled()
})
it("erlaubt eine E-Mail-Änderung nur mit aktuellem Passwort", async () => {
  mock.db.user.findFirst.mockResolvedValue(null)
  expect(await joinWintercup({...input, email: "different@example.com", currentPassword: "wrong"})).toMatchObject({success: false, error: expect.stringContaining("Passwort")})
  expect(mock.db.user.update).not.toHaveBeenCalled()
  expect(mock.db.competitionAdmission.updateMany).not.toHaveBeenCalled()
})
it("speichert 09–14 als genau einen Block mit echter Endzeit", async () => {
  mock.db.participant.findFirst.mockResolvedValue({id: "member", competitionId: "wintercup", user: {name: "Existing Player"}})
  mock.db.match.findMany.mockResolvedValue([])
  mock.db.availability.findMany.mockResolvedValue([])
  expect(await saveWintercupAvailability([{start: "2027-01-10T09:00", end: "2027-01-10T14:00"}], false)).toMatchObject({success: true})
  expect(mock.db.availability.createMany).toHaveBeenCalledWith({data: [{participantId: "member", startsAt: new Date("2027-01-10T08:00:00Z"), endsAt: new Date("2027-01-10T13:00:00Z")}]})
})
it("blockiert eine Buchungskollision im hinteren Teil eines langen Blocks vor jeder Mutation", async () => {
  mock.db.participant.findFirst.mockResolvedValue({id: "member", competitionId: "wintercup", user: {name: "Existing Player"}})
  mock.db.match.findMany.mockResolvedValue([{scheduledDate: new Date("2027-01-10T12:00:00Z")}])
  mock.db.availability.findMany.mockResolvedValue([])
  expect(await saveWintercupAvailability([{start: "2027-01-10T09:00", end: "2027-01-10T14:00"}], false)).toMatchObject({success: false})
  expect(mock.db.availability.deleteMany).not.toHaveBeenCalled()
})
it("zählt acht überlappende Vorschläge nicht als acht unabhängige Blöcke", async () => {
  expect(await saveWintercupAvailability(Array.from({length: 8}, () => ({start: "2027-01-10T09:00", end: "2027-01-10T14:00"})), true)).toMatchObject({success: false, error: expect.stringContaining("acht")})
  expect(mock.db.availability.deleteMany).not.toHaveBeenCalled()
})
