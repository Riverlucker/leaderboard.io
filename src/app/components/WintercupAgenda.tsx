import { WINTERCUP_PERIODS } from "@/lib/wintercup-planning"
export function WintercupAgenda() {
  const events = [
    ["07.01.2027", "Anmeldeschluss", "Maximal 24 Spieler. Die Einladung wird mit dem bestätigten Beitritt eingelöst."],
    ["08.01.2027", "Auslosung", "Vier Dreier-Partien pro Spieler, acht unterschiedliche Gegner und ein möglichst ausgeglichener Handicap-Mix."],
    ["09.01.2027", "Verfügbarkeiten abschließen", "Mindestens acht verschiedene 3-Stunden-Termine bestätigen; möglichst viele Termine über den Zeitraum verteilen."],
    ["10.01.–27.02.2027", "Vorrunde", "Alle echten Paarungen werden am 10.01. veröffentlicht. Durch die Sperre ist der letzte spielbare Vorrundentag der 24.02."],
    ["25.02., 00:00–28.02., 15:00", "Spielpause", "In diesem Zeitraum kann niemand einen Termin buchen. Alle Uhrzeiten gelten für Wien."],
    ["28.02.–03.03.2027", "Zwischenrunde", "Vier Tage, Beginn am 28.02. erst ab 15 Uhr."],
    ["04.03.–06.03.2027", "Viertelfinale", "Drei Tage vor dem Finaltag."],
    ["07.03.2027", "Finaltag", "Halbfinale und Finale am selben Tag."],
  ]
  return <section className="rounded-3xl border border-slate-200 bg-white/90 p-5 sm:p-7 space-y-6"><div><p className="text-xs font-bold uppercase tracking-widest text-emerald-700">Wintercup 26/27</p><h2 className="mt-1 text-2xl font-black">Agenda</h2></div><ol className="space-y-5">{events.map(([date, title, description]) => <li key={title} className="border-l-2 border-emerald-300 pl-4"><p className="text-xs font-bold text-emerald-700">{date}</p><h3 className="font-extrabold text-slate-900">{title}</h3><p className="mt-1 text-sm text-slate-600">{description}</p></li>)}</ol><div className="rounded-2xl bg-emerald-50 p-4 text-sm text-emerald-950"><h3 className="font-extrabold">Vier Vorrunden-Partien sind zeitlich machbar</h3><p className="mt-2">24 Spieler × 4 Partien ÷ 3 Spieler = <strong>32 Dreier-Partien</strong>. Vom 10.01. bis 24.02. stehen 46 spielbare Tage zur Verfügung. Bei durchschnittlich 1,5 Partien täglich sind das 69 mögliche Partien. Für die benötigten 32 Partien reichen rechnerisch rund 22 Spieltage.</p><p className="mt-2">Entscheidend sind gemeinsame Verfügbarkeiten. Acht Vorschläge sind das Minimum, mehr und gut verteilte Termine helfen bei der Planung.</p></div><p className="text-xs text-slate-500">{WINTERCUP_PERIODS.filter(p => p.roundName.startsWith("Vorrunde")).length} Vorrunden · 3 Stunden je Partie · Alle Zeiten Europe/Vienna.</p></section>
}
