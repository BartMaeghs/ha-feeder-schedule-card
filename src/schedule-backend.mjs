/* Native Home Assistant storage and provisioning. No browser-side schedule storage. */
export const MAX_ROWS = 18;
export const MAX_PORTIONS = 5;
export const SAVE_DELAY_MS = 450;

// Same-module serialization, with cross-tab Web Locks where available.
// This does not make the Home Assistant helper API atomic across devices.
const queues=new Map();
function exclusive(key,task){
  const previous=queues.get(key)||Promise.resolve();
  const run=previous.catch(()=>{}).then(()=>{
    const locks=globalThis.navigator?.locks;
    return locks?locks.request('feeder-schedule-card:'+key,task):task();
  });
  queues.set(key,run);
  return run.finally(()=>{if(queues.get(key)===run)queues.delete(key);});
}
const timeRE = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const entityRE = /^[a-z_]+\.[a-z0-9_]+$/;
const setupRE = /^[a-z0-9]{16,40}$/;
const checkEntity = (entity, domain) => {
  if (typeof entity !== 'string' || !entityRE.test(entity) || !entity.startsWith(domain+'.')) throw Error('Invalid '+domain+' entity.');
  return entity;
};
// Stable per-feeder identity: duplicate cards share the same managed schedule.
// FNV-1a 64-bit hash of the entity ID; no random ID or secure-context requirement.
export function setupId(feeder) {
  checkEntity(feeder,'number');
  let hash=0xcbf29ce484222325n;
  for(const c of feeder) hash=BigInt.asUintN(64,(hash^BigInt(c.charCodeAt(0)))*0x100000001b3n);
  return hash.toString(16).padStart(16,'0');
}
export function encodeSchedule(rows, limits={min:1,max:5}) {
  if (!Array.isArray(rows) || rows.length > MAX_ROWS) throw Error('At most 18 feeding times are supported.');
  const seen = new Set();
  const values = rows.map(r => {
    if (!r || typeof r.time !== 'string' || !timeRE.test(r.time) || !Number.isInteger(r.portions) || r.portions < Math.max(1,limits.min) || r.portions > Math.min(MAX_PORTIONS,limits.max) || typeof r.enabled !== 'boolean') throw Error('Invalid feeding time, portion count or enabled state.');
    if (r.enabled && seen.has(r.time)) throw Error('Duplicate active feeding time: '+r.time);
    if (r.enabled) seen.add(r.time);
    return [r.time,r.portions,r.enabled?1:0];
  }).sort((a,b)=>a[0].localeCompare(b[0]));
  const raw = JSON.stringify(values);
  if(raw.length>255) throw Error('Schedule exceeds helper capacity.');
  return raw;
}
export function decodeSchedule(raw) {
  if(typeof raw!=='string'||raw.length>255) throw Error('Schedule helper unavailable or too long.');
  let entries; try { entries=JSON.parse(raw); } catch { throw Error('Invalid schedule JSON.'); }
  if(!Array.isArray(entries)) throw Error('Invalid schedule format.');
  const rows=entries.map(r=>{
    if(!Array.isArray(r)||r.length!==3||![0,1].includes(r[2])) throw Error('Invalid schedule entry.');
    return {time:r[0],portions:r[1],enabled:r[2]===1};
  });
  encodeSchedule(rows);
  return rows.sort((a,b)=>a.time.localeCompare(b.time));
}
export function buildAutomation({title,feeder,helper,setup_id}) {
  checkEntity(feeder,'number'); checkEntity(helper,'input_text');
  if(!setupRE.test(setup_id)) throw Error('Invalid setup ID.');
  // Snapshot once. Reject the entire schedule if malformed, duplicated or out of range.
  const template = [
    "{% set rows = states('"+helper+"') | from_json(default=none) %}",
    "{% set ns = namespace(ok=true, seen=[], amount=0) %}",
    "{% set lo = state_attr('"+feeder+"','min') | float(default=99) %}",
    "{% set hi = state_attr('"+feeder+"','max') | float(default=0) %}",
    "{% set step = state_attr('"+feeder+"','step') | float(default=0) %}",
    "{% if rows is not sequence or rows is string or rows is mapping or rows | count > 18 or step != 1 or lo % 1 != 0 or not has_value('"+feeder+"') %}",
    "  {% set ns.ok = false %}",
    "{% else %}",
    "  {% for r in rows %}",
    "    {% if r is not sequence or r is string or r is mapping or r | count != 3 %}",
    "      {% set ns.ok = false %}",
    "    {% elif r[0] is not string or not r[0] | regex_match('^(?:[01][0-9]|2[0-3]):[0-5][0-9]$') or r[1] is not integer or not (1 <= r[1] <= 5 and lo <= r[1] <= hi) or r[2] is not integer or r[2] not in [0,1] %}",
    "      {% set ns.ok = false %}",
    "    {% elif r[2] == 1 %}",
    "      {% if r[0] in ns.seen %}{% set ns.ok = false %}{% endif %}",
    "      {% set ns.seen = ns.seen + [r[0]] %}",
    "      {% if r[0] == trigger.now.strftime('%H:%M') %}{% set ns.amount = r[1] %}{% endif %}",
    "    {% endif %}",
    "  {% endfor %}",
    "{% endif %}",
    "{{ ns.amount if ns.ok else 0 }}"
  ].join('\n');
  return {
    alias: (title||'Cat feeder')+' - Feeding Schedule',
    description:'Managed by Feeder Schedule Card ('+setup_id+'). Do not edit manually.',
    triggers:[{trigger:'time_pattern',minutes:'/1',seconds:0,id:'feeder_tick'}],
    conditions:[],
    actions:[
      {condition:'template',value_template:"{{ trigger is defined and trigger.platform | default('') == 'time_pattern' and trigger.id | default('') == 'feeder_tick' and trigger.now is defined and trigger.now.fold == 0 }}"},
      {variables:{portions:template}},
      {condition:'template',value_template:'{{ portions | int(default=0) > 0 and portions | int(default=0) <= 5 }}'},
      {action:'number.set_value',target:{entity_id:feeder},data:{value:'{{ portions | int }}'}}
    ],
    mode:'single'
  };
}
const canonical = obj => JSON.stringify(obj,(_,v)=>v && typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
export async function provision(hass,config){
  const feeder=checkEntity(config.feeder,'number');
  return exclusive('setup:'+feeder,()=>provisionLocked(hass,config));
}
function assertAutomation(existing,expected){
  const {id:ignored,...actual}=existing;
  if(canonical({...actual,alias:expected.alias})!==canonical(expected)) throw Error('Existing managed automation differs from the expected definition. No overwrite performed.');
}
export async function verifyManagedAutomation(hass,config,helper){
  if(!hass.user?.is_admin)return;
  const id=setupId(config.feeder);
  const actual=await hass.callApi('GET','config/automation/config/feeder_schedule_'+id);
  assertAutomation(actual,buildAutomation({...config,helper,setup_id:id}));
}
async function provisionLocked(hass, config) {
  if(!hass.user?.is_admin) throw Error('An administrator must set up this card.');
  const feeder=checkEntity(config.feeder,'number'), id=config.setup_id ?? setupId(feeder);
  if(typeof id!=='string'||!setupRE.test(id)) throw Error('Save the card configuration with a valid setup ID first.');
  if(!hass.states[feeder]) throw Error('Select an existing number entity.');
  const name='Feeder Schedule '+id;
  const automationId='feeder_schedule_'+id;
  const endpoint='config/automation/config/'+automationId;
  // Look up an existing automation before any creation; only a genuine 404 permits creation.
  let existing=null;
  try { existing=await hass.callApi('GET',endpoint); }
  catch(e) { if(Number(e.status??e.status_code)!==404) throw e; }
  const list=await hass.callWS({type:'input_text/list'});
  const matches=list.filter(h=>h.name===name);
  if(matches.length>1) throw Error('Multiple managed helpers found. Resolve duplicates before setup.');
  if(existing&&!matches.length) throw Error('Managed automation exists but its helper is missing. Restore or remove it manually.');
  let item=matches[0];
  if(!item){
    item=await hass.callWS({type:'input_text/create',name,min:0,max:255,mode:'text',icon:'mdi:calendar-clock'});
    const after=await hass.callWS({type:'input_text/list'});
    if(after.filter(h=>h.name===name).length!==1)throw Error('Multiple managed helpers found. Resolve duplicates before setup.');
  }
  if(!item?.id||Number(item.max)!==255||Number(item.min)!==0||item.mode!=='text'||item.initial!=null) throw Error('Unexpected helper configuration; no automation was changed.');
  const registry=await hass.callWS({type:'config/entity_registry/list'});
  const entry=registry.find(e=>e.platform==='input_text'&&e.unique_id===item.id&&e.entity_id.startsWith('input_text.'));
  if(!entry) throw Error('Helper was created but is not registered yet. Retry setup.');
  const helper=checkEntity(entry.entity_id,'input_text');
  const expected=buildAutomation({...config,feeder,helper,setup_id:id});
  if(existing)assertAutomation(existing,expected);
  // An empty or unknown new helper cannot trigger anything. Initialize only a blank
  // helper when creating an automation; never reset an existing schedule.
  if(!existing) {
    const state=await hass.callApi('GET','states/'+helper);
    if(state.state===''||state.state==='unknown') await hass.callService('input_text','set_value',{value:'[]'},{entity_id:helper});
    else if(decodeSchedule(state.state).length)throw Error('An existing non-empty schedule has no automation. Clear it manually before setup to avoid unexpected feeding.');
    // Recheck before creation in case another administrator completed setup.
    let concurrent=null;
    try{concurrent=await hass.callApi('GET',endpoint);}catch(e){if(Number(e.status??e.status_code)!==404)throw e;}
    if(concurrent)assertAutomation(concurrent,expected);
    else await hass.callApi('POST',endpoint,expected);
  }
  const automations=await hass.callWS({type:'config/entity_registry/list'});
  const automation=automations.find(e=>e.platform==='automation'&&e.unique_id===automationId&&e.entity_id.startsWith('automation.'));
  if(!automation) throw Error('Automation created but not registered yet. Retry setup.');
  return {helper,automation:automation.entity_id,setup_id:id};
}
export async function saveSchedule(hass, helper, rows, expected, limits, beforeWrite=()=>{}) {
  checkEntity(helper,'input_text');
  const value=encodeSchedule(rows,limits);
  return exclusive('save:'+helper,async()=>{
    beforeWrite();
  const current=await hass.callApi('GET','states/'+helper);
  if(current.state===value) return value;
  if(current.state!==expected) throw Error('Schedule changed elsewhere. Reload before editing again.');
  beforeWrite();
  await hass.callService('input_text','set_value',{value},{entity_id:helper});
  const stored=await hass.callApi('GET','states/'+helper);
  if(stored.state!==value) throw Error('Schedule write could not be verified. Reload before editing again.');
  return value;
  });
}
