import {MAX_HELPER_LENGTH} from './constants.mjs';
import {exclusive} from './operation-lock.mjs';
import {checkEntity, setupId, setupRE, helperName, managedAutomationId, automationConfigPath} from './identity.mjs';
import {decodeSchedule} from './schedule.mjs';
import {buildAutomation} from './automation.mjs';
import {canonical} from './utils.mjs';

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
  const actual=await hass.callApi('GET',automationConfigPath(id));
  assertAutomation(actual,buildAutomation({...config,helper,setup_id:id}));
}
async function findAutomation(hass,endpoint) {
  try {
    return await hass.callApi('GET',endpoint);
  } catch(e) {
    if(Number(e.status??e.status_code)!==404) throw e;
    return null;
  }
}

async function provisionLocked(hass, config) {
  if(!hass.user?.is_admin) throw Error('An administrator must set up this card.');
  const feeder=checkEntity(config.feeder,'number'), id=config.setup_id ?? setupId(feeder);
  if(typeof id!=='string'||!setupRE.test(id)) throw Error('Save the card configuration with a valid setup ID first.');
  if(!hass.states[feeder]) throw Error('Select an existing number entity.');
  const name=helperName(id);
  const automationId=managedAutomationId(id);
  const endpoint=automationConfigPath(id);
  // Look up an existing automation before any creation; only a genuine 404 permits creation.
  const existing=await findAutomation(hass,endpoint);
  const list=await hass.callWS({type:'input_text/list'});
  const matches=list.filter(h=>h.name===name);
  if(matches.length>1) throw Error('Multiple managed helpers found. Resolve duplicates before setup.');
  if(existing&&!matches.length) throw Error('Managed automation exists but its helper is missing. Restore or remove it manually.');
  let item=matches[0];
  if(!item){
    item=await hass.callWS({type:'input_text/create',name,min:0,max:MAX_HELPER_LENGTH,mode:'text',icon:'mdi:calendar-clock'});
    const after=await hass.callWS({type:'input_text/list'});
    if(after.filter(h=>h.name===name).length!==1)throw Error('Multiple managed helpers found. Resolve duplicates before setup.');
  }
  if(!item?.id||Number(item.max)!==MAX_HELPER_LENGTH||Number(item.min)!==0||item.mode!=='text'||item.initial!=null) throw Error('Unexpected helper configuration; no automation was changed.');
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
    const concurrent=await findAutomation(hass,endpoint);
    if(concurrent)assertAutomation(concurrent,expected);
    else await hass.callApi('POST',endpoint,expected);
  }
  const automations=await hass.callWS({type:'config/entity_registry/list'});
  const automation=automations.find(e=>e.platform==='automation'&&e.unique_id===automationId&&e.entity_id.startsWith('automation.'));
  if(!automation) throw Error('Automation created but not registered yet. Retry setup.');
  return {helper,automation:automation.entity_id,setup_id:id};
}
