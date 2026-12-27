import Image from "next/image"
import { wintercupCourseForRound } from "@/lib/wintercup-courses"
export function WintercupCourseCard({roundName}: {roundName: string}) {
  const course = wintercupCourseForRound(roundName)
  if (!course) return null
  return <div className="flex items-start justify-between gap-3 rounded-2xl border border-slate-200 bg-white/90 p-3">
    <div className="min-w-0"><p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">{roundName} · 18 Loch</p><p className="mt-1 text-sm font-extrabold text-slate-900">{course.name}</p><div className="mt-2 flex flex-wrap gap-2 text-[11px] font-semibold"><span className="rounded-full border border-amber-200 bg-yellow-50 px-2 py-1 text-yellow-900">● Gelb · Herren · {course.yellow.toLocaleString("de-AT")} m</span><span className="rounded-full border border-red-200 bg-red-50 px-2 py-1 text-red-800">● Rot · Damen · {course.red.toLocaleString("de-AT")} m</span></div></div>
    <div className="relative aspect-[4/3] w-20 shrink-0 overflow-hidden rounded-xl sm:w-24"><Image unoptimized src={`/wintercup/${course.key}.jpeg`} alt={`Simulator-Vorschau ${course.name}`} width={1600} height={1200} className="absolute max-w-none" style={{width: course.width, left: course.left, top: "-65%"}} /></div>
  </div>
}
