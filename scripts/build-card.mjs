import {build} from 'esbuild';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';

const root=new URL('../',import.meta.url);
const license=(await readFile(new URL('LICENSE',root),'utf8')).trim();
if(!license || license.includes('*/'))throw Error('Invalid distribution license notice');

await build({
  absWorkingDir:fileURLToPath(root),
  entryPoints:['src/card.mjs'],
  bundle:true,
  minify:true,
  format:'esm',
  platform:'browser',
  target:'es2020',
  outfile:'dist/feeder-schedule-card.js',
  banner:{js:'/*!\n'+license+'\n*/'}
});
