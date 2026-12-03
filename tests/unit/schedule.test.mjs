import test from 'node:test';
import assert from 'node:assert/strict';
import {MAX_ROWS} from '../../src/constants.mjs';
import {setupId} from '../../src/identity.mjs';
import {encodeSchedule, decodeSchedule} from '../../src/schedule.mjs';
import {buildAutomation} from '../../src/automation.mjs';

const row = (time='07:00', portions=2, enabled=true)=>({time,portions,enabled});
test('empty schedule round trips',()=>{
  assert.equal(encodeSchedule([]),'[]');
  assert.deepEqual(decodeSchedule('[]'),[]);
});
test('round trip sorts times, preserves disabled entries and does not mutate input',()=>{
  const rows=[row('18:00',5,false),row('00:00',1),row('07:00')];
  const before=structuredClone(rows);
  assert.equal(encodeSchedule(rows),'[["00:00",1,1],["07:00",2,1],["18:00",5,0]]');
  assert.deepEqual(decodeSchedule(encodeSchedule(rows)),[rows[1],rows[2],rows[0]]);
  assert.deepEqual(rows,before);
});
test('18 rows fit and 19 do not',()=>{
  const rows=Array.from({length:MAX_ROWS},(_,i)=>row(String(i).padStart(2,'0')+':00',5));
  assert.equal(MAX_ROWS,18);
  assert.equal(encodeSchedule(rows).length,253);
  assert.equal(decodeSchedule(encodeSchedule(rows)).length,18);
  assert.throws(()=>encodeSchedule([...rows,row('23:59')]),/At most/);
});
test('invalid times and portions are rejected',()=>{
  for(const time of ['7:00','24:00','12:60','00:00:00','',null]) assert.throws(()=>encodeSchedule([row(time)]));
  for(const n of [0,6,-1,1.5,NaN,Infinity,'2',null]) assert.throws(()=>encodeSchedule([row('07:00',n)]));
  assert.throws(()=>encodeSchedule([row('07:00',2,1)]));
  assert.throws(()=>encodeSchedule([null]));
  assert.throws(()=>encodeSchedule(null));
});
test('hardware portion range is enforced',()=>{
  const limits={min:2,max:4};
  assert.throws(()=>encodeSchedule([row('07:00',1)],limits));
  assert.throws(()=>encodeSchedule([row('07:00',5)],limits));
  assert.doesNotThrow(()=>encodeSchedule([row('07:00',4)],limits));
});
test('duplicate active times rejected; disabled duplicates allowed',()=>{
  assert.throws(()=>encodeSchedule([row(),row('07:00',3)]),/Duplicate active/);
  assert.doesNotThrow(()=>encodeSchedule([row(),row('07:00',3,false)]));
  assert.throws(()=>decodeSchedule('[["07:00",2,1],["07:00",3,1]]'));
});
test('reject malformed persisted data',()=>{
  for(const value of ['unknown','unavailable','',null,'{}','null','[null]','[["07:00",1,true]]','[["07:00",2,0,9]]','[["07:00",6,1]]',' '.repeat(256)]) assert.throws(()=>decodeSchedule(value));
});
test('stable per-feeder identity and valid domain',()=>{
  assert.match(setupId('number.cat'),/^[0-9a-f]{16}$/);
  assert.equal(setupId('number.cat'),setupId('number.cat'));
  assert.notEqual(setupId('number.cat'),setupId('number.dog'));
  assert.throws(()=>setupId('switch.cat'));
});
test('generated automation runs each minute, guards manual execution, and targets only selected feeder',()=>{
  const a=buildAutomation({title:'Cat feeder',feeder:'number.cat',helper:'input_text.cat_schedule',setup_id:setupId('number.cat')});
  assert.equal(a.alias,'Cat feeder - Feeding Schedule');
  assert.equal(a.mode,'single');
  assert.deepEqual(a.triggers,[{trigger:'time_pattern',minutes:'/1',seconds:0,id:'feeder_tick'}]);
  assert.match(a.actions[0].value_template,/trigger is defined/);
  assert.match(a.actions[1].variables.portions,/states\('input_text\.cat_schedule'\)/);
  assert.match(a.actions[1].variables.portions,/ns\.ok/);
  assert.match(a.actions[1].variables.portions,/ns\.seen/);
  assert.deepEqual(a.actions[3],{action:'number.set_value',target:{entity_id:'number.cat'},data:{value:'{{ portions | int }}'}});
  assert.throws(()=>buildAutomation({feeder:"number.cat')",helper:'input_text.schedule',setup_id:setupId('number.cat')}));
});

test('scheduled trigger excludes the repeated daylight-saving hour',()=>{
  const a=buildAutomation({feeder:'number.cat',helper:'input_text.cat_schedule',setup_id:setupId('number.cat')});
  assert.match(a.actions[0].value_template,/trigger\.now\.fold == 0/);
});
