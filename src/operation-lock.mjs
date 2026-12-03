// Same-module serialization, with cross-tab Web Locks where available.
// This does not make the Home Assistant helper API atomic across devices.
const queues=new Map();
export function exclusive(key,task){
  const previous=queues.get(key)||Promise.resolve();
  const run=previous.catch(()=>{}).then(()=>{
    const locks=globalThis.navigator?.locks;
    return locks?locks.request('feeder-schedule-card:'+key,task):task();
  });
  queues.set(key,run);
  return run.finally(()=>{if(queues.get(key)===run)queues.delete(key);});
}
