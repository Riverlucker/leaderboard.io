"use server"

import { redirect } from "next/navigation"
import { validateProfilePassword } from "@/lib/invitation-token"
import { safeProfileReturn } from "@/lib/profile-navigation"
import { redeemRecoveryCode } from "@/lib/recovery-code"

export async function resetPassword(returnTo: string, _previous: string, form: FormData) {
  const password = String(form.get("password") ?? "")
  if (password !== form.get("confirmation")) return "Die beiden Passwörter stimmen nicht überein."
  try {
    validateProfilePassword(password)
  } catch (error) {
    return error instanceof Error ? error.message : "Das Passwort ist ungültig."
  }
  try {
    const code = String(form.get("code") ?? "")
    if (!await redeemRecoveryCode(code, password)) return "Dieser Code ist ungültig, abgelaufen oder bereits verwendet."
  } catch {
    return "Das Passwort konnte gerade nicht gespeichert werden. Bitte versuche es erneut."
  }
  redirect("/login?" + new URLSearchParams({ callbackUrl: safeProfileReturn(returnTo), reset: "1" }).toString())
}
