import test from 'node:test';
import assert from 'node:assert/strict';
import {createSimulator,SAMPLE_SCHEDULE} from '../../preview/simulator.mjs';
import {provision} from '../../src/provisioning.mjs';
import {saveSchedule} from '../../src/storage.mjs';

test('seeded simulator supports read and update from non-admin clients',async()=>{
  const sim=createSimulator(),a=sim.client({admin:false}),b=sim.client({admin:false});
  let observed;const stop=b.subscribe(h=>observed=h.states[sim.helper].state);
  assert.equal(observed,SAMPLE_SCHEDULE);
  await saveSchedule(a.hass,sim.helper,[],SAMPLE_SCHEDULE);
  assert.equal(observed,'[]');stop();
  sim.externalState(sim.helper,SAMPLE_SCHEDULE);assert.equal(observed,'[]');
});
test('unprovisioned simulator supports actual setup and reuse',async()=>{
  const sim=createSimulator({provisioned:false}),a=sim.client();
  const config={title:'Cat feeder',feeder:sim.feeder};
  const result=await provision(a.hass,config);
  assert.equal(sim.snapshot()[result.helper].state,'[]');
  assert.equal(sim.snapshot()[result.automation].state,'on');
  await provision(a.hass,config);
  assert.equal(sim.helpers.length,1);assert.equal(sim.automations.length,1);
});
test('regular users cannot access configuration APIs',async()=>{
  const sim=createSimulator(),u=sim.client({admin:false});
  await assert.rejects(u.hass.callWS({type:'input_text/list'}),{status:403});
  await assert.rejects(u.hass.callApi('GET','config/automation/config/anything'),{status:403});
});
test('manual feeds are recorded independently from helper writes',async()=>{
  const sim=createSimulator(),u=sim.client({admin:false});
  await u.hass.callService('number','set_value',{value:3},{entity_id:sim.feeder});
  assert.deepEqual(sim.feedCommands,[{entity_id:sim.feeder,portions:3}]);
  await assert.rejects(u.hass.callService('number','set_value',{value:6},{entity_id:sim.feeder}));
  assert.equal(sim.feedCommands.length,1);
  assert.equal(sim.snapshot()[sim.helper].state,SAMPLE_SCHEDULE);
});
test('one-shot failure injection and independent snapshots',async()=>{
  const sim=createSimulator(),u=sim.client({admin:false});
  const snapshot=u.hass.states;snapshot[sim.helper].state='changed';
  assert.equal(sim.snapshot()[sim.helper].state,SAMPLE_SCHEDULE);
  sim.failNext('SERVICE','input_text.set_value');
  await assert.rejects(u.hass.callService('input_text','set_value',{value:'[]'},{entity_id:sim.helper}),{status:503});
  assert.equal(sim.snapshot()[sim.helper].state,SAMPLE_SCHEDULE);
  await u.hass.callService('input_text','set_value',{value:'[]'},{entity_id:sim.helper});
  assert.equal(sim.snapshot()[sim.helper].state,'[]');
});

test('external attribute changes publish independent snapshots without altering entity state',()=>{
  const sim=createSimulator(),client=sim.client();
  let observed;
  const unsubscribe=client.subscribe(h=>observed=h.states[sim.feeder]);
  const {step,...attributes}=observed.attributes;
  sim.externalAttributes(sim.feeder,attributes);
  assert.equal(observed.attributes.step,undefined);
  assert.equal(observed.state,'1');
  attributes.max=99;
  assert.equal(sim.snapshot()[sim.feeder].attributes.max,5);
  unsubscribe();
});
