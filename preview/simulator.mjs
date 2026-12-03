// In-memory Home Assistant API double. No network, credentials or hardware.
import {setupId,helperName,managedAutomationId} from '../src/identity.mjs';
import {MAX_HELPER_LENGTH,MAX_PORTIONS} from '../src/constants.mjs';
import {buildAutomation} from '../src/automation.mjs';

export const DEFAULT_FEEDER='number.preview_feeder';
export const SAMPLE_SCHEDULE='[["07:00",2,1],["18:00",2,1]]';
const copy=value=>structuredClone(value);
const fail=(status,message)=>Object.assign(new Error(message),{status});

export function createSimulator({provisioned=true, schedule=SAMPLE_SCHEDULE, latency=0}={}) {
  const states={}, helpers=[], registry=[], automations=new Map(), listeners=new Set();
  const calls=[], feedCommands=[], failures=[];
  const id=setupId(DEFAULT_FEEDER), automationId=managedAutomationId(id);
  const helper='input_text.'+automationId;
  const automation='automation.'+automationId;
  let delay=latency;
  function setState(entity_id,state,attributes={}){
    states[entity_id]={entity_id,state:String(state),attributes:{...attributes}};
  }
  setState(DEFAULT_FEEDER,'1',{friendly_name:'Preview feeder',min:1,max:MAX_PORTIONS,step:1});
  setState('number.other_preview_feeder','1',{friendly_name:'Second preview feeder',min:1,max:MAX_PORTIONS,step:1});
  const slug=s=>s.toLowerCase().replace(/[^a-z0-9_]+/g,'_').replace(/^_+|_+$/g,'');
  function addHelper(data){
    const base=slug(data.name);let key=base,n=2;
    while(states['input_text.'+key])key=base+'_'+n++;
    const item={id:key,...copy(data)};
    helpers.push(item);
    const entity_id='input_text.'+key;
    registry.push({entity_id,platform:'input_text',unique_id:item.id});
    setState(entity_id,data.initial??'',{friendly_name:data.name,min:data.min,max:data.max,mode:data.mode});
    return item;
  }
  function putAutomation(key,body){
    const config={...copy(body),id:key};automations.set(key,config);
    let entry=registry.find(e=>e.platform==='automation'&&e.unique_id===key);
    if(!entry){entry={entity_id:'automation.'+slug(key),platform:'automation',unique_id:key};registry.push(entry);}
    const old=states[entry.entity_id];
    setState(entry.entity_id,old?.state??'on',{id:key,friendly_name:body.alias});
  }
  if(provisioned){
    addHelper({name:helperName(id),min:0,max:MAX_HELPER_LENGTH,mode:'text',icon:'mdi:calendar-clock'});
    states[helper].state=schedule;
    putAutomation(automationId,buildAutomation({title:'Cat feeder',feeder:DEFAULT_FEEDER,helper,setup_id:id}));
  }
  function snapshot(){return copy(states);}
  function publish(){for(const notify of [...listeners])notify();}
  async function request(kind,key,body,admin){
    calls.push(copy({kind,key,body,admin}));
    if(delay)await new Promise(resolve=>setTimeout(resolve,delay));
    const index=failures.findIndex(f=>f.kind===kind&&f.key===key);
    if(index>=0){const f=failures.splice(index,1)[0];throw fail(f.status,f.message);}
  }
  function client({admin=true}={}){
    const hass=()=>({
      states:snapshot(),user:{is_admin:admin,name:admin?'Preview administrator':'Preview user'},config:{time_zone:'Europe/Amsterdam'},
      async callApi(method,path,body){
        await request(method,path,body,admin);
        if(method==='GET'&&path.startsWith('states/')){
          const state=states[path.slice(7)];if(!state)throw fail(404,'Entity not found');return copy(state);
        }
        const prefix='config/automation/config/';
        if(path.startsWith(prefix)){
          if(!admin)throw fail(403,'Administrator access required');
          const key=path.slice(prefix.length);
          if(method==='GET'){if(!automations.has(key))throw fail(404,'Automation not found');return copy(automations.get(key));}
          if(method==='POST'){putAutomation(key,body);publish();return {result:'ok'};}
        }
        throw fail(400,'Unsupported REST request: '+method+' '+path);
      },
      async callWS(payload){
        await request('WS',payload.type,payload,admin);
        if(!admin)throw fail(403,'Administrator access required');
        if(payload.type==='input_text/list')return copy(helpers);
        if(payload.type==='config/entity_registry/list')return copy(registry);
        if(payload.type==='input_text/create'){
          const {type,...data}=payload;
          if(!data.name||data.max>MAX_HELPER_LENGTH||data.min<0||data.min>data.max)throw fail(400,'Invalid input_text config');
          const item=addHelper(data);publish();return copy(item);
        }
        throw fail(400,'Unsupported websocket request: '+payload.type);
      },
      async callService(domain,service,data,target){
        const key=domain+'.'+service;
        await request('SERVICE',key,{data,target},admin);
        const entity=target?.entity_id,state=states[entity];
        if(!state||!entity.startsWith(domain+'.'))throw fail(404,'Entity not found');
        if(service!=='set_value')throw fail(400,'Unsupported service: '+key);
        if(domain==='input_text'){
          if(typeof data.value!=='string'||data.value.length>state.attributes.max||data.value.length<state.attributes.min)throw fail(400,'Invalid helper value');
          state.state=data.value;
        }else if(domain==='number'){
          const {min,max,step}=state.attributes,n=data.value;
          if(['unknown','unavailable'].includes(state.state)||!Number.isFinite(n)||n<min||n>max||(n-min)%step!==0)throw fail(400,'Invalid feeder value');
          feedCommands.push({entity_id:entity,portions:n});
          state.state=String(n);
        }else throw fail(400,'Unsupported service: '+key);
        publish();
      }
    });
    return {get hass(){return hass();},subscribe(fn){
      const notify=()=>fn(hass());listeners.add(notify);notify();
      return ()=>listeners.delete(notify);
    }};
  }
  return {
    feeder:DEFAULT_FEEDER,helper,automation,client,snapshot,
    get calls(){return copy(calls);},get feedCommands(){return copy(feedCommands);},
    get helpers(){return copy(helpers);},get automations(){return copy([...automations.values()]);},
    clearCalls(){calls.length=0;},
    setLatency(ms){if(!Number.isFinite(ms)||ms<0)throw Error('Invalid latency');delay=ms;},
    failNext(kind,key,{status=503,message='Simulated request failure'}={}){failures.push({kind,key,status,message});},
    // External changes are intentionally allowed to contain malformed state.
    externalState(entity,value){if(!states[entity])throw fail(404,'Entity not found');states[entity].state=String(value);publish();},
    externalAttributes(entity,attributes){if(!states[entity])throw fail(404,'Entity not found');states[entity].attributes=copy(attributes);publish();}
  };
}
