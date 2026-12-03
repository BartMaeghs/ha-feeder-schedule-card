import {build} from 'esbuild';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const root=new URL('../',import.meta.url);
const read=path=>readFile(new URL(path,root),'utf8');
const [template,css,card]=await Promise.all([
  read('preview/index.html'),read('preview/preview.css'),read('dist/feeder-schedule-card.js')
]);
const result=await build({
  entryPoints:[fileURLToPath(new URL('preview/app.mjs',root))],
  bundle:true,write:false,format:'iife',platform:'browser',target:'es2020',minify:true
});
const app=result.outputFiles[0].text;
const escapeScript=source=>source.replace(/<\/script/gi,match=>'<\\/'+match.slice(2));
const escapeStyle=source=>source.replace(/<\/style/gi,match=>'<\\/'+match.slice(2));
const stylesheet='<link rel="stylesheet" href="/preview/preview.css">';
const script='<script type="module" src="/preview/preview.mjs"></script>';
if(!template.includes(stylesheet)||!template.includes(script))throw Error('Preview template markers missing');
const csp='<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; connect-src \'none\'; img-src data:">';
const html=template.replace(stylesheet,()=>csp+'\n<style>'+escapeStyle(css)+'</style>')
  .replace(script,()=>'<script type="module">\n'+escapeScript(card)+'\n;\n'+escapeScript(app)+'\n</script>');
const output=new URL('dist-preview/feeder-schedule-card-preview.html',root);
await mkdir(new URL('dist-preview/',root),{recursive:true});
await writeFile(output,html,'utf8');
console.log('Generated '+fileURLToPath(output)+' ('+Buffer.byteLength(html)+' bytes)');
