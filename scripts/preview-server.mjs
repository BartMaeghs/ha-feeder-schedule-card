import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
const root=new URL('../',import.meta.url);
const routes=new Map([
  ['/','preview/index.html'],['/preview/','preview/index.html'],['/preview/index.html','preview/index.html'],
  ['/preview/preview.css','preview/preview.css'],['/preview/preview.mjs','preview/preview.mjs'],
  ['/preview/app.mjs','preview/app.mjs'],
  ['/preview/simulator.mjs','preview/simulator.mjs'],
  ['/src/identity.mjs','src/identity.mjs'],['/src/constants.mjs','src/constants.mjs'],
  ['/src/automation.mjs','src/automation.mjs'],
  ['/dist/feeder-schedule-card.js','dist/feeder-schedule-card.js']
]);
const types={html:'text/html; charset=utf-8',css:'text/css; charset=utf-8',mjs:'text/javascript; charset=utf-8',js:'text/javascript; charset=utf-8'};
const port=Number(process.env.PORT??4173);
const server=createServer(async(req,res)=>{
  const path=new URL(req.url,'http://127.0.0.1').pathname,file=routes.get(path);
  if(!file||!['GET','HEAD'].includes(req.method)){res.writeHead(404);res.end('Not found');return;}
  try{
    const body=await readFile(new URL(file,root));
    res.writeHead(200,{'Content-Type':types[file.split('.').at(-1)],'Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'none'; img-src 'self' data:"});
    res.end(req.method==='HEAD'?undefined:body);
  }catch{res.writeHead(404);res.end('File missing. Run npm run build first.');}
});
server.listen(port,'127.0.0.1',()=>console.log('Preview: http://127.0.0.1:'+server.address().port));
