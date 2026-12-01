import {it,expect} from 'vitest'
import {serializeScoreSync} from '../src/lib/score-sync'

it('prüft den gemeinsamen Offline-Modus erneut, bevor wartende Scores oder L7 gesendet werden',async()=>{
  let release!:()=>void, offline=false, sent=0
  const gate=new Promise<void>(resolve=>{release=resolve})
  const first=serializeScoreSync('offline-test',()=>gate)
  const l7=serializeScoreSync('offline-test',async()=>{sent++},()=>!offline)
  const rejected=l7.catch(error=>error.message)
  offline=true
  release()
  await first
  expect(await rejected).toContain('Offline-Modus')
  expect(sent).toBe(0)
  offline=false
  await serializeScoreSync('offline-test',async()=>{sent++},()=>!offline)
  expect(sent).toBe(1)
})

it('ordnet Live-, Bulk- und L7-Anfragen und setzt nach einem Fehler fort',async()=>{
  const order:string[]=[]
  let release!:()=>void
  const gate=new Promise<void>(resolve=>{release=resolve})
  const live=serializeScoreSync('r',async()=>{order.push('live');await gate;throw new Error('offline')})
  const liveResult=live.catch(()=>undefined)
  const bulk=serializeScoreSync('r',async()=>{order.push('bulk');return 2})
  const l7=serializeScoreSync('r',async()=>{order.push('l7');return 3})
  await Promise.resolve();await Promise.resolve()
  expect(order).toEqual(['live'])
  release()
  await liveResult
  expect(await bulk).toBe(2)
  expect(await l7).toBe(3)
  expect(order).toEqual(['live','bulk','l7'])
})
