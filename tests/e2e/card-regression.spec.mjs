import {test, expect} from '@playwright/test';

import {INITIAL,card,row,button,times,schedule,expectSchedule,external,failNext,feeds,calls,clearCalls,open,setWheel,pick} from '../support/preview.mjs';

test.afterEach(async({page})=>{
  // A deliberately failed write can leave unsaved state; avoid a beforeunload
  // dialog hanging browser teardown. This does not bypass any assertion.
  page.on('dialog',d=>d.dismiss().catch(()=>{}));
});

test('add creates active midnight row, prevents duplicate midnight, and persists',async({page})=>{
  const c=await open(page);
  await button(c,'Add feeding time').click();
  await expect(times(c)).toHaveText(['00:00','07:00','18:00']);
  await expect(row(c,0).getByRole('switch')).toBeChecked();
  await expect(row(c,0).locator('.amount')).toHaveText('1');
  await expect(button(c,'Add feeding time')).toBeDisabled();
  await expectSchedule(page,[['00:00',1,1],...INITIAL]);
  await page.locator('#role').selectOption('user');
  await expect(times(c)).toHaveText(['00:00','07:00','18:00']);
});

test('delete every feeding without confirmation and persist empty schedule',async({page})=>{
  const c=await open(page);
  await button(row(c,0),'Delete feeding time').click();
  await button(row(c,0),'Delete feeding time').click();
  await expect(c.getByText('No scheduled feedings')).toBeVisible();
  await expectSchedule(page,[]);
  expect(await feeds(page)).toEqual([]);
  await expect(button(c,'Add feeding time')).toBeEnabled();
});

test('time wheels update the schedule and sort rows chronologically',async({page})=>{
  const c=await open(page);
  await pick(c,'18:00',5,35);
  await button(c,'Done').click();
  await expect(times(c)).toHaveText(['05:35','07:00']);
  await expectSchedule(page,[['05:35',2,1],['07:00',2,1]]);
});

test('time wheels accept keyboard navigation and cancel discards changes',async({page})=>{
  const c=await open(page);await clearCalls(page);
  await button(c,'Edit feeding time 07:00').click();
  const hour=c.getByRole('listbox',{name:'hour',exact:true});
  const minute=c.getByRole('listbox',{name:'minute',exact:true});
  await hour.press('End');
  await expect(hour.getByRole('option',{name:'23',exact:true})).toHaveAttribute('aria-selected','true');
  await minute.press('End');
  await expect(minute.getByRole('option',{name:'59',exact:true})).toHaveAttribute('aria-selected','true');
  await button(c,'Cancel').click();
  await expect(times(c)).toHaveText(['07:00','18:00']);
  expect(await schedule(page)).toEqual(INITIAL);
  expect((await calls(page)).filter(x=>x.key==='input_text.set_value')).toEqual([]);
});

test('duplicate active time rejected by picker; no schedule mutation',async({page})=>{
  const c=await open(page);
  await pick(c,'18:00',7,0);
  await button(c,'Done').click();
  await expect(c.locator('.picker-error')).toHaveText('This time is already active.');
  expect(await schedule(page)).toEqual(INITIAL);
  await button(c,'Cancel').click();
  await expect(times(c)).toHaveText(['07:00','18:00']);
});

test('disabled duplicate allowed but cannot be reactivated',async({page})=>{
  const c=await open(page);
  await row(c,1).getByRole('switch').uncheck();
  await expectSchedule(page,[INITIAL[0],['18:00',2,0]]);
  await pick(c,'18:00',7,0);await button(c,'Done').click();
  await expectSchedule(page,[INITIAL[0],['07:00',2,0]]);
  await row(c,1).getByRole('switch').click();
  await expect(row(c,1).getByRole('switch')).not.toBeChecked();
  await expect(c.getByRole('alert')).toHaveText('This time is already active.');
  expect(await schedule(page)).toEqual([INITIAL[0],['07:00',2,0]]);
});

test('scheduled portion controls clamp at one and five',async({page})=>{
  const c=await open(page),r=row(c,0);
  await button(r,'Decrease portions').click();
  await expect(r.locator('.amount')).toHaveText('1');
  await expect(button(r,'Decrease portions')).toBeDisabled();
  for(let n=2;n<=5;n++)await button(r,'Increase portions').click();
  await expect(r.locator('.amount')).toHaveText('5');
  await expect(button(r,'Increase portions')).toBeDisabled();
  await expectSchedule(page,[['07:00',5,1],INITIAL[1]]);
});

test('maximum schedule size enforced in the UI',async({page})=>{
  const c=await open(page);
  const rows=Array.from({length:18},(_,i)=>[String(i+1).padStart(2,'0')+':00',1,1]);
  await external(page,JSON.stringify(rows));
  await expect(times(c)).toHaveCount(18);
  await expect(button(c,'Add feeding time')).toBeDisabled();
  await button(row(c,0),'Delete feeding time').click();
  await expect(button(c,'Add feeding time')).toBeEnabled();
  await expectSchedule(page,rows.slice(1));
});

test('rapid edits debounce to one helper write and never modify automation',async({page})=>{
  const c=await open(page,'?role=user');await clearCalls(page);
  // Synchronous clicks ensure all edits occur in the same debounce window.
  await c.evaluate(el=>{
    for(let i=0;i<3;i++)el.shadowRoot.querySelector('[data-action="plus"][data-index="0"]').click();
  });
  await expectSchedule(page,[['07:00',5,1],INITIAL[1]]);
  await expect.poll(async()=> (await calls(page)).filter(x=>x.key==='input_text.set_value').length).toBe(1);
  expect((await calls(page)).some(x=>x.kind==='POST'||x.kind==='WS')).toBe(false);
  expect((await calls(page)).filter(x=>x.kind==='SERVICE').every(x=>!x.admin)).toBe(true);
});

test('failed save preserves local edit and explicit retry persists it',async({page})=>{
  const c=await open(page);
  await failNext(page,'SERVICE','input_text.set_value');
  await button(row(c,0),'Increase portions').click();
  await expect(c.getByRole('alert')).toContainText('Simulated request failure');
  await expect(row(c,0).locator('.amount')).toHaveText('3');
  expect(await schedule(page)).toEqual(INITIAL);
  await button(c,'Retry').click();
  await expectSchedule(page,[['07:00',3,1],INITIAL[1]]);
  await expect(c.getByRole('alert')).toHaveCount(0);
});

test('edit while save is in flight preserves the newest edit',async({page})=>{
  const c=await open(page);await clearCalls(page);
  await page.evaluate(()=>window.preview.simulator.setLatency(160));
  await button(row(c,0),'Increase portions').click();
  await expect.poll(async()=> (await calls(page)).filter(x=>x.kind==='GET').length).toBeGreaterThan(0);
  await button(row(c,0),'Increase portions').click();
  await expectSchedule(page,[['07:00',4,1],INITIAL[1]]);
  await expect(row(c,0).locator('.amount')).toHaveText('4');
});

test('manual portion controls clamp, cancel sends nothing, confirmation sends exact portions',async({page})=>{
  const c=await open(page);
  await expect(button(c,'Decrease manual portions')).toBeDisabled();
  for(let i=0;i<4;i++)await button(c,'Increase manual portions').click();
  await expect(button(c,'Increase manual portions')).toBeDisabled();
  await button(c,'Feed now').click();
  await expect(c.getByRole('dialog')).toBeVisible();
  await expect(c.getByRole('dialog')).toContainText('Dispense 5 portions?');
  expect(await feeds(page)).toEqual([]);
  await button(c,'Cancel').click();
  await expect(c.getByRole('dialog')).toHaveCount(0);
  expect(await feeds(page)).toEqual([]);
  await button(c,'Feed now').click();await button(c,'Confirm').click();
  await expect.poll(()=>feeds(page)).toEqual([{entity_id:'number.preview_feeder',portions:5}]);
  await expect(c.getByText('Feeding command sent.')).toBeVisible();
  expect(await schedule(page)).toEqual(INITIAL);
});

test('Escape dismisses manual feeding without sending a command',async({page})=>{
  const c=await open(page);
  await button(c,'Feed now').click();
  await expect(c.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(c.getByRole('dialog')).toHaveCount(0);
  expect(await feeds(page)).toEqual([]);
});

test('manual feeding failure is visible and is not retried automatically',async({page})=>{
  const c=await open(page);
  await failNext(page,'SERVICE','number.set_value');
  await button(c,'Feed now').click();await button(c,'Confirm').click();
  await expect(c.getByRole('alert')).toHaveText('Feeding outcome unknown. Check the feeder before trying again. Simulated request failure');
  expect(await feeds(page)).toEqual([]);
  await expect(button(c,'Feed now')).toBeEnabled();
  expect((await calls(page)).filter(x=>x.key==='number.set_value')).toHaveLength(1);
});

test('unavailable feeder disables manual feeding; recovery restores it',async({page})=>{
  const c=await open(page);
  await external(page,'unavailable','feeder');
  await expect(button(c,'Feed now')).toBeDisabled();
  await expect(button(c,'Increase manual portions')).toBeDisabled();
  await expect(c.getByText('Feeder unavailable or portion limits unsupported.')).toBeVisible();
  await external(page,'1','feeder');
  await expect(button(c,'Feed now')).toBeEnabled();
});

test('automation off warning follows state changes',async({page})=>{
  const c=await open(page);
  await external(page,'off','automation');
  await expect(c.getByText('The scheduling automation is not active.')).toBeVisible();
  await external(page,'on','automation');
  await expect(c.getByText('The scheduling automation is not active.')).toBeHidden();
});

test('regular user cannot provision; administrator can; remount reuses schedule',async({page})=>{
  await page.goto('/?setup=empty&role=user');
  const c=card(page);
  await expect(c.getByText('Ask an administrator to set up this card.')).toBeVisible();
  await expect(button(c,'Set up')).toHaveCount(0);
  await page.locator('#role').selectOption('admin');
  await button(c,'Set up').click();
  await c.getByRole('dialog',{name:'Set up feeding schedule'}).getByRole('button',{name:'Set up',exact:true}).click();
  await expect(c.getByText('No scheduled feedings')).toBeVisible();
  await button(c,'Add feeding time').click();await expectSchedule(page,[['00:00',1,1]]);
  await page.locator('#role').selectOption('user');
  await expect(button(c,'Edit feeding time 00:00')).toBeVisible();
  expect(await page.evaluate(()=>[window.preview.simulator.helpers.length,window.preview.simulator.automations.length])).toEqual([1,1]);
});

test('failed provisioning can resume without creating another helper',async({page})=>{
  await page.goto('/?setup=empty');
  const c=card(page);
  await expect(button(c,'Set up')).toBeEnabled();
  await page.evaluate(()=>{
    const s=window.preview.simulator;
    s.failNext('POST','config/automation/config/'+s.automation.slice('automation.'.length));
  });
  await button(c,'Set up').click();
  await c.getByRole('dialog',{name:'Set up feeding schedule'}).getByRole('button',{name:'Set up',exact:true}).click();
  await expect(c.getByRole('alert')).toContainText('Simulated request failure');
  expect(await page.evaluate(()=>window.preview.simulator.helpers.length)).toBe(1);
  await button(c,'Set up').click();
  await c.getByRole('dialog',{name:'Set up feeding schedule'}).getByRole('button',{name:'Set up',exact:true}).click();
  await expect(c.getByText('No scheduled feedings')).toBeVisible();
  expect(await page.evaluate(()=>[window.preview.simulator.helpers.length,window.preview.simulator.automations.length])).toEqual([1,1]);
});

test('two cards receive external changes and regular user edits',async({page})=>{
  const c=await open(page,'?second=1');const second=page.locator('feeder-schedule-card').nth(1);
  await expect(times(second)).toHaveText(['07:00','18:00']);
  await external(page,'[["12:00",3,1]]');
  await expect(times(c)).toHaveText(['12:00']);
  await expect(times(second)).toHaveText(['12:00']);
  await button(row(second,0),'Increase portions').click();
  await expectSchedule(page,[['12:00',4,1]]);
  await expect(row(c,0).locator('.amount')).toHaveText('4');
});

test('external change before save causes conflict and explicit reload preserves remote state',async({page})=>{
  const c=await open(page);await clearCalls(page);
  await c.evaluate(el=>{
    el.shadowRoot.querySelector('[data-action="plus"][data-index="0"]').click();
    const s=window.preview.simulator;s.externalState(s.helper,'[["12:00",4,1]]');
  });
  await expect(c.getByRole('alert')).toContainText('Schedule changed elsewhere');
  await expect(button(row(c,0),'Increase portions')).toBeDisabled();
  expect(await schedule(page)).toEqual([['12:00',4,1]]);
  expect((await calls(page)).filter(x=>x.key==='input_text.set_value')).toEqual([]);
  await button(c,'Reload schedule').click();
  await expect(c.getByText('Discard unsaved changes?')).toBeVisible();
  await button(c,'Cancel').click();
  await expect(c.getByRole('alert')).toContainText('Schedule changed elsewhere');
  await button(c,'Reload schedule').click();await button(c,'Reload').click();
  await expect(times(c)).toHaveText(['12:00']);
  await expect(row(c,0).locator('.amount')).toHaveText('4');
});

test('malformed externally stored schedule is not overwritten; reload recovers',async({page})=>{
  const c=await open(page);await clearCalls(page);
  await external(page,'not json');
  await expect(c.getByRole('alert')).toContainText('Invalid schedule JSON');
  await expect(button(c,'Add feeding time')).toBeDisabled();
  expect((await calls(page)).filter(x=>x.key==='input_text.set_value')).toEqual([]);
  await external(page,'[]');
  await button(c,'Reload schedule').click();
  await expect(c.getByText('No scheduled feedings')).toBeVisible();
  await expect(button(c,'Add feeding time')).toBeEnabled();
});

test('configuration editor emits actual title and feeder selection changes',async({page})=>{
  await open(page);
  await page.evaluate(()=>{
    const editor=customElements.get('feeder-schedule-card').getConfigElement();
    editor.setConfig({title:'Cat feeder',feeder:window.preview.simulator.feeder});
    editor.hass=window.preview.simulator.client().hass;
    window.editorChanges=[];
    editor.addEventListener('config-changed',e=>window.editorChanges.push(e.detail.config));
    document.querySelector('main').append(editor);
  });
  const editor=page.locator('feeder-schedule-card-editor');
  await editor.getByLabel('Title',{exact:true}).fill('Evening feeder');
  await editor.getByLabel('Title',{exact:true}).press('Tab');
  await editor.getByLabel('Feeder number entity').selectOption('number.other_preview_feeder');
  expect(await page.evaluate(()=>window.editorChanges.at(-1))).toEqual({title:'Evening feeder',feeder:'number.other_preview_feeder'});
});

test('time picker is modal, opens at existing time and Escape cancels without writing',async({page})=>{
  const c=await open(page);await clearCalls(page);
  await button(c,'Edit feeding time 18:00').click();
  const dialog=c.getByRole('dialog',{name:'Select feeding time'});
  await expect(dialog).toBeVisible();
  expect(await dialog.evaluate(el=>el.matches(':modal'))).toBe(true);
  await expect(dialog.getByRole('listbox',{name:'hour',exact:true}).getByRole('option',{name:'18',exact:true})).toHaveAttribute('aria-selected','true');
  await expect(dialog.getByRole('listbox',{name:'minute',exact:true}).getByRole('option',{name:'00',exact:true})).toHaveAttribute('aria-selected','true');
  await setWheel(c,'hour',22);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(button(c,'Edit feeding time 18:00')).toBeFocused();
  expect(await schedule(page)).toEqual(INITIAL);
  expect((await calls(page)).filter(x=>x.key==='input_text.set_value')).toEqual([]);
});

test('setup warning can be cancelled without creating entities',async({page})=>{
  await page.goto('/?setup=empty');
  const c=card(page);
  await button(c,'Set up').click();
  const dialog=c.getByRole('dialog',{name:'Set up feeding schedule'});
  await expect(dialog).toContainText('Disable any previous feeding automation');
  await dialog.getByRole('button',{name:'Cancel'}).click();
  expect(await page.evaluate(()=>[window.preview.simulator.helpers.length,window.preview.simulator.automations.length])).toEqual([0,0]);
});
test('failed save after removal reports an unsaved schedule without retrying',async({page})=>{
  const c=await open(page);
  await failNext(page,'SERVICE','input_text.set_value');
  await page.evaluate(()=>{window.detachedWarnings=[];window.addEventListener('hass-notification',e=>window.detachedWarnings.push(e.detail.message));});
  await button(row(c,0),'Increase portions').click();
  await c.evaluate(el=>el.remove());
  await expect.poll(()=>page.evaluate(()=>window.detachedWarnings.length)).toBe(1);
  expect(await schedule(page)).toEqual(INITIAL);
});

test('capabilities lost during debounce preserve the edit and show a recoverable save error',async({page})=>{
  const c=await open(page);
  await clearCalls(page);
  await c.evaluate(el=>{
    const sim=window.preview.simulator;
    const {step,...attributes}=sim.snapshot()[sim.feeder].attributes;
    // Both operations happen in the same JS task, before the debounce timer.
    el.shadowRoot.querySelector('[data-action="plus"][data-index="0"]').click();
    sim.externalAttributes(sim.feeder,attributes);
  });
  await expect(c.getByRole('alert')).toHaveText('Feeder portion limits are unavailable or unsupported. Changes have not been saved.');
  await expect(row(c,0).locator('.amount')).toHaveText('3');
  await expect(button(c,'Retry')).toBeDisabled();
  expect(await schedule(page)).toEqual(INITIAL);
  expect((await calls(page)).filter(x=>x.key==='input_text.set_value')).toEqual([]);
  await page.evaluate(()=>{
    const sim=window.preview.simulator;
    sim.externalAttributes(sim.feeder,{...sim.snapshot()[sim.feeder].attributes,step:1});
  });
  await expect(button(c,'Retry')).toBeEnabled();
  await expect(c.getByRole('alert')).toBeVisible();
  expect(await schedule(page)).toEqual(INITIAL);
  await button(c,'Retry').click();
  await expectSchedule(page,[['07:00',3,1],INITIAL[1]]);
  await expect(c.getByRole('alert')).toHaveCount(0);
  expect((await calls(page)).filter(x=>x.key==='input_text.set_value')).toHaveLength(1);
  expect(await feeds(page)).toEqual([]);
});

test('retry after capability recovery does not overwrite a remote schedule change',async({page})=>{
  const c=await open(page);
  await clearCalls(page);
  await c.evaluate(el=>{
    const sim=window.preview.simulator;
    const attributes=sim.snapshot()[sim.feeder].attributes;
    el.shadowRoot.querySelector('[data-action="plus"][data-index="0"]').click();
    sim.externalAttributes(sim.feeder,{...attributes,step:0.5});
  });
  await expect(c.getByRole('alert')).toContainText('Changes have not been saved.');
  await external(page,'[["12:00",4,1]]');
  await page.evaluate(()=>{
    const sim=window.preview.simulator;
    sim.externalAttributes(sim.feeder,{...sim.snapshot()[sim.feeder].attributes,step:1});
  });
  await button(c,'Retry').click();
  await expect(c.getByRole('alert')).toContainText('Schedule changed elsewhere');
  expect(await schedule(page)).toEqual([['12:00',4,1]]);
  expect((await calls(page)).filter(x=>x.key==='input_text.set_value')).toEqual([]);
  expect(await feeds(page)).toEqual([]);
});
