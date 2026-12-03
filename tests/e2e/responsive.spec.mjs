import {test,expect} from '@playwright/test';
const card=page=>page.locator('feeder-schedule-card').first();
const times=c=>c.locator('.schedule-rows .time-field');
async function open(page,width,theme='light',height=900){
  await page.setViewportSize({width,height});
  await page.goto('/?theme='+theme);
  const c=card(page);
  await expect(times(c)).toHaveText(['07:00','18:00']);
  await page.evaluate(()=>document.fonts.ready.then(()=>true));
  return c;
}
async function checkLayout(c){
  const issues=await c.evaluate(el=>{
    const issues=[],root=el.shadowRoot,outer=el.getBoundingClientRect();
    const inside=(inner,box)=>inner.left>=box.left-1&&inner.right<=box.right+1;
    const rect=n=>n.getBoundingClientRect();
    if(outer.left<0||outer.right>innerWidth+1)issues.push('card outside viewport');
    if(document.documentElement.scrollWidth>innerWidth+1)issues.push('page horizontal overflow');
    for(const row of root.querySelectorAll('.row')){
      const bounds=rect(row),children=[...row.children].map(rect);
      if(!inside(bounds,outer))issues.push('row outside card');
      for(let i=0;i<children.length;i++){
        if(!inside(children[i],bounds))issues.push('row child outside row');
        if(i&&children[i].left<children[i-1].right-1)issues.push('adjacent row controls overlap');
      }
      const step=row.querySelector('.stepper');
      if(step){
        const boxes=[...step.children].map(rect);
        for(let i=0;i<boxes.length;i++){
          if(!inside(boxes[i],rect(step)))issues.push('stepper child overflow');
          if(i&&boxes[i].left<boxes[i-1].right-1)issues.push('stepper controls overlap');
        }
      }
    }
    for(const sel of ['.add','.save-status','.feed']){
      for(const node of root.querySelectorAll(sel)){
        if(node.getClientRects().length&&!inside(rect(node),outer))issues.push(sel+' outside card');
      }
    }
    const picker=root.querySelector('.time-picker');
    if(picker)for(const child of picker.querySelectorAll('.wheel,.picker-actions button'))
      if(!inside(rect(child),rect(picker)))issues.push('picker child outside picker');
    const dialog=root.querySelector('dialog[open]');
    if(dialog){
      const r=rect(dialog);
      if(r.left<0||r.right>innerWidth+1||r.top<0||r.bottom>innerHeight+1)issues.push('dialog outside viewport');
    }
    return issues;
  });
  expect(issues).toEqual([]);
}
for(const width of [320,390,768,1440]){
  for(const theme of ['light','dark']){
    test('responsive controls '+width+'px '+theme,async({page})=>{
      const c=await open(page,width,theme,width<=390?740:900);
      await checkLayout(c);
      const before=await geometry(c);
      await c.getByRole('button',{name:'Edit feeding time 07:00'}).click();
      await expect(c.getByRole('dialog',{name:'Select feeding time'})).toBeVisible();
      expect(await geometry(c)).toEqual(before);
      await expect(c.getByRole('listbox',{name:'hour',exact:true})).toBeVisible();
      await checkLayout(c);
      await c.getByRole('button',{name:'Cancel',exact:true}).click();
      expect(await geometry(c)).toEqual(before);
      await c.getByRole('button',{name:'Feed now',exact:true}).click();
      await expect(c.getByRole('dialog')).toBeVisible();
      await checkLayout(c);
      await c.getByRole('button',{name:'Cancel',exact:true}).click();
      await expect(c.getByRole('dialog')).toHaveCount(0);
    });
  }
}
test('compact card layout follows dashboard column width on desktop',async({page})=>{
  const c=await open(page,1440);
  await c.evaluate(el=>{el.style.width='288px';});
  await expect.poll(async()=>Math.round((await c.boundingBox()).width)).toBe(288);
  await checkLayout(c);
});
async function geometry(c){
  return c.evaluate(el=>{
    const r=el.getBoundingClientRect();
    const box=n=>{const b=n.getBoundingClientRect();return [b.x-r.x,b.y-r.y,b.width,b.height].map(v=>Math.round(v*10)/10);};
    return [box(el),...Array.from(el.shadowRoot.querySelectorAll('.schedule-rows .row,.time-field,.stepper,.add,.manual-row,.feed'),box)];
  });
}
for(const width of [320,1440]){
  test('save and same-size remote updates do not shift layout '+width+'px',async({page})=>{
    const c=await open(page,width);
    const before=await geometry(c);
    await page.evaluate(()=>window.preview.simulator.setLatency(160));
    await c.getByRole('button',{name:'Increase portions',exact:true}).first().click();
    expect(await geometry(c)).toEqual(before);
    await expect.poll(()=>page.evaluate(()=>{
      const s=window.preview.simulator;return JSON.parse(s.snapshot()[s.helper].state)[0][1];
    })).toBe(3);
    await expect.poll(()=>c.evaluate(el=>!el.saving&&!el.dirty)).toBe(true);
    expect(await geometry(c)).toEqual(before);
    await page.evaluate(()=>{const s=window.preview.simulator;s.externalState(s.helper,'[["07:00",4,1],["18:00",2,1]]');});
    await expect(c.locator('.schedule-rows .amount').first()).toHaveText('4');
    expect(await geometry(c)).toEqual(before);
  });
}
test.describe('mobile touch',()=>{
  test.use({hasTouch:true,isMobile:true,viewport:{width:320,height:740},deviceScaleFactor:1});
  test('touch controls, toggle, time wheel and manual dialog',async({page})=>{
    await page.goto('/?theme=dark');
    const c=card(page),r=c.locator('.schedule-rows .row').first();
    await expect(times(c)).toHaveText(['07:00','18:00']);
    await r.getByRole('button',{name:'Increase portions',exact:true}).tap();
    await expect(r.locator('.amount')).toHaveText('3');
    await r.getByRole('switch').tap();
    await expect(r.getByRole('switch')).not.toBeChecked();
    await r.getByRole('button',{name:'Edit feeding time 07:00'}).tap();
    const hour=c.getByRole('listbox',{name:'hour',exact:true}),minute=c.getByRole('listbox',{name:'minute',exact:true});
    await hour.getByRole('option',{name:'08',exact:true}).tap();
    await expect(hour.getByRole('option',{name:'08',exact:true})).toHaveAttribute('aria-selected','true');
    await minute.getByRole('option',{name:'01',exact:true}).tap();
    await expect(minute.getByRole('option',{name:'01',exact:true})).toHaveAttribute('aria-selected','true');
    await c.getByRole('button',{name:'Done',exact:true}).tap();
    await expect(times(c)).toHaveText(['08:01','18:00']);
    await expect.poll(()=>page.evaluate(()=>{const s=window.preview.simulator;return JSON.parse(s.snapshot()[s.helper].state)[0];})).toEqual(['08:01',3,0]);
    await c.getByRole('button',{name:'Feed now',exact:true}).tap();
    await expect(c.getByRole('dialog')).toBeVisible();
    await c.getByRole('button',{name:'Cancel',exact:true}).tap();
    expect(await page.evaluate(()=>window.preview.simulator.feedCommands)).toEqual([]);
    await checkLayout(c);
  });
});
