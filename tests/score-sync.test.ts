import {it,expect} from 'vitest'
import {serializeScoreSync} from '../src/lib/score-sync'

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
