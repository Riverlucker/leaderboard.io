"use client"

import { useActionState } from "react"

const fieldClass = "w-full rounded-xl border border-slate-600 bg-slate-950 px-4 py-3 focus:outline-none focus:ring-2 focus:ring-emerald-400"

export function RecoveryForm({ action }: { action: (previous: string, form: FormData) => Promise<string> }) {
  const [message, submit, pending] = useActionState(action, "")
  return (
    <form action={submit} className="mt-6 space-y-4">
      <label className="block space-y-2 text-sm font-semibold">
        <span>Persönlicher Einmalcode</span>
        <input name="code" type="password" autoComplete="off" autoCapitalize="none" spellCheck={false} required maxLength={60} className={fieldClass} />
      </label>
      <label className="block space-y-2 text-sm font-semibold">
        <span>Neues Passwort</span>
        <input name="password" type="password" autoComplete="new-password" minLength={10} maxLength={72} required className={fieldClass} />
      </label>
      <label className="block space-y-2 text-sm font-semibold">
        <span>Neues Passwort wiederholen</span>
        <input name="confirmation" type="password" autoComplete="new-password" minLength={10} maxLength={72} required className={fieldClass} />
      </label>
      {message && <p role="alert" className="rounded-xl bg-red-950 p-3 text-sm text-red-200">{message}</p>}
      <button disabled={pending} className="w-full rounded-xl bg-emerald-400 px-4 py-3 font-bold text-slate-950 disabled:opacity-50">
        {pending ? "Wird gespeichert …" : "Neues Passwort speichern"}
      </button>
    </form>
  )
}
