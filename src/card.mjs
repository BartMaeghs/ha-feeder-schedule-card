import {MAX_ROWS, MAX_PORTIONS, SAVE_DELAY_MS, WHEEL_ITEM_HEIGHT} from './constants.mjs';
import {setupId, helperName, managedAutomationId} from './identity.mjs';
import {encodeSchedule, decodeSchedule} from './schedule.mjs';
import {provision, verifyManagedAutomation} from './provisioning.mjs';
import {saveSchedule} from './storage.mjs';
import {canonical, esc} from './utils.mjs';
import {renderCard} from './card-view.mjs';
import {bindWheels, wheelIndex, syncWheel} from './dialogs.mjs';
import './editor.mjs';
const clone = x => JSON.parse(JSON.stringify(x));
const sortRows = rows => rows.sort((a,b) => a.time.localeCompare(b.time));
class FeederScheduleCard extends HTMLElement {
  constructor(){
    super();this.attachShadow({mode:'open'});this.rows=[];this.manual=1;
    this.error='';this.feedError='';this.notice='';this.dirty=false;this.saving=false;this.loading=false;this.feeding=false;
    this.rev=0;this.timer=null;this.conflict=false;this.timePicker=null;this.pendingFeed=false;this.pendingReload=false;this.pendingSetup=false;
    this.syncing=false;this.syncRequested=false;this.syncEpoch=0;this.loadToken=0;this.loaded=false;this.setupBusy=false;
    this.onUnload=e=>{if(this.dirty||this.saving){e.preventDefault();e.returnValue='';}};
    this.onVisibility=()=>{if(document.visibilityState==='hidden'){if(this.dirty&&!this.saving&&!this.conflict&&!this.error)this.save();}else this.requestSync();};
    this.shadowRoot.addEventListener('change',e=>this.change(e));this.shadowRoot.addEventListener('click',e=>this.click(e));
  }
  static getConfigElement(){return document.createElement('feeder-schedule-card-editor');}
  static getStubConfig(){return {title:'Cat feeder'};}
  connectedCallback(){document.addEventListener('visibilitychange',this.onVisibility);this.tryLoad();this.requestSync();this.updateUnload();}
  disconnectedCallback(){
    document.removeEventListener('visibilitychange',this.onVisibility);window.removeEventListener('beforeunload',this.onUnload);
    clearTimeout(this.timer);this.timer=null;this.invalidateLoad();this.timePicker=null;this.pendingFeed=false;this.pendingSetup=false;
    if(this.dirty&&!this.saving){if(!this.conflict&&!this.error&&this.canEdit)this.save();else this.warnDetached();}
  }
  invalidateLoad(){this.loadToken++;this.syncEpoch++;this.loading=false;this.syncRequested=false;}
  warnDetached(){
    const message='Feeder schedule has unsaved changes. Reopen the card and check the stored schedule before relying on it.';
    const host=document.querySelector('home-assistant')??window;
    host.dispatchEvent(new CustomEvent('hass-notification',{detail:{message,duration:15000},bubbles:true,composed:true}));
    console.warn(message);
  }
  updateUnload(){if(this.isConnected&&(this.dirty||this.saving))window.addEventListener('beforeunload',this.onUnload);else window.removeEventListener('beforeunload',this.onUnload);}
  setConfig(config){
    if(config.feeder&&!/^number\.[a-z0-9_]+$/.test(config.feeder))throw Error('Select a number entity.');
    if(this.config&&canonical(this.config)===canonical(config))return;
    if(this.dirty||this.saving||this.setupBusy||this.feeding)throw Error('Wait for pending changes before changing card configuration.');
    clearTimeout(this.timer);this.invalidateLoad();
    this.config={...config};this.id=config.feeder?setupId(config.feeder):null;
    this.loaded=false;this.loading=false;this.original=null;this.rows=[];this.helper=null;this.automation=null;this.timePicker=null;this.pendingFeed=false;this.pendingSetup=false;this.feedError='';this.notice='';this.pendingReload=false;
    this.error='';this.conflict=false;this.status=null;this.lastSeen=null;this.resolveEntities();this.render();this.tryLoad();
  }
  resolveEntities(){
    if(!this.id||!this._hass)return;
    const states=Object.values(this._hass.states);
    const helpers=states.filter(s=>s.entity_id.startsWith('input_text.')&&s.attributes?.friendly_name===helperName(this.id));
    const automations=states.filter(s=>s.entity_id.startsWith('automation.')&&s.attributes?.id===managedAutomationId(this.id));
    this.helper=helpers.length===1?helpers[0].entity_id:null;
    this.automation=automations.length===1?automations[0].entity_id:null;
    this.ambiguous=helpers.length>1||automations.length>1;
  }
  set hass(hass){
    this._hass=hass;if(!this.config)return;
    const oldHelper=this.helper,oldAutomation=this.automation;this.resolveEntities();
    const s=hass.states[this.config.feeder],raw=hass.states[this.helper]?.state;
    const status=JSON.stringify([this.helper,this.automation,this.ambiguous,s?.state==='unavailable',s?.state==='unknown',s?.attributes?.min,s?.attributes?.max,s?.attributes?.step,hass.user?.is_admin]);
    if(oldHelper!==this.helper||oldAutomation!==this.automation){
      this.invalidateLoad();
      if(this.dirty||this.saving){this.conflict=true;this.error='Managed entities changed. Reload before editing again.';}
      else if(this.loaded){this.loaded=false;this.original=null;this.rows=[];this.syncEpoch++;}
    }
    if(status!==this.status){this.status=status;this.render();}else this.updateAutomationWarning();
    if(raw!==this.lastSeen){this.lastSeen=raw;this.requestSync();}
    this.tryLoad();
  }
  updateAutomationWarning(){const el=this.shadowRoot.querySelector('.automation-warning');if(el)el.hidden=this._hass?.states[this.automation]?.state==='on';}
  getCardSize(){return Math.max(3,this.rows.length+3);}
  get limits(){const a=this._hass?.states[this.config?.feeder]?.attributes;if(!a||!Number.isFinite(a.min)||!Number.isFinite(a.max))return null;const min=Math.max(1,Math.ceil(a.min)),max=Math.min(MAX_PORTIONS,Math.floor(a.max));return max>=min&&Number(a.step)===1&&Number.isInteger(a.min)?{min,max}:null;}
  get available(){const s=this._hass?.states[this.config?.feeder];return !!s&&!['unavailable','unknown'].includes(s.state)&&!!this.limits;}
  get canEdit(){return this.loaded&&!this.loading&&!this.conflict&&!!this.helper&&!!this.automation&&!!this.limits;}
  get ready(){return !!this.helper&&!!this.automation&&!this.ambiguous;}
  get rangeMismatch(){const l=this.limits;return !!l&&this.rows.some(r=>r.portions<l.min||r.portions>l.max);}
  tryLoad(){if(this.isConnected&&this.ready&&!this.loaded&&!this.loading&&!this.setupBusy&&!this.error)this.load();}
  async setup(){
    if(this.setupBusy||!this._hass?.user?.is_admin||!this.config?.feeder||!this.limits||this.ambiguous)return;
    this.setupBusy=true;this.error='';this.render();
    try{
      const result=await provision(this._hass,{...this.config,setup_id:this.id});
      this.helper=result.helper;this.automation=result.automation;this.loaded=false;
      await this.load();
    }catch(e){this.error=e.message||String(e);}
    finally{this.setupBusy=false;this.render();}
  }
  async load(){
    if(!this.isConnected||this.loading||this.saving||!this.ready)return;
    this.timePicker=null;this.pendingFeed=false;this.pendingSetup=false;this.pendingReload=false;clearTimeout(this.timer);
    this.invalidateLoad();this.loading=true;this.error='';this.render();
    const token=this.loadToken,helper=this.helper;
    const current=()=>token===this.loadToken&&helper===this.helper&&this.isConnected;
    try{
      const state=await this._hass.callApi('GET','states/'+helper);
      if(!current())return;
      await verifyManagedAutomation(this._hass,this.config,helper);
      if(!current())return;
      this.rows=decodeSchedule(state.state);this.original=state.state;this.loaded=true;this.dirty=false;this.conflict=false;
      if(this.limits)this.manual=this.limits.min;
    }catch(e){if(current()){this.error=e.message||String(e);this.loaded=false;}}
    finally{if(current()){this.loading=false;this.updateUnload();this.render();if(this.loaded&&this._hass.states[helper]?.state!==this.original)this.requestSync();}}
  }
  get syncPaused(){
    return this.saving||this.dirty||this.conflict||this.timePicker||this.pendingFeed||this.pendingSetup||this.feeding;
  }
  requestSync(){
    if(!this.isConnected||!this.loaded||this.loading)return;
    this.syncRequested=true;
    if(!this.syncPaused&&!this.syncing)this.sync();
  }
  async sync(){
    if(!this.syncRequested||this.syncing||this.loading||this.syncPaused||!this.loaded||!this.isConnected)return;
    this.syncRequested=false;this.syncing=true;const epoch=this.syncEpoch,helper=this.helper;
    try{
      const state=await this._hass.callApi('GET','states/'+helper);
      if(epoch!==this.syncEpoch||this.loading||this.syncPaused||!this.isConnected){this.syncRequested=true;return;}
      if(state.state!==this.original){this.rows=decodeSchedule(state.state);this.original=state.state;this.error='';this.render();}
    }catch(e){if(epoch===this.syncEpoch&&!this.dirty&&!this.saving){this.error='Could not synchronize schedule: '+(e.message||String(e));this.conflict=true;this.render();}}
    finally{this.syncing=false;if(this.syncRequested&&!this.loading&&!this.syncPaused&&this.isConnected)this.sync();}
  }
  validate(rows){const l=this.limits;if(!l)throw Error('Feeder portion limits are unavailable or unsupported.');return encodeSchedule(rows,l);}
  edited(){this.timePicker=null;this.rev++;this.syncEpoch++;this.dirty=true;this.updateUnload();this.error='';this.notice='';clearTimeout(this.timer);this.render();this.timer=setTimeout(()=>this.save(),SAVE_DELAY_MS);}
  async save(){
    clearTimeout(this.timer);this.timer=null;
    if(!this.dirty||this.saving)return;
    if(!this.canEdit){
      if(!this.conflict||!this.error){
        this.error=!this.limits
          ? 'Feeder portion limits are unavailable or unsupported. Changes have not been saved.'
          : 'Schedule cannot be edited right now. Changes have not been saved.';
      }
      this.updateStatus();
      if(!this.isConnected)this.warnDetached();
      return;
    }
    const rev=this.rev,rows=clone(this.rows),helper=this.helper,previous=this.original;
    let desired;try{desired=this.validate(rows);}catch(e){this.error=e.message;this.updateStatus();if(!this.isConnected)this.warnDetached();return;}
    this.saving=true;this.updateUnload();this.error='';this.updateStatus();
    try{
      const stored=await saveSchedule(this._hass,helper,rows,previous,this.limits,()=>{
        if(helper!==this.helper||this.conflict||!this.canEdit)throw Error('Managed entities changed during save.');
        this.validate(rows);
      });
      if(helper!==this.helper||this.conflict)throw Error('Managed entities changed during save.');
      this.original=stored;if(this.rev===rev)this.dirty=false;
    }catch(e){
      this.error=e.message||String(e);
      try{
        const state=await this._hass.callApi('GET','states/'+helper);
        if(helper===this.helper&&!this.conflict&&state.state===desired){this.original=desired;if(this.rev===rev)this.dirty=false;this.error='';}
        else if(state.state!==previous||helper!==this.helper)this.conflict=true;
      }catch{}
    }finally{
      this.saving=false;this.updateUnload();if(this.conflict)this.render();else this.updateStatus();
      if(this.dirty&&this.rev!==rev&&!this.conflict&&!this.error){
        clearTimeout(this.timer);if(this.isConnected)this.timer=setTimeout(()=>this.save(),SAVE_DELAY_MS);else if(this.canEdit)this.save();else this.warnDetached();
      }else if(!this.dirty)this.requestSync();
      else if(!this.isConnected)this.warnDetached();
    }
  }
  change(e){const el=e.target;if(el.dataset.field!=='enabled'||!this.canEdit)return;const r=this.rows[Number(el.dataset.index)];if(!r)return;if(el.checked&&this.rows.some(x=>x!==r&&x.enabled&&x.time===r.time)){el.checked=false;this.error='This time is already active.';this.updateStatus();return;}r.enabled=el.checked;this.edited();}
  focusTimeRow(row){const index=this.rows.indexOf(row);if(index>=0)this.shadowRoot.querySelector('[data-action="pick-time"][data-index="'+index+'"]')?.focus({preventScroll:true});}
  cancelTime(){const row=this.timePicker?.row;this.timePicker=null;this.render();this.focusTimeRow(row);this.requestSync();}
  confirmTime(){
    if(!this.canEdit||!this.timePicker)return;
    const p=this.timePicker;
    const h=wheelIndex(this.shadowRoot.querySelector('[data-wheel=hour]'));
    const m=wheelIndex(this.shadowRoot.querySelector('[data-wheel=minute]'));
    const time=[h,m].map(x=>String(x).padStart(2,'0')).join(':');
    if(p.row.enabled&&this.rows.some(r=>r!==p.row&&r.enabled&&r.time===time)){
      this.shadowRoot.querySelector('.picker-error').textContent='This time is already active.';
      return;
    }
    this.timePicker=null;
    if(time===p.row.time){
      this.render();
      this.focusTimeRow(p.row);
      this.requestSync();
      return;
    }
    p.row.time=time;
    sortRows(this.rows);
    this.edited();
    this.focusTimeRow(p.row);
  }
  async confirmFeed(l){
    if(!this.pendingFeed||!this.available||this.feeding)return;
    const n=this.manual;
    if(!Number.isInteger(n)||n<l.min||n>l.max)return;
    this.pendingFeed=false;
    this.feeding=true;
    this.feedError='';
    this.notice='';
    this.render();
    try{
      await this._hass.callService('number','set_value',{value:n},{entity_id:this.config.feeder});
      this.notice='Feeding command sent.';
    }catch(e){
      const detail=e.message||String(e);
      const rejected=['unauthorized','service_not_found','invalid_format'].includes(e?.code)||
        [400,401,403,404].includes(Number(e?.status??e?.status_code));
      this.feedError=rejected?'Feeding command rejected. '+detail:'Feeding outcome unknown. Check the feeder before trying again. '+detail;
    }finally{
      this.feeding=false;
      this.render();
      this.requestSync();
    }
  }
  async click(e){const btn=e.target.closest('button');if(!btn||btn.disabled)return;const a=btn.dataset.action,l=this.limits;
    if(a==='setup'){this.pendingSetup=true;this.render();return;}
    if(a==='cancel-setup'){this.pendingSetup=false;this.render();this.requestSync();return;}
    if(a==='confirm-setup'){this.pendingSetup=false;await this.setup();return;}
    if(a==='pick-time'){if(!this.canEdit)return;const i=Number(btn.dataset.index),r=this.rows[i];if(!r)return;const [hour,minute]=r.time.split(':').map(Number);this.timePicker={row:r,hour,minute};this.render();return;}
    if(a==='wheel-option'){const el=btn.closest('.wheel');if(el){el.scrollTop=Number(btn.dataset.value)*WHEEL_ITEM_HEIGHT;syncWheel(el);}return;}
    if(a==='cancel-time'){this.cancelTime();return;}
    if(a==='done-time'){this.confirmTime();return;}
    if(a==='reload'){if(this.dirty){this.pendingReload=true;this.render();}else await this.load();return;}
    if(a==='cancel-reload'){this.pendingReload=false;this.render();return;}
    if(a==='confirm-reload'){this.pendingReload=false;await this.load();return;}
    if(a==='cancel-feed'){this.pendingFeed=false;this.render();this.requestSync();return;}
    if(a==='retry'){await this.save();return;}
    if(a==='manual-minus'||a==='manual-plus'){if(!this.available||this.feeding)return;this.pendingFeed=false;this.manual=Math.min(l.max,Math.max(l.min,this.manual+(a.endsWith('plus')?1:-1)));this.render();return;}
    if(a==='feed'){if(!this.available||this.feeding)return;this.pendingFeed=true;this.render();return;}
    if(a==='confirm-feed'){await this.confirmFeed(l);return;}
    this.editRow(a,Number(btn.dataset.index),l);
  }
  editRow(action,index,limits){
    if(!this.canEdit)return;
    this.timePicker=null;
    const row=this.rows[index];
    switch(action){
      case 'add':
        if(this.rows.length>=MAX_ROWS||this.rows.some(r=>r.enabled&&r.time==='00:00'))return;
        this.rows.push({time:'00:00',portions:limits.min,enabled:true});
        sortRows(this.rows);
        break;
      case 'delete':
        if(!row)return;
        this.rows.splice(index,1);
        break;
      case 'minus':
      case 'plus':
        if(!row)return;
        row.portions=Math.min(limits.max,Math.max(limits.min,row.portions+(action==='plus'?1:-1)));
        break;
      default:return;
    }
    this.edited();
  }
  updateStatus(){const el=this.shadowRoot.querySelector('.save-status');if(!el)return;el.innerHTML=this.error?`<span class="error" role="alert">${esc(this.error)}</span><div class="recovery">${this.dirty&&!this.conflict?`<button data-action="retry"${this.canEdit?'':' disabled'}>Retry</button>`:''}<button data-action="reload">Reload schedule</button></div>`:'';el.hidden=!el.innerHTML;}
  render(){if(!this.config)return;if(this.timePicker&&(!this.canEdit||!this.rows.includes(this.timePicker.row)))this.timePicker=null;const l=this.limits,ed=this.canEdit?'':'disabled',mDis=!this.available||this.feeding?'disabled':'';const manual=Math.min(l?.max??this.manual,Math.max(l?.min??1,this.manual));this.manual=manual;this.shadowRoot.innerHTML=renderCard(this,l,ed,mDis,manual);this.updateStatus();const dialog=this.shadowRoot.querySelector('dialog');if(dialog){dialog.addEventListener('cancel',e=>{e.preventDefault();if(this.timePicker)this.cancelTime();else{this.pendingFeed=false;this.pendingSetup=false;this.render();this.requestSync();}});dialog.showModal();bindWheels(this);}}
}
if(!customElements.get('feeder-schedule-card'))customElements.define('feeder-schedule-card',FeederScheduleCard);


window.customCards=window.customCards||[];
if(!window.customCards.some(c=>c.type==='feeder-schedule-card'))window.customCards.push({type:'feeder-schedule-card',name:'Feeder Schedule Card',description:'Schedule and manually dispense pet food.'});
