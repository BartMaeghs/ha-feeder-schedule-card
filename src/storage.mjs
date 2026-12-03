import {checkEntity} from './identity.mjs';
import {encodeSchedule} from './schedule.mjs';
import {exclusive} from './operation-lock.mjs';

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
