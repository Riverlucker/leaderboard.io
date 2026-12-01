import {describe,it,expect} from 'vitest'
import {newL7,smartL7,validateL7,summarizeL7,PUTT_BUCKETS,l7Completion} from '../src/lib/l7'

describe('L7-Spezifikation',()=>{
  it('wertet fehlende Distanzen, Entwürfe und ausstehende Übertragungen nicht als vollständig',()=>{
    const entry={values:{...newL7(3,4),totalPutts:1,puttLengths:[null]},grossStrokes:3,saved:true}
    expect(l7Completion(entry,'3',4)).toBe('missing')
    const complete={...entry,values:{...entry.values,puttLengths:[4.5]}}
    expect(l7Completion(complete,'3',4)).toBe('complete')
    expect(l7Completion({...complete,dirty:true},'3',4)).toBe('pending')
    expect(l7Completion({...complete,pending:{}},'3',4)).toBe('pending')
    expect(l7Completion(complete,'4',4)).toBe('missing')
    expect(l7Completion(undefined,'-',4)).toBe('not-played')
    expect(l7Completion({values:{...newL7(4,4),totalPutts:0,puttLengths:[]},grossStrokes:4,saved:true},'4',4)).toBe('complete')
  })
  it('berechnet den Putt-Durchschnitt und Up & Down aus vollständig erfassten Löchern',()=>{
    const stats={...newL7(4,4),totalPutts:1,puttLengths:[4.5],gir:false,girp:true}
    const summary=summarizeL7([{score:4,par:4,stats},{score:5,par:4,stats:{...stats,totalPutts:2,puttLengths:[18,1.5]}}])
    expect(summary.avgPutts).toBe(1.5)
    expect(summary.savePercent).toBe(50)
    expect(summarizeL7([]).avgPutts).toBeNull()
  })
  it('schlägt Putts nur für Par und Birdie vor und wendet die GIR-Regel an',()=>{
    expect(newL7(4,4)).toMatchObject({totalPutts:2,gir:true,girp:true})
    expect(newL7(3,4)).toMatchObject({totalPutts:1,gir:true,girp:true})
    expect(newL7(5,4).totalPutts).toBeNull()
    expect(newL7(null,4).totalPutts).toBeNull()
  })
  it('aktiviert GIRP mit einem zusätzlichen Schlag und schaltet GIR nie automatisch aus',()=>{
    const base={...newL7(5,4),totalPutts:2,gir:false,girp:false}
    expect(smartL7(base,5,4)).toMatchObject({gir:false,girp:true})
    expect(smartL7({...base,gir:true,girp:true},8,4)).toMatchObject({gir:true,girp:true,totalPutts:2})
  })
  it('bereinigt bedingte Felder und bewahrt manuelle GIR-Korrekturen',()=>{
    const data={...newL7(4,4),gir:false,girp:false,puttLengths:[18,1.5],penaltyType:'OffTee',twoChipsLie:'Bunker',bogeyInside100:true}
    expect(validateL7(data,4,4)).toMatchObject({gir:false,girp:false,penaltyType:null,twoChipsLie:null,bogeyInside100:false})
  })
  it('verweigert unvollständige oder manipulierte Längen und fehlende Zusatzangaben',()=>{
    expect(()=>validateL7(newL7(4,4),4,4)).toThrow('Länge')
    expect(()=>validateL7({...newL7(4,4),puttLengths:[18,2]},4,4)).toThrow('Länge')
    expect(()=>validateL7({...newL7(4,4),puttLengths:[18,1.5],penalty:1},4,4)).toThrow('Penalty-Art')
    expect(()=>validateL7({...newL7(4,4),puttLengths:[18,1.5],twoChips:true},4,4)).toThrow('Lage')
    expect(validateL7({...newL7(4,4),totalPutts:0,puttLengths:[]},4,4).totalPutts).toBe(0)
  })
  it('verwendet exakt die sechs Fußwerte der PDF',()=>{
    expect(PUTT_BUCKETS.map(b=>b.value)).toEqual([1.5,4.5,9,18,30,42])
  })
  it('berechnet Ursachen, Putting und Hochrechnung aus ausschließlich übergebenen Löchern',()=>{
    const stats={...newL7(5,4),totalPutts:3,puttLengths:[30,9,1.5],gir:false,girp:true,penalty:1,penaltyType:'OffTee'}
    const summary=summarizeL7([{score:5,par:4,stats},{score:6,par:5,stats:{...stats,puttLengths:[18,4.5,1.5]}}])
    expect(summary).toMatchObject({n:2,threePutts:2,lagProblems:1,shortProblems:1,par5Bogeys:1,offTee:2,shortHoled:2})
    expect(summary.targets.find(t=>t.label==='3-Putts')?.value).toBe(18)
    expect(summarizeL7([{score:7,par:4,stats:{...stats,totalPutts:4,puttLengths:[42,18,4.5,1.5]}}]).threePutts).toBe(0)
  })
})
