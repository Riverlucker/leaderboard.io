"use client"

import { signIn } from "next-auth/react"
import { useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { Suspense } from "react"
import Link from "next/link"
import { safeProfileReturn } from "@/lib/profile-navigation"

export default function LoginPage() {
  return <Suspense><LoginForm /></Suspense>
}

function LoginForm() {
  const router = useRouter()
  const params = useSearchParams()
  const target = safeProfileReturn(params.get("callbackUrl"))
  const [error, setError] = useState("")
  const [isLoading, setIsLoading] = useState(false)

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setIsLoading(true)
    setError("")
    
    const formData = new FormData(e.currentTarget)
    const email = formData.get("email") as string
    const password = formData.get("password") as string

    const res = await signIn("credentials", {
      redirect: false,
      email,
      password,
    })

    if (res?.error) {
      setError("Invalid email or password")
      setIsLoading(false)
    } else if (res?.ok) {
      router.push(target)
      router.refresh()
    }
  }

  return (
    <main className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-8">
      <div className="max-w-md w-full bg-slate-900 rounded-2xl border border-slate-800 shadow-xl p-8">
        <h1 className="text-3xl font-bold text-slate-50 mb-6 text-center">Sign In</h1>
        {params.get("reset") === "1" && <p role="status" className="mb-6 rounded-lg bg-emerald-950 p-3 text-sm text-emerald-200">Dein neues Passwort wurde gespeichert. Melde dich jetzt damit an.</p>}
        
        {error && (
          <div className="p-3 mb-4 bg-red-500/10 border border-red-500/50 rounded-lg text-red-400 text-sm text-center">
            {error}
          </div>
        )}
        
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-300 mb-1">Email</label>
            <input 
              name="email" 
              type="email" 
              placeholder="player@example.com" 
              required 
              className="w-full px-4 py-2 bg-slate-950 border border-slate-700 rounded-lg text-slate-50 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-300 mb-1">Password</label>
            <input 
              name="password" 
              type="password"
              required 
              className="w-full px-4 py-2 bg-slate-950 border border-slate-700 rounded-lg text-slate-50 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
          <button 
            type="submit" 
            disabled={isLoading}
            className="w-full py-3 px-4 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-bold rounded-xl transition-colors duration-200 mt-4"
          >
            {isLoading ? "Logging in..." : "Log In"}
          </button>
          <Link href={"/forgot-password?" + new URLSearchParams({ returnTo: target }).toString()} className="block text-center text-sm font-semibold text-emerald-300 underline-offset-4 hover:underline">
            Forgot password?
          </Link>
        </form>
      </div>
    </main>
  )
}
