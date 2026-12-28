"use client"

import { useState, type FormEvent } from "react"
import Image from "next/image"
import { useRouter } from "next/navigation"
import { signIn, signOut } from "next-auth/react"
import { joinWintercup } from "@/app/actions/wintercup-registration"
import { readProfilePhoto } from "@/lib/read-profile-photo"

type OwnProfile = {name: string | null; email: string | null; image: string | null; handicap: number | null}
export function WintercupJoinForm({code, user, invitedProfile = null, invitedEmail = null, accountMismatch = false}: {code: string; user: OwnProfile | null; invitedProfile?: OwnProfile | null; invitedEmail?: string | null; accountMismatch?: boolean}) {
  const router = useRouter()
  const [mode, setMode] = useState<"login" | "new">(invitedProfile ? "new" : "login")
  const profile = user || invitedProfile
  const [name, setName] = useState(profile?.name || ""), [email, setEmail] = useState(profile?.email || invitedEmail || "")
  const [handicap, setHandicap] = useState(profile?.handicap?.toString() || ""), [password, setPassword] = useState("")
  const [confirmation, setConfirmation] = useState(""), [photo, setPhoto] = useState<string>(), [confirmed, setConfirmed] = useState(false)
  const [busy, setBusy] = useState(false), [photoBusy, setPhotoBusy] = useState(false), [error, setError] = useState("")
  const joining = !!user || mode === "new", field = "mt-1 w-full rounded-xl border border-slate-300 bg-white p-3 text-slate-900"
  const existingLoginOnly = !!invitedEmail && !invitedProfile && !user
  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError("")
    try {
      if (accountMismatch) throw new Error("Diese Einladung gehört zu einem anderen Konto. Bitte zuerst das Konto wechseln.")
      if (!joining) {
        const result = await signIn("credentials", {email, password, redirect: false})
        if (result?.error || !result?.ok) throw new Error("Login fehlgeschlagen. Bitte Zugangsdaten prüfen oder Christoph kontaktieren.")
        window.location.reload()
        return
      }
      if (!user && password !== confirmation) throw new Error("Die Passwörter stimmen nicht überein.")
      const result = await joinWintercup({token: code, name, email, handicap: Number(handicap.replace(",", ".")), image: photo, password, currentPassword: password, confirmed, createAccount: !user})
      if (!result.success) throw new Error(result.error)
      if (!user) {
        const login = await signIn("credentials", {email: email.trim().toLowerCase(), password, redirect: false})
        if (!login?.ok || login.error) {router.replace("/?comp=wintercup-26-27&tab=availability&welcome=1");router.refresh();return}
      }
      router.replace("/?comp=wintercup-26-27&tab=availability&welcome=1"); router.refresh()
    } catch (e) {setError(e instanceof Error ? e.message : "Speichern fehlgeschlagen. Bitte erneut versuchen.")} finally {setBusy(false)}
  }
  return <main className="min-h-screen bg-gradient-to-br from-slate-950 to-emerald-950 px-4 py-10 text-slate-900"><section className="mx-auto max-w-lg rounded-3xl bg-white p-6 sm:p-9 shadow-xl">
    <p className="text-xs font-bold uppercase tracking-widest text-emerald-700">Deine Einladung</p><h1 className="mt-2 text-3xl font-black">Wintercup 26/27</h1>
    <p className="mt-3 text-sm text-slate-600">Vier Vorrunden-Partien mit je drei Spielern, ab 10.01.2027. Finale am 07.03. Anmeldung bis 07.01.</p>
    <p className="mt-2 text-sm text-slate-600">Der Link gilt für genau einen Beitritt. Erst deine Bestätigung reserviert den Platz verbindlich.</p>
    {invitedProfile && !user && <p className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">Für dich besteht bereits ein Spielerprofil. Lege hier dein persönliches Passwort fest, prüfe E-Mail und Handicap und bestätige deinen Beitritt. Dein bisheriges Profil bleibt erhalten.</p>}
    {existingLoginOnly && <p className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">Deine Einladung ist deinem vorhandenen Konto zugeordnet. Bitte melde dich mit deiner unten angezeigten Login-Adresse und deinem bisherigen Passwort an.</p>}
    {accountMismatch && <p role="alert" className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">Diese Einladung ist für ein anderes Konto bestimmt. Bitte über „Konto wechseln“ abmelden und den Link erneut öffnen.</p>}
    {!user && !existingLoginOnly && <div className="my-5 flex rounded-xl bg-slate-100 p-1">{([['login', 'Ich habe ein Login'], ['new', invitedProfile ? 'Passwort setzen' : 'Neu anmelden']] as const).map(([m, label]) => <button key={m} type="button" onClick={() => {setMode(m);setError("")}} className={`flex-1 rounded-lg px-2 py-3 text-sm font-bold ${mode === m ? "bg-emerald-700 text-white" : "text-slate-600"}`}>{label}</button>)}</div>}
    {user && <p className="mt-5 text-sm">Angemeldet als <strong>{user.name}</strong>. <button className="underline text-emerald-700" onClick={() => signOut({redirect: false}).then(() => window.location.reload())}>Konto wechseln</button></p>}
    <form onSubmit={submit} className="mt-5 space-y-4">
      {joining && <label className="block text-sm font-semibold">Vor- und Nachname<input required maxLength={100} value={name} onChange={e => setName(e.target.value)} autoComplete="name" className={field} /></label>}
      <label className="block text-sm font-semibold">E-Mail<input required type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" className={field} /></label>
      {(!user || email !== user.email) && <label className="block text-sm font-semibold">{user ? "Aktuelles Passwort für die E-Mail-Änderung" : "Passwort"}<input required type="password" minLength={mode === "new" ? 10 : undefined} value={password} onChange={e => setPassword(e.target.value)} autoComplete={mode === "new" ? "new-password" : "current-password"} className={field} /></label>}
      {!user && mode === "new" && <label className="block text-sm font-semibold">Passwort wiederholen<input required type="password" minLength={10} value={confirmation} onChange={e => setConfirmation(e.target.value)} autoComplete="new-password" className={field} /></label>}
      {joining && <><label className="block text-sm font-semibold">Aktuelles Handicap<input required type="text" inputMode="decimal" value={handicap} onChange={e => setHandicap(e.target.value)} className={field} placeholder="z. B. 12,4" /></label>
        <div className="flex items-center gap-4">{(photo || profile?.image) && <Image src={photo || profile!.image!} alt="Dein Profilfoto" width={64} height={64} unoptimized className="h-16 w-16 rounded-full object-cover" />}<label className="block text-sm font-semibold">Profilfoto (optional)<input className="mt-2 block w-full text-xs" type="file" accept="image/jpeg,image/png,image/webp" disabled={photoBusy || busy} onChange={async e => {const file = e.target.files?.[0];if (!file) return;setPhotoBusy(true);try {setPhoto(await readProfilePhoto(file))} catch (err) {setError(err instanceof Error ? err.message : "Foto nicht lesbar.")} finally {setPhotoBusy(false)}}} /></label></div>
        <label className="flex gap-3 text-sm leading-relaxed"><input type="checkbox" required checked={confirmed} onChange={e => setConfirmed(e.target.checked)} className="mt-1" /><span>Ich bestätige meinen Beitritt zum Wintercup 26/27. Anschließend gebe ich so viele Verfügbarkeiten wie möglich an, damit die Vorrunden-Matches terminiert werden können.</span></label></>}
      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <button disabled={busy || photoBusy || accountMismatch} className="w-full rounded-xl bg-emerald-700 p-3 font-bold text-white disabled:opacity-50">{busy ? "Bitte warten …" : joining ? "Verbindlich beitreten & Verfügbarkeit eingeben" : "Einloggen"}</button>
    </form>
    <p className="mt-5 text-sm text-slate-600">Forgot my password? Bitte <a className="font-semibold text-emerald-700 underline" href="mailto:christoph.strehl@gmail.com?subject=Wintercup%2026%2F27%20-%20Passwort%20vergessen">Christoph kontaktieren</a>.</p>
  </section></main>
}
