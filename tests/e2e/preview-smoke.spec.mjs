import {test,expect} from '@playwright/test';
test('production bundle renders in isolated preview and shares simulated state',async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/?role=user&second=1');
  const first=page.locator('feeder-schedule-card').nth(0),second=page.locator('feeder-schedule-card').nth(1);
  await expect(first.getByRole('button',{name:'Edit feeding time 07:00'})).toBeVisible();
  await expect(second.getByRole('button',{name:'Edit feeding time 18:00'})).toBeVisible();
  await first.getByRole('button',{name:'Add feeding time'}).click();
  await expect(second.getByRole('button',{name:'Edit feeding time 00:00'})).toBeVisible();
  expect(await page.evaluate(()=>window.preview.simulator.feedCommands)).toEqual([]);
  expect(errors).toEqual([]);
});
