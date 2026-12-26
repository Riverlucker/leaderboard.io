"use client"

import { useState, type CSSProperties } from "react"
import { formatCupScore } from "@/lib/cup-scoring"
import type { ProfileParticipant } from "@/lib/profile-player"
import { PlayerAvatar } from "./PlayerAvatar"
import styles from "./RyderCupCelebration.module.css"

const icons = ["💎", "🏆", "🍾"]
const particles = [
  [7, 0, 27, 24, 35], [24, 0.1, 21, -22, -85], [81, 0.2, 34, -42, -50],
  [93, 0.4, 23, -38, -180], [47, 0.5, 28, 62, 95], [67, 0.6, 32, -75, 120],
  [17, 0.8, 31, 49, 150], [56, 1, 35, -28, -80], [75, 1.1, 25, 30, 75],
  [32, 1.3, 32, -78, -130], [88, 1.5, 26, -45, 80], [9, 1.7, 34, 56, 170],
  [60, 2, 26, 48, 145], [40, 2.2, 21, 28, -110], [96, 2.6, 28, -53, -45],
  [20, 2.8, 22, -26, 165], [70, 3.1, 28, -47, -105], [52, 3.4, 24, 36, 90],
]

export function RyderCupCelebration({ diamondPoints, heartsPoints, players }: {
  diamondPoints: number
  heartsPoints: number
  players: (ProfileParticipant & {id: string})[]
}) {
  const [burst, setBurst] = useState(0)

  return (
    <section aria-label="TRRC-Sieger 2026" className={`relative overflow-hidden rounded-2xl border border-blue-300/40 text-white shadow-lg ${styles.banner}`}>
      <div className="relative flex flex-wrap items-center justify-between gap-x-6 gap-y-4 px-4 py-5 sm:px-7 sm:py-7">
        <div className="flex items-center gap-3 sm:gap-5">
          <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-xl border border-amber-200/50 bg-amber-100/10 text-2xl sm:size-16 sm:text-4xl">🏆</span>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-amber-200 sm:text-xs">TRRC-Sieger 2026</p>
            <h2 className="mt-1 text-[clamp(1.65rem,6vw,3rem)] leading-none font-black tracking-tight">Team Diamond</h2>
            <p className="mt-1.5 text-sm font-semibold text-blue-100 sm:text-base">Sieg im 2. Stechen</p>
          </div>
        </div>
        <div className="order-2 flex flex-wrap items-center gap-2.5 text-xs sm:order-none sm:text-sm">
          <span className="rounded-lg border border-white/20 bg-white/10 px-2.5 py-2 font-semibold text-blue-100 tabular-nums">
            Diamond {formatCupScore(diamondPoints)} · Hearts {formatCupScore(heartsPoints)}
          </span>
          <button type="button" onClick={() => setBurst(current => current + 1)}
            className="rounded-lg bg-amber-200 px-2.5 py-2 font-extrabold text-slate-950 hover:bg-amber-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white motion-reduce:hidden">
            Feier abspielen
          </button>
        </div>
        <ul aria-label="Siegerteam Diamond" className="order-1 grid w-full max-w-sm grid-cols-6 gap-2">
          {players.map(player => (
            <li key={player.id} className="min-w-0">
              <PlayerAvatar participant={player} size="sm" className="size-10! border-2 border-amber-200/70 ring-2 ring-blue-950/30 sm:size-14!" />
            </li>
          ))}
        </ul>
      </div>
      <div key={burst} data-trrc-celebration aria-hidden="true" className={styles.overlay}>
        {particles.map(([left, delay, size, drift, spin], index) => (
          <span key={index} className={styles.particle} style={{
            left: `${left}%`, fontSize: `clamp(18px, 5vw, ${size}px)`,
            animationDelay: `${delay}s`, animationDuration: `${3.2 + (index % 4) * .22}s`,
            "--drift": `${drift}px`, "--spin": `${spin}deg`,
          } as CSSProperties}>
            {icons[index % icons.length]}
          </span>
        ))}
      </div>
    </section>
  )
}
