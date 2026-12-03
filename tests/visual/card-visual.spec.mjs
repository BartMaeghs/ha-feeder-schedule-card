import {test,expect} from '@playwright/test';
const card=page=>page.locator('feeder-schedule-card').first();
async function open(page,width,theme,setup=''){
  await page.setViewportSize({width,height:width<=390?740:900});
  await page.goto('/?theme='+theme+setup);
  await page.evaluate(()=>document.fonts.ready.then(()=>true));
  await expect(card(page)).toBeVisible();
  if(!setup)await expect(card(page).getByRole('button',{name:'Edit feeding time 07:00'})).toBeVisible();
  return card(page);
}
async function screenshot(page,c,name){
  await page.mouse.move(0,0);
  await expect(c).toHaveScreenshot(name+'.png');
}
async function external(page,value){
  await page.evaluate(value=>{const s=window.preview.simulator;s.externalState(s.helper,value);},value);
}
for(const width of [320,390,768,1440]){
  for(const theme of ['light','dark']){
    test('default '+width+' '+theme,async({page})=>{
      const c=await open(page,width,theme);
      await screenshot(page,c,'default-'+width+'-'+theme);
    });
  }
}
for(const theme of ['light','dark']){
  test('empty schedule '+theme,async({page})=>{
    const c=await open(page,390,theme);
    await external(page,'[]');
    await expect(c.getByText('No scheduled feedings')).toBeVisible();
    await screenshot(page,c,'empty-390-'+theme);
  });
  test('full schedule '+theme,async({page})=>{
    const c=await open(page,390,theme);
    const rows=Array.from({length:18},(_,i)=>[String(i+1).padStart(2,'0')+':00',(i%5)+1,i%3?1:0]);
    await external(page,JSON.stringify(rows));
    await expect(c.locator('.schedule-rows .row')).toHaveCount(18);
    await screenshot(page,c,'full-390-'+theme);
  });
  test('time picker '+theme,async({page})=>{
    const c=await open(page,320,theme);
    await c.getByRole('button',{name:'Edit feeding time 07:00'}).click();
    await expect(c.getByRole('listbox',{name:'hour',exact:true}).getByRole('option',{name:'07',exact:true})).toHaveAttribute('aria-selected','true');
    await expect(c.getByRole('dialog',{name:'Select feeding time'})).toBeVisible();
    await page.mouse.move(0,0);
    await expect(page).toHaveScreenshot('time-picker-320-'+theme+'.png');
  });
  test('manual confirmation '+theme,async({page})=>{
    const c=await open(page,320,theme);
    await c.getByRole('button',{name:'Feed now',exact:true}).click();
    await expect(c.getByRole('dialog')).toBeVisible();
    await page.mouse.move(0,0);
    await expect(page).toHaveScreenshot('manual-dialog-320-'+theme+'.png');
  });
  test('save failure '+theme,async({page})=>{
    const c=await open(page,390,theme);
    await page.evaluate(()=>window.preview.simulator.failNext('SERVICE','input_text.set_value'));
    await c.getByRole('button',{name:'Increase portions',exact:true}).first().click();
    await expect(c.getByRole('alert')).toContainText('Simulated request failure');
    await screenshot(page,c,'save-error-390-'+theme);
  });
  test('unprovisioned '+theme,async({page})=>{
    const c=await open(page,390,theme,'&setup=empty');
    await expect(c.getByRole('button',{name:'Set up',exact:true})).toBeVisible();
    await screenshot(page,c,'setup-390-'+theme);
  });
}
