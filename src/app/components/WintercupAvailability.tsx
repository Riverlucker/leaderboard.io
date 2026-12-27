"use client"
import { useEffect, useState, type FormEvent } from "react"
import { signIn } from "next-auth/react"
import { useRouter } from "next/navigation"
import { getWintercupAvailability, saveWintercupAvailability } from "@/app/actions/wintercup-registration"
import { assertWintercupSlot, assertWintercupWindow, mergeAvailabilityWindows, viennaInput } from "@/lib/wintercup-planning"

const localInput = (iso: string) => new Date(+new Date(iso) + 3600000).toISOString().slice(0, 16)
const display = (iso: string) => new Date(iso).toLocaleString("de-AT", {timeZone: "Europe/Vienna", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit"})
const field = "w-full rounded-xl border border-slate-300 bg-white p-3 text-sm text-slate-900"

function WintercupLogin() {
  const [email, setEmail] = useState(""), [password, setPassword] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false)
  async function submit(e: FormEvent) {
    e.preventDefault();setBusy(true);setError("")
    try {const result = await signIn("credentials", {email, password, redirect: false});if (!result?.ok || result.error) throw new Error("Login fehlgeschlagen.");window.location.reload()} catch {setError("Login fehlgeschlagen. Bitte Zugangsdaten prüfen.")} finally {setBusy(false)}
  }
  return <section className="mx-auto max-w-lg rounded-3xl bg-white/90 p-6"><h2 className="text-xl font-black">Meine Verfügbarkeit</h2><p className="mt-2 text-sm text-slate-600">Bitte mit deinem Spieler-Login anmelden. Neu dabei? Nutze zuerst deinen persönlichen Einladungslink.</p><form className="mt-5 space-y-4" onSubmit={submit}><label className="block text-sm font-bold">E-Mail<input required type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} className={field} /></label><label className="block text-sm font-bold">Passwort<input required type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} className={field} /></label>{error && <p role="alert" className="text-sm text-red-700">{error}</p>}<button disabled={busy} className="w-full rounded-xl bg-emerald-700 p-3 font-bold text-white">{busy ? "Bitte warten …" : "Einloggen"}</button></form><p className="mt-4 text-sm">Forgot my password? Bitte <a className="text-emerald-700 underline" href="mailto:christoph.strehl@gmail.com?subject=Wintercup%20Passwort">Christoph kontaktieren</a>.</p></section>
}
type LocalBlock = {start: string; end: string}
const times = Array.from({length: 29}, (_, n) => `${String(9 + Math.floor(n / 2)).padStart(2, "0")}:${n % 2 ? "30" : "00"}`)
export function WintercupAvailability({loggedIn}: {loggedIn: boolean}) {
  const router = useRouter()
  const [data, setData] = useState<Awaited<ReturnType<typeof getWintercupAvailability>>>()
  const [blocks, setBlocks] = useState<LocalBlock[]>([])
  const [date, setDate] = useState("2027-01-10"), [from, setFrom] = useState("09:00"), [to, setTo] = useState("12:00")
  const [month, setMonth] = useState(1), [error, setError] = useState(""), [message, setMessage] = useState(""), [busy, setBusy] = useState(false)
  useEffect(() => {
    if (loggedIn) getWintercupAvailability().then(result => {setData(result);setBlocks(result.blocks.map(b => ({start: localInput(b.start), end: localInput(b.end)})))}).catch(e => setError(e instanceof Error ? e.message : "Laden fehlgeschlagen."))
  }, [loggedIn])
  if (!loggedIn) return <WintercupLogin />
  const booked = data?.booked.map(b => +new Date(b.startsAt)) || [], closed = data?.closed || false
  const available = (d: string, t: string) => {try {assertWintercupSlot(viennaInput(`${d}T${t}`), "Vorrunde 1", booked);return true} catch {return false}}
  const validEnd = (t: string) => {try {assertWintercupWindow(viennaInput(`${date}T${from}`), viennaInput(`${date}T${t}`), "Vorrunde 1", booked);return true} catch {return false}}
  function changed() {setData(d => d ? {...d, submitted: false} : d);setMessage("")}
  function add() {
    setError("");setMessage("")
    try {
      const start = +viennaInput(`${date}T${from}`), end = +viennaInput(`${date}T${to}`)
      assertWintercupWindow(new Date(start), new Date(end), "Vorrunde 1", booked)
      const merged = mergeAvailabilityWindows([...blocks.map(b => ({start: +viennaInput(b.start), end: +viennaInput(b.end)})), {start, end}])
      setBlocks(merged.map(w => ({start: localInput(new Date(w.start).toISOString()), end: localInput(new Date(w.end).toISOString())})));changed()
    } catch (e) {setError(e instanceof Error ? e.message : "Ungültiger Block.")}
  }
  async function save(confirm: boolean) {
    setBusy(true);setError("");setMessage("")
    try {
      const result = await saveWintercupAvailability(blocks, confirm)
      if (!result.success) throw new Error(result.error)
      setData(d => d ? {...d, submitted: confirm} : d)
      setMessage(confirm ? "Verfügbarkeit bestätigt. Vielen Dank!" : "Entwurf gespeichert. Bitte bis 09.01. mindestens acht Zeitblöcke bestätigen.")
      if (result.planning) setMessage(`Bestätigt. ${result.planning.scheduled} Partien wurden terminiert, ${result.planning.remaining} sind noch offen.`)
      router.refresh()
    } catch (e) {setError(e instanceof Error ? e.message : "Speichern fehlgeschlagen.")} finally {setBusy(false)}
  }
  const days = new Date(Date.UTC(2027, month, 0)).getUTCDate(), offset = (new Date(Date.UTC(2027, month - 1, 1)).getUTCDay() + 6) % 7
  return <section className="rounded-3xl border border-slate-200 bg-white/95 p-4 sm:p-7 space-y-5">
    <div><p className="text-xs uppercase tracking-widest font-bold text-emerald-700">Wintercup · 09:00–23:00 Uhr</p><h2 className="mt-1 text-2xl font-black">Meine Verfügbarkeit</h2><p className="mt-2 text-sm text-slate-600">Wähle mindestens acht Zeitblöcke zwischen 10.01. und 24.02., jeweils mindestens drei Stunden. Ein ganzer Block wie <strong>09:00–14:00 Uhr</strong> genügt als ein Eintrag. Bestätige deine Vorschläge bis <strong>09.01.2027</strong>.</p><p className="mt-2 text-xs text-slate-500">Die Planung sucht darin gemeinsame 3-Stunden-Termine. Täglich frühestens 09:00 Uhr, Ende spätestens 23:00 Uhr, letzter Matchstart 20:00 Uhr. Überlappende Blöcke werden zusammengefasst. Alle Zeiten gelten für Wien.</p></div>
    {!data && !error && <p className="text-sm">Verfügbarkeiten werden geladen …</p>}
    {data && <><div className={`rounded-xl p-3 text-sm font-bold ${data.submitted ? "bg-emerald-100 text-emerald-900" : "bg-amber-50 text-amber-900"}`}>{blocks.length} / mindestens 8 Zeitblöcke · {data.submitted ? "Bestätigt" : "Noch nicht bestätigt"}{closed && " · Eingabefrist beendet"}</div>
      <div className="grid gap-6 md:grid-cols-2"><div className="space-y-4"><div className="flex gap-2">{[1, 2].map(m => <button key={m} onClick={() => setMonth(m)} className={`rounded-xl px-4 py-2 text-sm font-bold ${month === m ? "bg-emerald-700 text-white" : "bg-slate-100"}`}>{m === 1 ? "Jänner" : "Februar"} 2027</button>)}</div>
        <div className="grid grid-cols-7 gap-1 text-center">{["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"].map(d => <span key={d} className="py-1 text-xs font-bold text-slate-500">{d}</span>)}{Array.from({length: offset}, (_, i) => <span key={`empty-${i}`} />)}{Array.from({length: days}, (_, i) => {
          const day = `2027-${String(month).padStart(2, "0")}-${String(i + 1).padStart(2, "0")}`, count = blocks.filter(b => b.start.startsWith(day)).length
          const disabled = closed || !times.filter(t => t <= "20:00").some(t => available(day, t))
          return <button key={day} disabled={disabled} onClick={() => setDate(day)} title={disabled ? "Außerhalb des Spielzeitraums, gesperrt oder belegt" : `${count} Zeitblöcke`} className={`rounded-lg py-2 text-sm font-semibold disabled:opacity-25 ${date === day ? "bg-emerald-700 text-white" : count ? "bg-emerald-100" : "bg-slate-50"}`}>{i + 1}{count > 0 && <span className="block text-[9px] leading-none">{count} ×</span>}</button>
        })}</div><p className="text-xs text-slate-500">Grau: nicht buchbar · Grün: eigene Blöcke. Sperre: 25.02., 00:00–28.02., 15:00.</p>
        {!closed && <div className="space-y-3"><label className="block text-sm font-bold">Datum<input type="date" min="2027-01-10" max="2027-02-27" value={date} onChange={e => setDate(e.target.value)} className={field} /></label><div className="grid grid-cols-2 gap-3"><label className="block text-sm font-bold">Von<select aria-label="Verfügbar von" value={from} onChange={e => {const next = e.target.value;setFrom(next);if (+viennaInput(`${date}T${to}`) - +viennaInput(`${date}T${next}`) < 10800000) setTo(`${String(Number(next.slice(0, 2)) + 3).padStart(2, "0")}${next.slice(2)}`)}} className={field}>{times.filter(t => t <= "20:00").map(t => <option key={t} value={t} disabled={!available(date, t)}>{t}</option>)}</select></label><label className="block text-sm font-bold">Bis<select aria-label="Verfügbar bis" value={to} onChange={e => setTo(e.target.value)} className={field}>{times.filter(t => t >= "12:00").map(t => <option key={t} value={t} disabled={!validEnd(t)}>{t}</option>)}</select></label></div><button disabled={busy || !validEnd(to)} onClick={add} className="w-full rounded-xl bg-slate-900 p-3 text-sm font-bold text-white disabled:opacity-40">Zeitblock hinzufügen</button></div>}</div>
        <div><h3 className="font-extrabold">Meine Zeitblöcke</h3><ul className="mt-3 max-h-96 space-y-2 overflow-y-auto">{blocks.map(b => <li key={b.start} className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 p-3 text-sm"><span>{display(viennaInput(b.start).toISOString())}–{b.end.slice(11)} Uhr</span>{!closed && <button aria-label={`Zeitblock ${b.start} entfernen`} disabled={busy} className="px-2 text-red-700" onClick={() => {setBlocks(blocks.filter(v => v.start !== b.start));changed()}}>Entfernen</button>}</li>)}</ul>{!blocks.length && <p className="mt-3 text-sm text-slate-500">Noch keine Zeitblöcke vorgeschlagen.</p>}
          {data.booked.some(b => b.own) && <div className="mt-5"><h3 className="font-bold">Meine gebuchten Partien</h3>{data.booked.filter(b => b.own).map(b => <p key={b.id} className="mt-2 rounded-xl bg-emerald-50 p-3 text-sm">{display(b.startsAt)} · 3 Stunden</p>)}</div>}
        </div></div>{!closed && <div className="flex flex-wrap gap-3 border-t border-slate-200 pt-4"><button disabled={busy} onClick={() => save(false)} className="rounded-xl border border-slate-300 p-3 text-sm font-bold disabled:opacity-40">Entwurf speichern</button><button disabled={busy || blocks.length < 8} onClick={() => save(true)} className="rounded-xl bg-emerald-700 p-3 text-sm font-bold text-white disabled:opacity-40">{busy ? "Speichern …" : "Verfügbarkeit bestätigen"}</button></div>}</>}
    {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}{message && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">{message}</p>}
  </section>
}
