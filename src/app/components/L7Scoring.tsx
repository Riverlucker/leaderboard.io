"use client"

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { loadL7Round, setL7Enabled, saveL7Score } from '@/app/actions/l7'
import { serializeScoreSync } from '@/lib/score-sync'
import { newL7, smartL7, validateL7, PUTT_BUCKETS, summarizeL7, l7Completion, type L7Values } from '@/lib/l7'
import { getRoundHoleInfo } from '@/lib/scoring'

type Hole = {id:string; number:number; par:number; strokeIndex:number}
type Player = {id:string; dummyName?:string|null; user?:{name?:string|null; email?:string|null}; l7Settings?:{roundId:string; enabled:boolean}[]; scores?:{holeId:string;roundId:string;grossStrokes:number|null;status:string|null;updatedAt?:Date|string}[]}
type Round = {id:string; competitionId:string; holesPlayed:number[]; course:{holes:Hole[]}; ninePreset?:string|null}
type Pending = {values:L7Values; revision:number; mutationId:string; grossStrokes:number}
type Entry = {values:L7Values; revision:number; grossStrokes:number; dirty:boolean; pending?:Pending; error?:string; saved?:boolean}
type Entries = Record<string,Entry>
const keyFor = (playerId:string,holeId:string) => `${playerId}:${holeId}`
const nameFor = (p:Player) => p.user?.name || p.user?.email || p.dummyName || 'Spieler'
const messageFor = (e:unknown) => e instanceof Error ? e.message : 'Speichern fehlgeschlagen. Bitte erneut versuchen.'
const L7Context = createContext<{
  entries:Entries; open:string|null; setOpen:(key:string|null)=>void; ready:boolean; loadingError:string;
  edit:(key:string,values:L7Values,score:number)=>void;
  refresh:()=>Promise<void>;
  restoreServer:(key:string)=>Promise<void>;
  offlineMode:boolean; setOfflineMode:(value:boolean)=>void; canSync:()=>boolean;
} | null>(null)

export function L7Toggle({competitionId,roundId,participant,onSaved}:{competitionId:string;roundId:string;participant:Player;onSaved:()=>void}) {
  const serverEnabled = participant.l7Settings?.some(s => s.roundId === roundId && s.enabled) ?? false
  const [optimistic,setOptimistic] = useState<{source:boolean;value:boolean;roundId:string}|null>(null)
  const enabled=optimistic?.roundId===roundId && optimistic.source===serverEnabled ? optimistic.value : serverEnabled
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState('')
  return <div className="px-2 pb-2">
    <label className="flex items-center gap-2 text-xs font-semibold text-[#163a63]">
      <input type="checkbox" checked={enabled} disabled={busy} onChange={async e => {
        const next=e.target.checked; setOptimistic({source:serverEnabled,value:next,roundId}); setBusy(true); setError('')
        try { await setL7Enabled(competitionId,roundId,participant.id,next); onSaved() }
        catch(e) {setOptimistic(null); setError(messageFor(e))} finally {setBusy(false)}
      }} className="h-4 w-4" /> L7 tracken {busy && <span>– wird gespeichert…</span>}
    </label>
    {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
  </div>
}

export function L7Provider({round,players,userId,onSaved,children,summaryMode=false}:{round:Round;players:Player[];userId:string;onSaved:()=>void;children:ReactNode;summaryMode?:boolean}) {
  const [entries,setEntries] = useState<Entries>({})
  const entriesRef = useRef<Entries>({})
  const [ready,setReady] = useState(false)
  const [loadingError,setLoadingError] = useState('')
  const [open,setOpen] = useState<string|null>(null)
  const [manualOffline,setManualOffline]=useState(false)
  const [online,setOnline]=useState(true)
  const offlineMode=manualOffline||!online
  const offlineRef=useRef(offlineMode)
  const offlineRestored=useRef(false)
  const canSync=useCallback(()=>offlineRestored.current&&!offlineRef.current&&navigator.onLine,[])
  const setOfflineMode=(value:boolean)=>{
    offlineRef.current=value||!navigator.onLine
    setManualOffline(value)
    try {localStorage.setItem(`leaderboard_scoring_offline_${round.id}`,String(value))} catch { /* Memory still preserves the shared mode. */ }
  }
  useEffect(()=>{offlineRef.current=offlineMode},[offlineMode])
  useEffect(()=>{
    const update=()=>setOnline(navigator.onLine)
    queueMicrotask(update)
    window.addEventListener('online',update);window.addEventListener('offline',update)
    return ()=>{window.removeEventListener('online',update);window.removeEventListener('offline',update)}
  },[])
  const mounted = useRef(true)
  const flushing = useRef(false)
  const storageKey = `leaderboard_l7_v1_${userId}_${round.id}`
  const playerIds = players.map(p=>p.id).join(',')
  const scoreVersion=players.map(p=>p.scores?.filter(s=>s.roundId===round.id).map(s=>`${s.holeId}/${s.grossStrokes}/${s.status}/${s.updatedAt}`).join(';')).join('|')
  const previousScoreVersion=useRef(scoreVersion)
  const allowedPlayers = useRef(players)
  const savedCallback=useRef(onSaved)
  useEffect(()=>{allowedPlayers.current=players;savedCallback.current=onSaved},[players,onSaved])
  const write = useCallback((update:(prev:Entries)=>Entries) => {
    const next=update(entriesRef.current)
    // Persist before publishing the new state, including in-flight acknowledgements after unmount.
    localStorage.setItem(storageKey,JSON.stringify(next))
    entriesRef.current=next
    if(mounted.current) setEntries(next)
  },[storageKey])
  const refresh = useCallback(async () => {
    try {
      const rows=await loadL7Round(round.competitionId,round.id,playerIds.split(',').filter(Boolean))
      if(!mounted.current) return
      write(prev => {
        const next={...prev}
        const existing=new Set(rows.filter(r=>r.stats && r.grossStrokes!=null && !r.status).map(r=>keyFor(r.participantId,r.holeId)))
        for(const [key,entry] of Object.entries(next)) if(entry.saved && !entry.dirty && !entry.pending && !existing.has(key)) delete next[key]
        for(const row of rows) {
          const key=keyFor(row.participantId,row.holeId)
          if(!row.stats || row.grossStrokes == null || row.status || next[key]?.dirty || next[key]?.pending) continue
          next[key]={values:row.stats, revision:row.stats.revision, grossStrokes:row.grossStrokes, dirty:false, saved:true}
        }
        return next
      })
      setLoadingError('')
    } catch(e) { if(mounted.current) setLoadingError(messageFor(e)) }
    finally {if(mounted.current) setReady(true)}
  },[round.competitionId,round.id,playerIds,write])
  useEffect(()=>{
    if(previousScoreVersion.current!==scoreVersion) {previousScoreVersion.current=scoreVersion;void refresh()}
  },[scoreVersion,refresh])
  useEffect(() => {
    mounted.current=true
    const restore=async()=>{
    await Promise.resolve()
    if(!mounted.current) return
    try {
      const manual=localStorage.getItem(`leaderboard_scoring_offline_${round.id}`)==='true'
      offlineRef.current=manual||!navigator.onLine
      offlineRestored.current=true
      setManualOffline(manual)
      const cached=JSON.parse(localStorage.getItem(storageKey) || '{}')
      if(cached && typeof cached==='object' && !Array.isArray(cached)) {
        entriesRef.current=cached; setEntries(cached)
      }
    } catch {offlineRestored.current=true;setLoadingError('Lokaler L7-Speicher nicht verfügbar. Bitte Browserspeicher freigeben.')}
    await refresh()
    }
    void restore()
    return () => {mounted.current=false}
  },[storageKey,refresh,round.id])

  const flush = useCallback(async () => {
    if(flushing.current || offlineRef.current || !navigator.onLine) return
    flushing.current=true
    try {
      for(const [key,entry] of Object.entries(entriesRef.current)) {
        const pending=entry.pending
        if(!pending) continue
        const [participantId,holeId]=key.split(':')
        if(!allowedPlayers.current.some(p=>p.id===participantId && p.l7Settings?.some(s=>s.roundId===round.id && s.enabled))) continue
        try {
          const result=await serializeScoreSync(round.id,()=>saveL7Score(round.competitionId,{participantId,roundId:round.id,holeId,
            grossStrokes:pending.grossStrokes,status:null,l7:pending}),canSync)
          if(!result.ok) throw new Error(result.error)
          write(prev => {
            const current=prev[key]
            if(current?.pending?.mutationId!==pending.mutationId) return prev
            const {pending:_pending,error:_error,...rest}=current
            void _pending; void _error
            return {...prev,[key]:{...rest,revision:pending.revision+1,saved:true}}
          })
          savedCallback.current()
        } catch(e) {
          write(prev => {
            const current=prev[key]
            if(current?.pending?.mutationId!==pending.mutationId) return prev
            if(current.grossStrokes!==pending.grossStrokes) {
              const {pending:_pending,...rest}=current
              void _pending
              return {...prev,[key]:{...rest,dirty:true,error:undefined}}
            }
            return {...prev,[key]:{...current,error:messageFor(e)}}
          })
        }
      }
    } finally {flushing.current=false}
  },[round.id,round.competitionId,write,canSync])
  useEffect(() => {
    if(!ready||offlineMode) return
    void flush()
    const timer=setInterval(()=>void flush(),15000)
    const online=()=>{void flush(); void refresh()}
    window.addEventListener('online',online)
    const warn=(e:BeforeUnloadEvent)=>{
      if(Object.values(entriesRef.current).some(v=>v.dirty||v.pending)) {e.preventDefault(); e.returnValue=''}
    }
    window.addEventListener('beforeunload',warn)
    return ()=>{clearInterval(timer);window.removeEventListener('online',online);window.removeEventListener('beforeunload',warn)}
  },[ready,offlineMode,flush,refresh])
  const edit = (key:string,values:L7Values,score:number) => write(prev=>({...prev,[key]:{
    ...prev[key],values,grossStrokes:score,revision:prev[key]?.revision??0,dirty:true,error:undefined,
  }}))
  useEffect(()=>{
    if(!ready) return
    const timer=setTimeout(()=>{
      const prepared:Record<string,Pending>={}
      for(const [key,entry] of Object.entries(entriesRef.current)) {
        if(!entry.dirty||entry.pending) continue
        const [participantId,holeId]=key.split(':')
        if(!allowedPlayers.current.some(p=>p.id===participantId&&p.l7Settings?.some(s=>s.roundId===round.id&&s.enabled))) continue
        const hole=round.course.holes.find(h=>h.id===holeId)
        if(!hole) continue
        try {
          const values=validateL7(entry.values,entry.grossStrokes,getRoundHoleInfo(round,hole.number)?.par??hole.par)
          prepared[key]={values,revision:entry.revision,mutationId:crypto.randomUUID(),grossStrokes:entry.grossStrokes}
        } catch { /* Incomplete input remains a local draft and is marked as missing. */ }
      }
      if(!Object.keys(prepared).length) return
      try {
        write(prev=>{
          const next={...prev}
          for(const [key,pending] of Object.entries(prepared)) next[key]={...next[key],pending,dirty:false,error:undefined}
          return next
        })
        void flush()
      } catch(error) {setLoadingError(messageFor(error))}
    },2000)
    return ()=>clearTimeout(timer)
  },[entries,ready,round,write,flush])
  const pendingCount=Object.values(entries).filter(e=>e.pending).length
  const dirtyCount=Object.values(entries).filter(e=>e.dirty).length
  const restoreServer=async(key:string)=>{
    const rows=await loadL7Round(round.competitionId,round.id,playerIds.split(',').filter(Boolean))
    const row=rows.find(r=>keyFor(r.participantId,r.holeId)===key)
    write(prev=>{
      const next={...prev}
      if(row?.stats && row.grossStrokes!=null && !row.status) next[key]={values:row.stats,revision:row.stats.revision,grossStrokes:row.grossStrokes,dirty:false,saved:true}
      else delete next[key]
      return next
    })
    savedCallback.current()
  }
  return <L7Context.Provider value={{entries,open,setOpen,ready,loadingError,edit,refresh,restoreServer,offlineMode,setOfflineMode,canSync}}>
    {children}
    {(pendingCount>0 || dirtyCount>0) && <p role="status" className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900">
      L7: {pendingCount>0 && `${pendingCount} Übertragung(en) ausstehend. `}{dirtyCount>0 && `${dirtyCount} lokale Entwürfe. Vollständige Angaben werden automatisch gespeichert. `}Du kannst später fortsetzen.
    </p>}
    {!summaryMode && <L7Summary round={round} players={players} />}
  </L7Context.Provider>
}

const choiceClass=(selected:boolean) => `min-h-10 rounded-lg border px-2 py-2 text-xs font-bold ${selected ? 'border-[#163a63] bg-[#163a63] text-[#c9a227]' : 'border-slate-300 bg-white text-[#163a63] hover:bg-slate-50'}`

export function useScoringOffline() {
  const ctx=useContext(L7Context)
  if(!ctx) throw new Error('Score-Eingabe benötigt den gemeinsamen Speicher-Kontext.')
  return {isOfflineMode:ctx.offlineMode,setIsOfflineMode:ctx.setOfflineMode,canSync:ctx.canSync}
}

export function useL7Navigation() {
  const ctx=useContext(L7Context)
  return (playerId:string,holeId:string)=>{
    ctx?.setOpen(keyFor(playerId,holeId))
    requestAnimationFrame(()=>document.getElementById(`l7-${keyFor(playerId,holeId)}`)?.scrollIntoView({block:'nearest',behavior:'smooth'}))
  }
}

export function L7HoleStatus({round,players,hole,scoreValues}:{round:Round;players:Player[];hole:Hole|undefined;scoreValues:Record<string,string>}) {
  const ctx=useContext(L7Context)
  const enabled=players.filter(p=>p.l7Settings?.some(s=>s.roundId===round.id&&s.enabled))
  if(!ctx||!hole||!enabled.length) return null
  if(!ctx.ready) return <span aria-label="L7 wird geladen" className="text-[9px] text-slate-400">…</span>
  const statuses=enabled.map(p=>l7Completion(ctx.entries[keyFor(p.id,hole.id)],scoreValues[p.id]||'',getRoundHoleInfo(round,hole.number)?.par??hole.par))
  if(!enabled.some(p=>/^\d+$/.test(scoreValues[p.id]||''))) return <span aria-label="L7 noch nicht fällig" className="text-[9px] text-slate-400">–</span>
  const complete=statuses.every(s=>s==='complete'||s==='not-played')
  const pending=!complete&&statuses.every(s=>s==='complete'||s==='pending'||s==='not-played')
  const label=complete?'L7 vollständig':pending?'L7 Übertragung ausstehend':'L7 fehlt oder unvollständig'
  return <span aria-label={label} title={label} className={`rounded bg-white/90 px-0.5 text-[10px] font-black ${complete?'text-emerald-700':pending?'text-amber-700':'text-red-600'}`}>{complete?'✓':pending?'…':'✕'}</span>
}

export function L7Editor({round,player,hole,scoreValue}:{round:Round;player:Player;hole:Hole;scoreValue:string}) {
  const ctx=useContext(L7Context)
  const enabled=player.l7Settings?.some(s=>s.roundId===round.id && s.enabled)
  if(!ctx || !enabled) return null
  return <L7EditorBody round={round} player={player} hole={hole} scoreValue={scoreValue} />
}

export function L7OpenButton({playerId,holeId,onSelect}:{playerId:string;holeId:string;onSelect:()=>void}) {
  const ctx=useContext(L7Context)
  return <button type="button" className="min-h-8 text-xs font-bold text-[#163a63]" onClick={()=>{
    onSelect()
    const key=keyFor(playerId,holeId)
    ctx?.setOpen(ctx.open===key?null:key)
    document.getElementById(`l7-${key}`)?.scrollIntoView({block:'nearest',behavior:'smooth'})
  }}>L7 ▾</button>
}

function L7EditorBody({round,player,hole,scoreValue}:{round:Round;player:Player;hole:Hole;scoreValue:string}) {
  const ctx=useContext(L7Context)!
  const key=keyFor(player.id,hole.id)
  const score=/^\d+$/.test(scoreValue)?Number(scoreValue):null
  const par=getRoundHoleInfo(round,hole.number)?.par??hole.par
  const entry=ctx.entries[key]
  const values=entry?.values??newL7(score,par)
  const expanded=ctx.open===key
  const [formError,setFormError]=useState('')
  // Only react to score changes, preserving explicit corrections and putt counts.
  useEffect(()=>{
    if(ctx.ready && entry && score!=null && entry.grossStrokes!==score) {
      queueMicrotask(()=>{try {ctx.edit(key,smartL7(entry.values,score,par),score)} catch(e) {setFormError(messageFor(e))}})
    }
  },[ctx,entry,key,score,par])
  function change(patch:Partial<L7Values>,smart=false) {
    if(score==null) return
    setFormError('')
    let next={...values,...patch}
    if(smart) next=smartL7(next,score,par)
    try {ctx.edit(key,next,score)} catch(e) {setFormError(messageFor(e))}
  }
  function toggle(label:string,field:'penalty'|'twoChips'|'bogeyInside100'|'gir'|'girp'|'mentalMistake',disabled=false) {
    const selected=Boolean(values[field])
    return <button type="button" aria-pressed={selected} disabled={disabled} onClick={()=>{
      if(field==='penalty') change({penalty:selected?0:1,penaltyType:null})
      else if(field==='twoChips') change({twoChips:!selected,twoChipsLie:null})
      else if(field==='gir') change({gir:!selected,girp:!selected?true:values.girp})
      else if(field==='girp') change({girp:!selected,gir:selected?false:values.gir})
      else change({[field]:!selected})
    }} className={`${choiceClass(selected)} disabled:opacity-40`}>{label}{selected?' ✓':''}</button>
  }
  return <div id={`l7-${key}`} className="mt-3 border-t border-slate-200 pt-2 text-left">
    <button type="button" aria-expanded={expanded} onClick={()=>{ctx.setOpen(expanded?null:key);setFormError('')}} className="flex min-h-10 w-full items-center justify-between text-xs font-bold text-[#163a63]">
      <span>L7 {expanded?'▴':'▾'}</span><span>{entry?.pending?'Übertragung ausstehend':entry?.dirty?'Entwurf':entry?.saved?'Gespeichert':'Statistik ergänzen'}</span>
    </button>
    {expanded && <div className="space-y-3 rounded-xl bg-slate-50 p-3">
      {!ctx.ready ? <p role="status" className="text-xs">L7 wird geladen…</p> : score==null ? <p className="text-xs">Bitte zuerst einen numerischen Score eingeben. Für gestrichene oder nicht gespielte Löcher bleibt eine vorhandene Statistik erhalten, wird aber nicht ausgewertet.</p> : <>
        {ctx.loadingError && <p role="alert" className="text-xs text-amber-800">{ctx.loadingError} <button type="button" className="underline" onClick={()=>void ctx.refresh()}>Erneut laden</button></p>}
        <fieldset className="space-y-3">
          <legend className="mb-1 text-xs font-bold text-[#163a63]">Putts</legend>
          <div className="grid grid-cols-5 gap-1">{[0,1,2,3,4].map(n=><button type="button" key={n} aria-pressed={values.totalPutts===n} onClick={()=>change({totalPutts:n,puttLengths:Array.from({length:n},(_,i)=>values.puttLengths[i]??null)},true)} className={choiceClass(values.totalPutts===n)}>{n}</button>)}</div>
          {!entry && values.totalPutts!=null && <p className="text-[11px] text-slate-600">{values.totalPutts} {values.totalPutts===1?'Putt':'Putts'} vorgeschlagen – bitte prüfen.</p>}
          {values.totalPutts===3 && <p className="text-xs font-bold text-red-700">3-Putt erkannt</p>}
          {values.puttLengths.map((length,i)=><div key={i}>
            <p className="mb-1 text-xs font-semibold">Putt {i+1} · {i===values.puttLengths.length-1?'eingelocht':'weiter'}</p>
            <div className="grid grid-cols-3 gap-1 sm:grid-cols-6">{PUTT_BUCKETS.map(b=><button type="button" key={b.value} aria-pressed={length===b.value} onClick={()=>change({puttLengths:values.puttLengths.map((v,j)=>j===i?b.value:v)})} className={choiceClass(length===b.value)}>{b.label}</button>)}</div>
          </div>)}
          <div className="grid grid-cols-3 gap-1">{toggle('Penalty','penalty')}{toggle('Two Chips','twoChips')}{toggle('Bogey<100','bogeyInside100',score<=par)}</div>
          {values.penalty===1 && <div><p className="mb-1 text-xs">Penalty: Woher?</p><div className="grid grid-cols-2 gap-1">{['OffTee','Other'].map(v=><button type="button" key={v} aria-pressed={values.penaltyType===v} onClick={()=>change({penaltyType:v})} className={choiceClass(values.penaltyType===v)}>{v==='OffTee'?'Off Tee':'Other'}</button>)}</div></div>}
          {values.twoChips && <div><p className="mb-1 text-xs">Erster Chip: Lage</p><div className="grid grid-cols-3 gap-1">{['Fairway','Rough','Bunker'].map(v=><button type="button" key={v} aria-pressed={values.twoChipsLie===v} onClick={()=>change({twoChipsLie:v})} className={choiceClass(values.twoChipsLie===v)}>{v}</button>)}</div></div>}
          <div className="grid grid-cols-2 gap-1">{toggle('GIR','gir')}{toggle('GIRP','girp')}</div>
          <div>{toggle('Mental Mistake','mentalMistake')}</div>
          <details open={values.notes?true:undefined}><summary className="cursor-pointer py-2 text-xs font-semibold">+ Notiz hinzufügen</summary><textarea aria-label="L7 Lochnotiz" maxLength={2000} value={values.notes} onChange={e=>change({notes:e.target.value})} className="w-full rounded-lg border border-slate-300 bg-white p-2 text-sm" rows={2}/></details>
        </fieldset>
        {(formError||entry?.error) && <div role="alert" className="text-xs text-red-700"><p>{formError||entry?.error}</p>{entry?.error?.includes('anderswo geändert') && <button type="button" className="mt-2 min-h-10 font-semibold underline" onClick={async()=>{try {await ctx.restoreServer(key);setFormError('')}catch(e){setFormError(messageFor(e))}}}>Serverstand laden und lokalen L7-Entwurf ersetzen</button>}</div>}
        <p role="status" className={`text-xs ${entry?.pending||entry?.dirty?'text-amber-800':'text-emerald-800'}`}>
          {entry?.pending?'Lokal gesichert · automatische Übertragung ausstehend':entry?.dirty?'Lokal gesichert · vollständige Angaben werden automatisch gespeichert':entry?.saved?'Im Leaderboard gespeichert':'Angaben werden automatisch gespeichert'}
        </p>
      </>}
    </div>}
  </div>
}

export function L7Summary({round,players,expanded=false,scoreFor,onSelectHole}:{round:Round;players:Player[];expanded?:boolean;scoreFor?:(playerId:string,holeId:string)=>string;onSelectHole?:(holeNumber:number,playerId:string)=>void}) {
  const ctx=useContext(L7Context)!
  const enabled=players.filter(p=>p.l7Settings?.some(s=>s.roundId===round.id&&s.enabled))
  if(!enabled.length) return null
  return <details open={expanded?true:undefined} className="rounded-xl border border-slate-200 bg-white p-3 text-[#163a63]">
    <summary className="cursor-pointer py-1 text-sm font-bold">L7-Rundenüberblick</summary>
    <p className="mt-2 text-xs text-slate-600">Kennzahlen aus vollständig erfassten Löchern, einschließlich lokal gespeicherter Offline-Angaben. Fehlende Putt-Distanzen zählen als unvollständig.</p>
    {enabled.map(p=>{
      const activeHoles=round.holesPlayed.flatMap(number=>round.course.holes.filter(h=>h.number===number))
      const statusFor=(h:Hole)=>{
        const score=p.scores?.find(s=>s.roundId===round.id&&s.holeId===h.id)
        const value=scoreFor?scoreFor(p.id,h.id):score?.status==='NOT_PLAYED'?'-':score?.status==='WIPED'?'/':score?.grossStrokes==null?'':String(score.grossStrokes)
        return l7Completion(ctx.entries[keyFor(p.id,h.id)],value,getRoundHoleInfo(round,h.number)?.par??h.par)
      }
      const missing=activeHoles.filter(h=>statusFor(h)==='missing')
      const pending=activeHoles.filter(h=>statusFor(h)==='pending')
      const holes=activeHoles.flatMap(h=>{
        const e=ctx.entries[keyFor(p.id,h.id)]
        return e && ['complete','pending'].includes(statusFor(h)) ? [{score:e.grossStrokes,par:getRoundHoleInfo(round,h.number)?.par??h.par,stats:e.values}] : []
      })
      const s=summarizeL7(holes)
      return <section key={p.id} className="mt-4 border-t border-slate-200 pt-3">
        <h4 className="text-sm font-bold">{nameFor(p)} · {s.n}/{round.holesPlayed.length} Löcher erfasst {s.n<round.holesPlayed.length?'· unvollständig':''}</h4>
        {!ctx.ready?<p role="status" className="mt-2 text-xs">L7 wird geladen…</p>:missing.length>0?<div className="mt-2"><p className="text-xs font-semibold text-red-700">L7 fehlt / unvollständig auf Loch:</p><div className="mt-1 flex flex-wrap gap-1">{missing.map(h=><button type="button" key={h.id} disabled={!onSelectHole} onClick={()=>onSelectHole?.(h.number,p.id)} title="Statistik ergänzen" className="min-h-9 min-w-9 rounded-lg border border-red-200 bg-red-50 px-2 text-xs font-bold text-red-700">{h.number} ✕</button>)}</div></div>:<p className="mt-2 text-xs text-emerald-700">✓ L7 vollständig erfasst für alle gespielten Löcher</p>}
        {pending.length>0&&<p role="status" className="mt-2 text-xs text-amber-800">Lokal erfasst · automatische Übertragung ausstehend: Loch {pending.map(h=>h.number).join(', ')}</p>}
        {!s.n?<p className="mt-2 text-xs">Noch keine gespeicherten L7-Statistiken.</p>:<>
          <div className="mt-2 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
            <span>Avg Putts / Hole: {s.avgPutts?.toFixed(2)??'–'}</span>
            <span>Score vs. Par: {s.scoreVsPar>0?'+':''}{s.scoreVsPar}</span><span>3-Putts: {s.threePutts}</span><span>GIR: {s.gir} ({(100*s.gir/s.n).toFixed(0)} %)</span><span>GIRP: {s.girp} ({(100*s.girp/s.n).toFixed(0)} %)</span>
            <span>Two Chips: {s.twoChips}</span><span>Penalties: {s.penalties}</span><span>Up & Down: {s.savePercent==null?'–':`${s.savePercent.toFixed(0)} %`}</span><span>Mental Mistakes: {s.mental}</span>
          </div>
          <p className="mt-2 text-xs">Eagle− / Birdie / Par / Bogey / Double / Double+: {s.distribution.join(' / ')}</p>
          <p className="mt-2 text-xs">3-Putt-Ursache: Lag {s.lagProblems}, kurzer Putt {s.shortProblems}, unbekannt {s.unknownProblems}. Two Chips: {s.chipLies.map(v=>`${v.lie} ${v.count}`).join(', ')}. Penalty: Off Tee {s.offTee}, Other {s.otherPenalty}. Bogey auf Par 5: {s.par5Bogeys}.</p>
          <details className="mt-3 text-xs"><summary className="cursor-pointer font-semibold">Putting nach Distanz</summary><table className="mt-2 w-full text-left"><thead><tr><th>Distanz</th><th>Versucht</th><th>Eingelocht</th></tr></thead><tbody>{s.putting.map(b=><tr key={b.value}><td className="py-1">{b.label}</td><td>{b.tried}</td><td>{b.holed}</td></tr>)}</tbody></table><p className="mt-2">Kurze Putts eingelocht: {s.shortHoled}. Lag-Putts eingelocht / innerhalb 1 Schritt: {s.lagClose}/{s.lagTried}.</p></details>
          <details className="mt-3 text-xs"><summary className="cursor-pointer font-semibold">Hcp-10-Vergleich · hochgerechnet auf 18 Loch</summary><p className="my-2">Basis: {s.n} erfasste Löcher{s.n<round.holesPlayed.length||pending.length?' – vorläufig':''}.</p><div className="grid gap-1 sm:grid-cols-2">{s.targets.map(t=><p key={t.label}>{t.label}: {t.value.toFixed(2)} / Ziel {t.min?'≥':'≤'} {t.target} · {(t.min?t.value>=t.target:t.value<=t.target)?'erreicht':'dranbleiben'}</p>)}</div></details>
        </>}
      </section>
    })}
  </details>
}
