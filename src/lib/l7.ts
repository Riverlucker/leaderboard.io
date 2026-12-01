export const PUTT_BUCKETS = [
  { label: '< 1 Schritt', value: 1.5 }, { label: '1–2 Schritte', value: 4.5 },
  { label: '2–4 Schritte', value: 9 }, { label: '4–8 Schritte', value: 18 },
  { label: '8–12 Schritte', value: 30 }, { label: '12+ Schritte', value: 42 },
] as const

export interface L7Values {
  totalPutts: number | null
  puttLengths: (number | null)[]
  gir: boolean
  girp: boolean
  penalty: number
  penaltyType: string | null
  twoChips: boolean
  twoChipsLie: string | null
  bogeyInside100: boolean
  mentalMistake: boolean
  notes: string
}

export function newL7(score: number | null, par: number): L7Values {
  const diff = score == null ? null : score - par
  const totalPutts = diff === 0 ? 2 : diff === -1 ? 1 : null
  return smartL7({ totalPutts, puttLengths: Array(totalPutts ?? 0).fill(null), gir: false, girp: false,
    penalty: 0, penaltyType: null, twoChips: false, twoChipsLie: null,
    bogeyInside100: false, mentalMistake: false, notes: '' }, score, par)
}

// Match the Hub's equality rules: automatically enable, never automatically disable GIR/GIRP.
export function smartL7(values: L7Values, score: number | null, par: number): L7Values {
  const diff = score == null ? null : score - par
  const gir = values.gir || (diff != null && values.totalPutts === diff + 2)
  return { ...values, gir, girp: values.girp || gir || (diff != null && values.totalPutts === diff + 1),
    bogeyInside100: diff != null && diff >= 1 && values.bogeyInside100 }
}

export function validateL7(raw: L7Values, score: number, par: number): L7Values & { totalPutts: number; puttLengths: number[] } {
  if (!raw || typeof raw !== 'object') throw new Error('Ungültige L7-Eingabe.')
  const totalPutts = raw.totalPutts
  if (!Number.isInteger(totalPutts) || totalPutts == null || totalPutts < 0 || totalPutts > 4) throw new Error('Bitte 0 bis 4 Putts auswählen.')
  if (!Array.isArray(raw.puttLengths) || raw.puttLengths.length !== totalPutts || raw.puttLengths.some(v => !PUTT_BUCKETS.some(b => b.value === v))) throw new Error('Bitte für jeden Putt eine Länge auswählen.')
  for (const key of ['gir','girp','twoChips','bogeyInside100','mentalMistake'] as const) {
    if (typeof raw[key] !== 'boolean') throw new Error('Ungültige L7-Auswahl.')
  }
  if (raw.penalty !== 0 && raw.penalty !== 1) throw new Error('Penalty muss 0 oder 1 sein.')
  if (raw.penalty && !['OffTee','Other'].includes(raw.penaltyType ?? '')) throw new Error('Bitte die Penalty-Art auswählen.')
  if (raw.twoChips && !['Fairway','Rough','Bunker'].includes(raw.twoChipsLie ?? '')) throw new Error('Bitte die Lage des ersten Chips auswählen.')
  if (typeof raw.notes !== 'string' || raw.notes.length > 2000) throw new Error('Notizen dürfen maximal 2000 Zeichen lang sein.')
  return { totalPutts, puttLengths: raw.puttLengths as number[], gir: raw.gir, girp: raw.gir || raw.girp,
    penalty: raw.penalty, penaltyType: raw.penalty ? raw.penaltyType : null,
    twoChips: raw.twoChips, twoChipsLie: raw.twoChips ? raw.twoChipsLie : null,
    bogeyInside100: score > par && raw.bogeyInside100, mentalMistake: raw.mentalMistake, notes: raw.notes.trim() }
}

export interface L7SummaryHole { score: number; par: number; stats: L7Values }
export interface L7CompletionEntry {values:L7Values;grossStrokes:number;saved?:boolean;dirty?:boolean;pending?:unknown}
export function l7Completion(entry:L7CompletionEntry|undefined, scoreValue:string, par:number):'complete'|'missing'|'pending'|'not-played' {
  if(scoreValue==='-'||scoreValue==='/') return 'not-played'
  if(!/^\d+$/.test(scoreValue)||!entry||entry.grossStrokes!==Number(scoreValue)) return 'missing'
  try {validateL7(entry.values,Number(scoreValue),par)} catch {return 'missing'}
  if(entry.pending||entry.dirty) return 'pending'
  return entry.saved?'complete':'missing'
}
export function summarizeL7(holes: L7SummaryHole[]) {
  const n = holes.length
  const count = (test: (h: L7SummaryHole) => boolean) => holes.filter(test).length
  const per18 = (value: number) => n ? value * 18 / n : 0
  const threePutts = count(h => h.stats.totalPutts === 3)
  const twoChips = count(h => h.stats.twoChips)
  const penalties = holes.reduce((sum,h) => sum + h.stats.penalty, 0)
  const par5Bogeys = count(h => h.par === 5 && h.score === 6)
  const gir = count(h => h.stats.gir), girp = count(h => h.stats.gir || h.stats.girp)
  const noGir = holes.filter(h => !h.stats.gir)
  const putting = PUTT_BUCKETS.map(b => {
    let tried = 0, holed = 0, close = 0
    for (const h of holes) h.stats.puttLengths.forEach((v,i,a) => {
      if (v !== b.value) return
      tried++
      if (i === a.length - 1) holed++
      if (i === a.length - 1 || a[i+1] === 1.5) close++
    })
    return { ...b, tried, holed, close }
  })
  return { n, avgPutts:n?holes.reduce((sum,h)=>sum+(h.stats.totalPutts??0),0)/n:null, scoreVsPar: holes.reduce((s,h) => s + h.score - h.par, 0), threePutts, twoChips, penalties, par5Bogeys, gir, girp,
    distribution: [count(h => h.score-h.par <= -2), ...[-1,0,1,2].map(d => count(h => h.score-h.par === d)), count(h => h.score-h.par >= 3)],
    lagProblems: count(h => h.stats.totalPutts === 3 && (h.stats.puttLengths[1] ?? 0) > 4.92),
    shortProblems: count(h => h.stats.totalPutts === 3 && h.stats.puttLengths[1] != null && h.stats.puttLengths[1]! <= 4.92),
    unknownProblems: count(h => h.stats.totalPutts === 3 && h.stats.puttLengths[1] == null),
    chipLies: ['Fairway','Rough','Bunker'].map(lie => ({lie, count: count(h => h.stats.twoChips && h.stats.twoChipsLie === lie)})),
    offTee: count(h => h.stats.penalty === 1 && h.stats.penaltyType === 'OffTee'),
    otherPenalty: count(h => h.stats.penalty === 1 && h.stats.penaltyType === 'Other'),
    savePercent: noGir.length ? 100 * noGir.filter(h => h.score <= h.par).length / noGir.length : null,
    putting, shortHoled: putting.slice(0,2).reduce((s,b) => s+b.holed,0),
    lagTried: putting.slice(2).reduce((s,b) => s+b.tried,0), lagClose: putting.slice(2).reduce((s,b) => s+b.close,0),
    mental: count(h => h.stats.mentalMistake),
    targets: [
      {label:'3-Putts', value:per18(threePutts), target:1.25, min:false},
      {label:'Two Chips', value:per18(twoChips), target:0.3, min:false},
      {label:'Penalty', value:per18(penalties), target:0.9, min:false},
      {label:'Bogey auf Par 5', value:per18(par5Bogeys), target:1.3, min:false},
      {label:'GIR', value:per18(gir), target:6.3, min:true}, {label:'GIRP', value:per18(girp), target:14, min:true},
    ] }
}
