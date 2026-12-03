import test from 'node:test';
import assert from 'node:assert/strict';
import {provision,verifyManagedAutomation} from '../../src/provisioning.mjs';
import {saveSchedule} from '../../src/storage.mjs';
import {setupId} from '../../src/identity.mjs';

const feeder='number.cat', id=setupId(feeder);
const helper='input_text.feeder_schedule_'+id;
const automation='automation.cat_feeder_feeding_schedule';
const endpoint='config/automation/config/feeder_schedule_'+id;
const rows=[{time:'07:00',portions:2,enabled:true}];
const raw='[["07:00",2,1]]';
const config={title:'Cat feeder',feeder};
function mock({admin=true}={}){
  const m={calls:[],items:[],registry:[],stored:null,value:'unknown',failPost:false,skipWrite:false,readError:null};
  m.hass={
    user:{is_admin:admin},states:{[feeder]:{state:'1',attributes:{min:1,max:5,step:1}}},
    async callApi(method,path,body){
      m.calls.push([method,path,body]);
      if(path===endpoint&&method==='GET'){
        if(m.readError)throw m.readError;
        if(!m.stored)throw Object.assign(Error('Not found'),{status:404});
        return structuredClone(m.stored);
      }
      if(path===endpoint&&method==='POST'){
        if(m.failPost)throw Error('POST failed');
        m.stored={...structuredClone(body),id:'feeder_schedule_'+id};
        m.registry.push({platform:'automation',unique_id:'feeder_schedule_'+id,entity_id:automation});
        return {result:'ok'};
      }
      if(path==='states/'+helper&&method==='GET')return {state:m.value};
      throw Error('Unexpected API request: '+method+' '+path);
    },
    async callWS(payload){
      m.calls.push(['WS',payload.type,payload]);
      if(payload.type==='input_text/list')return structuredClone(m.items);
      if(payload.type==='config/entity_registry/list')return structuredClone(m.registry);
      if(payload.type==='input_text/create'){
        assert.equal(admin,true);
        const item={id:'helper-1',...payload};
        delete item.type;
        m.items.push(item);
        m.registry.push({platform:'input_text',unique_id:item.id,entity_id:helper});
        return structuredClone(item);
      }
      throw Error('Unexpected WS request: '+payload.type);
    },
    async callService(domain,service,data,target){
      m.calls.push(['SERVICE',domain,service,data,target]);
      assert.equal(domain,'input_text');assert.equal(service,'set_value');assert.deepEqual(target,{entity_id:helper});
      if(!m.skipWrite)m.value=data.value;
    }
  };
  return m;
}
const count=(m,method,path)=>m.calls.filter(c=>c[0]===method&&c[1]===path).length;
test('administrator creates one empty helper and one automation, then reuses both',async()=>{
  const m=mock();
  assert.deepEqual(await provision(m.hass,config),{helper,automation,setup_id:id});
  assert.equal(m.value,'[]');
  assert.equal(m.items.length,1);
  m.value=raw;
  await provision(m.hass,{...config,title:'Renamed card'});
  assert.equal(m.value,raw);
  assert.equal(count(m,'WS','input_text/create'),1);
  assert.equal(count(m,'POST',endpoint),1);
});
test('regular user cannot provision',async()=>{
  const m=mock({admin:false});
  await assert.rejects(provision(m.hass,config),/administrator/i);
  assert.equal(m.calls.length,0);
});
test('regular user can edit helper without modifying automation',async()=>{
  const m=mock({admin:false});m.value='[]';
  assert.equal(await saveSchedule(m.hass,helper,rows,'[]'),raw);
  assert.equal(m.value,raw);
  assert.equal(count(m,'POST',endpoint),0);
  assert.equal(count(m,'SERVICE','input_text'),1);
});
test('failed automation creation can be retried without another helper',async()=>{
  const m=mock();m.failPost=true;
  await assert.rejects(provision(m.hass,config),/POST failed/);
  assert.equal(m.items.length,1);
  m.failPost=false;
  await provision(m.hass,config);
  assert.equal(m.items.length,1);
  assert.equal(m.value,'[]');
});
test('authorization or network errors must not be interpreted as missing automation',async()=>{
  const m=mock();m.readError=Object.assign(Error('Forbidden'),{status:403});
  await assert.rejects(provision(m.hass,config),/Forbidden/);
  assert.equal(count(m,'WS','input_text/create'),0);
});
test('existing incompatible automation is never overwritten',async()=>{
  const m=mock();
  await provision(m.hass,config);
  m.stored.actions[3].target.entity_id='number.other';
  await assert.rejects(provision(m.hass,config),/differs/);
  assert.equal(count(m,'POST',endpoint),1);
});
test('duplicate helper names fail closed',async()=>{
  const m=mock();await provision(m.hass,config);
  m.items.push({...m.items[0],id:'duplicate'});
  await assert.rejects(provision(m.hass,config),/Multiple managed helpers/);
  assert.equal(count(m,'POST',endpoint),1);
});
test('no-op saves do not call set_value',async()=>{
  const m=mock();m.value=raw;
  assert.equal(await saveSchedule(m.hass,helper,rows,raw),raw);
  assert.equal(count(m,'SERVICE','input_text'),0);
});
test('conflicting schedule is not overwritten',async()=>{
  const m=mock();m.value='[["18:00",3,1]]';
  await assert.rejects(saveSchedule(m.hass,helper,rows,'[]'),/changed elsewhere/);
  assert.equal(count(m,'SERVICE','input_text'),0);
});
test('unverified save returns failure',async()=>{
  const m=mock();m.value='[]';m.skipWrite=true;
  await assert.rejects(saveSchedule(m.hass,helper,rows,'[]'),/could not be verified/);
});
test('deleting every row persists an empty schedule',async()=>{
  const m=mock();m.value=raw;
  assert.equal(await saveSchedule(m.hass,helper,[],raw),'[]');
  assert.equal(m.value,'[]');
});
test('validation failure makes no network requests',async()=>{
  const m=mock();
  await assert.rejects(saveSchedule(m.hass,helper,[{...rows[0],portions:6}],'[]'));
  assert.equal(m.calls.length,0);
});

test('simultaneous provisioning in the same browser creates one helper and automation',async()=>{
  const m=mock();
  await Promise.all([provision(m.hass,config),provision(m.hass,config)]);
  assert.equal(count(m,'WS','input_text/create'),1);
  assert.equal(count(m,'POST',endpoint),1);
});
test('simultaneous different writes are serialized and the second conflicts',async()=>{
  const m=mock();m.value='[]';
  const results=await Promise.allSettled([saveSchedule(m.hass,helper,rows,'[]'),saveSchedule(m.hass,helper,[{...rows[0],portions:4}],'[]')]);
  assert.equal(results[0].status,'fulfilled');
  assert.equal(results[1].status,'rejected');
  assert.match(results[1].reason.message,/changed elsewhere/);
  assert.equal(m.value,raw);
  assert.equal(count(m,'SERVICE','input_text'),1);
});
test('changed configuration invalidates pending writes before service call',async()=>{
  const m=mock();m.value='[]';let checks=0;
  await assert.rejects(saveSchedule(m.hass,helper,rows,'[]',undefined,()=>{if(++checks===2)throw Error('Stale configuration');}),/Stale configuration/);
  assert.equal(count(m,'SERVICE','input_text'),0);
});
test('orphaned nonempty schedule is not reactivated by setup',async()=>{
  const m=mock();m.failPost=true;await assert.rejects(provision(m.hass,config));
  m.failPost=false;m.value=raw;
  await assert.rejects(provision(m.hass,config),/non-empty schedule/);
  assert.equal(m.stored,null);
});
test('administrator verification detects a modified automation; regular user does not read config',async()=>{
  const m=mock();await provision(m.hass,config);
  await verifyManagedAutomation(m.hass,config,helper);
  m.stored.actions[3].target.entity_id='number.other';
  await assert.rejects(verifyManagedAutomation(m.hass,config,helper),/differs/);
  const u=mock({admin:false});await verifyManagedAutomation(u.hass,config,helper);
  assert.equal(u.calls.length,0);
});
