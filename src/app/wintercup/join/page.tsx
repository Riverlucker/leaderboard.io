import Link from "next/link"
import { auth } from "@/auth"
import prisma from "@/lib/prisma"
import { invitationHash } from "@/lib/invitation-token"
import { WINTERCUP_SLUG, REGISTRATION_END } from "@/lib/wintercup-planning"
import { WintercupJoinForm } from "./WintercupJoinForm"

export const dynamic = "force-dynamic"
export const metadata = {title: "Einladung · Wintercup 26/27", robots: {index: false, follow: false}, referrer: "no-referrer" as const}

export default async function JoinPage({searchParams}: {searchParams: Promise<{code?: string}>}) {
  const {code = ""} = await searchParams
  let valid = false
  let invitedProfile: {name: string | null; email: string | null; image: string | null; handicap: number | null} | null = null
  let invitedEmail: string | null = null
  let claimUserId: string | null = null
  try {
    const invite = await prisma.competitionAdmission.findUnique({where: {tokenHash: invitationHash(code)}, include: {competition: {select: {uniqueSlug: true}}, claimUser: {select: {name: true, email: true, image: true, handicap: true, password: true, role: true}}}})
    valid = !!invite && invite.competition.uniqueSlug === WINTERCUP_SLUG && !invite.usedAt && invite.expiresAt > new Date() && new Date() < REGISTRATION_END
    if (valid && invite?.claimUser) {
      claimUserId = invite.claimUserId
      invitedEmail = invite.claimUser.email
      if (!invite.claimUser.password && invite.claimUser.role === "USER") {
        const {name, email, image, handicap} = invite.claimUser
        invitedProfile = {name, email, image, handicap}
      }
    }
  } catch { /* Invalid tokens never query or consume a place. */ }
  if (!valid) return <main className="min-h-screen bg-slate-950 text-white p-8"><div className="max-w-lg mx-auto space-y-4"><h1 className="text-2xl font-bold">Einladung nicht verfügbar</h1><p>Dieser Link ist ungültig, abgelaufen oder bereits verwendet. Bereits angemeldet? Öffne deine Verfügbarkeiten.</p><Link className="text-emerald-400 underline" href="/?comp=wintercup-26-27&tab=availability">Zum Wintercup</Link><p>Für einen neuen Link oder ein vergessenes Passwort bitte Christoph kontaktieren: <a href="mailto:christoph.strehl@gmail.com" className="underline">christoph.strehl@gmail.com</a>.</p></div></main>
  const session = await auth()
  const user = session?.user?.id ? await prisma.user.findUnique({where: {id: session.user.id}, select: {name: true, email: true, image: true, handicap: true}}) : null
  return <WintercupJoinForm code={code} user={user} invitedProfile={invitedProfile} invitedEmail={invitedEmail} accountMismatch={!!user && !!claimUserId && session?.user?.id !== claimUserId} />
}
