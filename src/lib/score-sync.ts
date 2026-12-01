// Keep requests ordered when score-entry components unmount during a mode switch.
const pendingRounds = new Map<string, Promise<unknown>>()
export function serializeScoreSync<T>(roundId:string, work:()=>Promise<T>, canSend:()=>boolean=()=>true):Promise<T> {
  const previous=pendingRounds.get(roundId)??Promise.resolve()
  const result=previous.catch(()=>undefined).then(()=>{
    if(!canSend()) throw new Error('Offline-Modus aktiv. Eingaben bleiben lokal gesichert.')
    return work()
  })
  pendingRounds.set(roundId,result)
  const clear=()=>{if(pendingRounds.get(roundId)===result) pendingRounds.delete(roundId)}
  void result.then(clear,clear)
  return result
}
