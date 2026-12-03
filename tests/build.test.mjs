import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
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

test('preview HTTP server serves every module in the application graph',{timeout:15000},async t=>{
  const root=fileURLToPath(new URL('../',import.meta.url));
  const graph=await build({absWorkingDir:root,entryPoints:['preview/app.mjs'],bundle:true,write:false,metafile:true,platform:'browser'});
  const files=['/', '/preview/preview.css', '/preview/preview.mjs', '/dist/feeder-schedule-card.js',
    ...Object.keys(graph.metafile.inputs).map(path=>'/'+path)];
  const child=spawn(process.execPath,['scripts/preview-server.mjs'],{
    cwd:root,env:{...process.env,PORT:'0'},stdio:['ignore','pipe','pipe']
  });
  t.after(()=>child.kill());
  const base=await new Promise((resolve,reject)=>{
    child.once('error',reject);
    child.once('exit',code=>reject(Error('Preview server exited: '+code)));
    let output='';
    child.stdout.on('data',data=>{
      output+=data;
      const match=output.match(/Preview: (http:\/\/127\.0\.0\.1:\d+)/);
      if(match)resolve(match[1]);
    });
  });
  for(const path of new Set(files)){
    const response=await fetch(base+path);
    assert.equal(response.status,200,'Preview route '+path);
    if(path.endsWith('.mjs')||path.endsWith('.js'))assert.match(response.headers.get('content-type'),/javascript/);
    await response.arrayBuffer();
  }
  const rejected=await fetch(base+'/package.json');
  assert.equal(rejected.status,404,'Non-preview files must remain inaccessible');
  await rejected.arrayBuffer();
});

test('HACS manifest targets the tested release bundle and hides branch builds',async()=>{
  const readJson=async path=>JSON.parse(await readFile(new URL('../'+path,import.meta.url),'utf8'));
  const manifest=await readJson('hacs.json');
  assert.deepEqual(manifest,{
    name:'Feeder Schedule Card',
    filename:'feeder-schedule-card.js',
    hide_default_branch:true
  });
  assert.deepEqual(await readdir(new URL('../dist/',import.meta.url)),[manifest.filename]);
  const pkg=await readJson('package.json'),lock=await readJson('package-lock.json');
  assert.match(pkg.version,/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/);
  assert.equal(lock.version,pkg.version);
  assert.equal(lock.packages[''].version,pkg.version);
});

test('both standalone distributions contain the complete MIT license notice',async()=>{
  const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');
  const license=(await read('LICENSE')).trim();
  const bundle=await read('dist/feeder-schedule-card.js');
  const preview=await read('dist-preview/feeder-schedule-card-preview.html');
  assert.ok(bundle.startsWith('/*!\n'+license+'\n*/'),'JavaScript license missing or incomplete');
  assert.ok(preview.includes('/*!\n'+license+'\n*/'),'Offline HTML license missing or incomplete');
});
