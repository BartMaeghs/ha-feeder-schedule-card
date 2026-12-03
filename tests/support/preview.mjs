import {expect} from '@playwright/test';

export const INITIAL=[['07:00',2,1],['18:00',2,1]];
export const card=page=>page.locator('feeder-schedule-card').first();
export const row=(c,index)=>c.locator('.schedule-rows .row').nth(index);
export const button=(c,name)=>c.getByRole('button',{name:name==='Add feeding time'?'＋ Add feeding time':name,exact:true});
export const times=c=>c.locator('.schedule-rows .time-field');
export const schedule=page=>page.evaluate(()=>{
  const s=window.preview.simulator;return JSON.parse(s.snapshot()[s.helper].state);
});
export const expectSchedule=async(page,expected)=>expect.poll(()=>schedule(page)).toEqual(expected);
export const external=(page,value,kind='helper')=>page.evaluate(({value,kind})=>{
  const s=window.preview.simulator;s.externalState(s[kind],value);
},{value,kind});
export const failNext=(page,kind,key)=>page.evaluate(({kind,key})=>window.preview.simulator.failNext(kind,key),{kind,key});
export const feeds=page=>page.evaluate(()=>window.preview.simulator.feedCommands);
export const calls=page=>page.evaluate(()=>window.preview.simulator.calls);
export const clearCalls=page=>page.evaluate(()=>window.preview.simulator.clearCalls());

export async function open(page,query=''){
  await page.goto('/'+query);
  const c=card(page);
  await expect(button(c,'Edit feeding time 07:00')).toBeVisible();
  return c;
}
export async function setWheel(c,name,value){
  const wheel=c.getByRole('listbox',{name,exact:true});
  // Exercise the real scrolling control, including its selected-option state.
  await wheel.evaluate((el,v)=>{el.scrollTop=v*32;},value);
  await expect(wheel.getByRole('option',{name:String(value).padStart(2,'0'),exact:true})).toHaveAttribute('aria-selected','true');
}
export async function pick(c,from,h,m){
  await button(c,'Edit feeding time '+from).click();
  await setWheel(c,'hour',h);await setWheel(c,'minute',m);
}
