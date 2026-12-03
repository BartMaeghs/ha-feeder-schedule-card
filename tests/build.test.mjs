import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
test('production bundle is a single file and registers both custom elements',async()=>{
  assert.deepEqual(await readdir(new URL('../dist/',import.meta.url)),['feeder-schedule-card.js']);
  const source=await readFile(new URL('../dist/feeder-schedule-card.js',import.meta.url),'utf8');
  assert.ok(source.length>1000);
  const registry=new Map();
  globalThis.HTMLElement=class {};
  globalThis.customElements={get:n=>registry.get(n),define:(n,c)=>registry.set(n,c)};
  globalThis.window={};
  try{
    await import('../dist/feeder-schedule-card.js');
    assert.ok(registry.has('feeder-schedule-card'));
    assert.ok(registry.has('feeder-schedule-card-editor'));
    assert.ok(window.customCards.some(c=>c.type==='feeder-schedule-card'));
  }finally{delete globalThis.HTMLElement;delete globalThis.customElements;delete globalThis.window;}
});
