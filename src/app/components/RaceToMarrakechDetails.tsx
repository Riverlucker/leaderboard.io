"use client"

import {marrakechCourses, marrakechHandicaps, marrakechSchedule} from "@/lib/race-to-marrakech"
import {getHandicapStrokesOnHole} from "@/lib/scoring"

export function RaceToMarrakechDetails() {
  return (
    <section aria-label="Race To Marrakech · Spielplan und Vorgaben" className="space-y-4 rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-sm sm:p-5">
      <div>
        <h2 className="text-xl font-black text-slate-900">Race To Marrakech</h2>
        <p className="mt-1 text-sm leading-relaxed text-slate-600">Christoph Strehl · HCP 5,0 und Vincenzo Königsdorfer · HCP 19,0. Vier Runden vom 3. bis 7. Jänner 2027, jeweils von Gelb.</p>
      </div>
      <div className="space-y-1 text-sm leading-relaxed text-slate-700">
        <p><strong>Netto-Race</strong> Alle vier 18-Loch-Runden zählen zusammen. Stableford mit voller Platzvorgabe.</p>
        <p><strong>Tägliches Matchplay</strong> 75 % der ungerundeten Course-Handicap-Differenz, abschließend auf ganze Schläge gerundet. Enzo erhält die Vorgabe.</p>
        <p>Ein Lochscore zählt für beide Wertungen. Nach der Entscheidung des Matchplays werden die restlichen Löcher für das Netto-Race weitergespielt und erfasst.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {marrakechSchedule.map(date => {
          const course = marrakechCourses.find(course => course.key === date.course)!
          const handicap = marrakechHandicaps(course)
          return (
            <article key={date.day} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-xs font-bold text-emerald-800">{date.day.slice(8)}.01.2027 · {date.start}–{date.end} Uhr</p>
              <h3 className="mt-1 text-sm font-extrabold text-slate-900">{course.name}</h3>
              <p className="mt-1 text-xs text-slate-600">Gelb · {course.distances.reduce((sum, length) => sum + length, 0).toLocaleString("de-DE")} m · Par {course.par} · CR {course.rating.toLocaleString("de-DE")} · Slope {course.slope}</p>
              <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
                <div><dt className="text-[10px] text-slate-600">Netto Christoph</dt><dd className="text-lg font-black text-slate-900">{handicap.christoph}</dd></div>
                <div><dt className="text-[10px] text-slate-600">Netto Enzo</dt><dd className="text-lg font-black text-slate-900">{handicap.enzo}</dd></div>
                <div><dt className="text-[10px] text-slate-600">Match-Vorgabe Enzo</dt><dd className="text-lg font-black text-emerald-800">{handicap.matchStrokes}</dd></div>
              </dl>
            </article>
          )
        })}
      </div>
      <div className="space-y-2">
        {marrakechCourses.map(course => {
          const handicap = marrakechHandicaps(course)
          return (
            <details key={course.key} className="overflow-hidden rounded-xl border border-slate-200">
              <summary className="cursor-pointer px-3 py-3 text-xs font-extrabold text-slate-800">{course.name} · Scorekarte und Vorgabentabelle</summary>
              <p className="px-3 pb-2 text-[10px] text-slate-600">C = Christoph. Netto-Striche mit voller Platzvorgabe. Match-Striche erhält Enzo gegenüber Christoph.</p>
              <table className="w-full table-fixed text-center text-[10px] tabular-nums text-slate-700 sm:text-xs">
                <thead className="bg-slate-100 text-slate-900">
                  <tr>{["Loch", "Par", "SI", "Meter", "Netto C", "Netto E", "Match E"].map(label => <th key={label} className="px-0.5 py-2">{label}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {course.pars.map((par, i) => <tr key={i}>
                    <th scope="row" className="py-1.5">{i + 1}</th><td>{par}</td><td>{course.indexes[i]}</td><td>{course.distances[i]}</td>
                    <td>{getHandicapStrokesOnHole(handicap.christoph, course.indexes[i])}</td>
                    <td>{getHandicapStrokesOnHole(handicap.enzo, course.indexes[i])}</td>
                    <td>{getHandicapStrokesOnHole(handicap.matchStrokes, course.indexes[i])}</td>
                  </tr>)}
                </tbody>
              </table>
            </details>
          )
        })}
      </div>
      <details className="rounded-xl border border-slate-200 p-3 text-xs text-slate-600">
        <summary className="cursor-pointer font-bold text-slate-800">Scorekarten, Vorgaben und Bildquelle</summary>
        <div className="mt-3 space-y-3">
          {marrakechCourses.map(course => (
            <div key={course.key}>
              <p className="font-bold text-slate-800">{course.name}</p>
              <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
                {course.sources.map(source => <a key={source.url} href={source.url} target="_blank" rel="noreferrer" className="underline">{source.label}</a>)}
              </div>
            </div>
          ))}
          <p>Al Maaden wird nach der aktuellen Clubbeschreibung mit Par 73 gespielt. Im Royal Golf ist der 18-Loch-Old-Course vorgesehen, Loch 7 mit Stroke Index 1.</p>
          <p>Hintergrundfoto von Loch 10 des Old Course. <a href="https://royal-golf-marrakech.com/language/en/homepage/" target="_blank" rel="noreferrer" className="underline">Royal Golf Marrakech</a></p>
        </div>
      </details>
    </section>
  )
}
