import type { Metadata } from "next"
import Link from "next/link"
import { safeProfileReturn } from "@/lib/profile-navigation"
import { resetPassword } from "./actions"
import { RecoveryForm } from "./RecoveryForm"

export const metadata: Metadata = {
  title: "Passwort vergessen? · Leaderboard.sc",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
}

export default async function ForgotPasswordPage({ searchParams }: { searchParams: Promise<{ returnTo?: string }> }) {
  const { returnTo } = await searchParams
  const target = safeProfileReturn(typeof returnTo === "string" ? returnTo : null)
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-950 px-5 py-10 text-slate-100">
      <section className="w-full max-w-md rounded-3xl border border-slate-700 bg-slate-900 p-6 shadow-xl sm:p-9">
        <h1 className="text-2xl font-bold">Passwort vergessen?</h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-300">
          Gib den persönlichen Einmalcode aus deiner TRRC-Mail ein und wähle ein neues Passwort mit mindestens 10 Zeichen.
        </p>
        <RecoveryForm action={resetPassword.bind(null, target)} />
        <Link href={target === "/" ? "/login" : target} className="mt-6 inline-block text-sm font-semibold text-emerald-300 hover:underline">
          Zurück zur Anmeldung
        </Link>
      </section>
    </main>
  )
}
