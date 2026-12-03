import {MAX_ROWS, MAX_PORTIONS, MAX_HELPER_LENGTH} from './constants.mjs';
const timeRE = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

export function encodeSchedule(rows, limits={min:1,max:MAX_PORTIONS}) {
  if (!Array.isArray(rows) || rows.length > MAX_ROWS) throw Error(`At most ${MAX_ROWS} feeding times are supported.`);
  const seen = new Set();
  const values = rows.map(r => {
    if (!r || typeof r.time !== 'string' || !timeRE.test(r.time) || !Number.isInteger(r.portions) || r.portions < Math.max(1,limits.min) || r.portions > Math.min(MAX_PORTIONS,limits.max) || typeof r.enabled !== 'boolean') throw Error('Invalid feeding time, portion count or enabled state.');
    if (r.enabled && seen.has(r.time)) throw Error('Duplicate active feeding time: '+r.time);
    if (r.enabled) seen.add(r.time);
    return [r.time,r.portions,r.enabled?1:0];
  }).sort((a,b)=>a[0].localeCompare(b[0]));
  const raw = JSON.stringify(values);
  if(raw.length>MAX_HELPER_LENGTH) throw Error('Schedule exceeds helper capacity.');
  return raw;
}
export function decodeSchedule(raw) {
  if(typeof raw!=='string'||raw.length>MAX_HELPER_LENGTH) throw Error('Schedule helper unavailable or too long.');
  let entries; try { entries=JSON.parse(raw); } catch { throw Error('Invalid schedule JSON.'); }
  if(!Array.isArray(entries)) throw Error('Invalid schedule format.');
  const rows=entries.map(r=>{
    if(!Array.isArray(r)||r.length!==3||![0,1].includes(r[2])) throw Error('Invalid schedule entry.');
    return {time:r[0],portions:r[1],enabled:r[2]===1};
  });
  encodeSchedule(rows);
  return rows.sort((a,b)=>a.time.localeCompare(b.time));
}
