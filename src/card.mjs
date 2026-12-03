import {CARD_STYLE} from './card-style.mjs';
import { MAX_ROWS, MAX_PORTIONS, SAVE_DELAY_MS, setupId, encodeSchedule, decodeSchedule, provision, saveSchedule, verifyManagedAutomation } from './schedule-backend.mjs';
const clone = x => JSON.parse(JSON.stringify(x));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sortRows = rows => rows.sort((a,b) => a.time.localeCompare(b.time));
const icons={cat:'<path d="M12 5c-1.6 0-3 .4-4.1 1L4 3v8c0 5 3.6 9 8 9s8-4 8-9V3l-3.9 3A9 9 0 0 0 12 5Z"/><path d="M8 13h.01M16 13h.01M11 16h2"/>',trash:'<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 10v7m4-7v7"/>',feed:'<path d="M4 3v7a3 3 0 0 0 6 0V3M7 3v18M20 3c-3 0-5 3-5 7v3h5m0-10v18"/>'};
const icon=name=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
const canonical=o=>JSON.stringify(o, (_,v)=>v && typeof v==='object' && !Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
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
    const helpers=states.filter(s=>s.entity_id.startsWith('input_text.')&&s.attributes?.friendly_name==='Feeder Schedule '+this.id);
    const automations=states.filter(s=>s.entity_id.startsWith('automation.')&&s.attributes?.id==='feeder_schedule_'+this.id);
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
  requestSync(){
    if(!this.isConnected||!this.loaded||this.loading)return;
    this.syncRequested=true;
    if(!this.saving&&!this.dirty&&!this.conflict&&!this.syncing&&!this.timePicker&&!this.pendingFeed&&!this.pendingSetup&&!this.feeding)this.sync();
  }
  async sync(){
    if(!this.syncRequested||this.syncing||this.loading||this.saving||this.dirty||this.conflict||this.timePicker||this.pendingFeed||this.pendingSetup||this.feeding||!this.loaded||!this.isConnected)return;
    this.syncRequested=false;this.syncing=true;const epoch=this.syncEpoch,helper=this.helper;
    try{
      const state=await this._hass.callApi('GET','states/'+helper);
      if(epoch!==this.syncEpoch||this.dirty||this.saving||this.loading||this.conflict||!this.isConnected||this.timePicker||this.pendingFeed||this.pendingSetup||this.feeding){this.syncRequested=true;return;}
      if(state.state!==this.original){this.rows=decodeSchedule(state.state);this.original=state.state;this.error='';this.render();}
    }catch(e){if(epoch===this.syncEpoch&&!this.dirty&&!this.saving){this.error='Could not synchronize schedule: '+(e.message||String(e));this.conflict=true;this.render();}}
    finally{this.syncing=false;if(this.syncRequested&&!this.loading&&!this.dirty&&!this.saving&&!this.timePicker&&!this.pendingFeed&&!this.pendingSetup&&!this.feeding&&!this.conflict&&this.isConnected)this.sync();}
  }
  validate(rows){const l=this.limits;if(!l)throw Error('Feeder portion limits are unavailable or unsupported.');return encodeSchedule(rows,l);}
  edited(){this.timePicker=null;this.rev++;this.syncEpoch++;this.dirty=true;this.updateUnload();this.error='';this.notice='';clearTimeout(this.timer);this.render();this.timer=setTimeout(()=>this.save(),SAVE_DELAY_MS);}
  async save(){
    clearTimeout(this.timer);this.timer=null;if(!this.dirty||this.saving||!this.canEdit)return;
    const rev=this.rev,rows=clone(this.rows),helper=this.helper,previous=this.original;
    let desired;try{desired=this.validate(rows);}catch(e){this.error=e.message;this.updateStatus();return;}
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
  wheel(kind,count){return `<div class="wheel" data-wheel="${kind}" tabindex="0" role="listbox" aria-label="${kind}">${Array.from({length:count},(_,i)=>`<button role="option" aria-selected="false" data-action="wheel-option" data-value="${i}" tabindex="-1">${String(i).padStart(2,'0')}</button>`).join('')}</div>`;}
  wheelIndex(el){return Math.max(0,Math.min(el.children.length-1,Math.round(el.scrollTop/32)));}
  syncWheel(el){const v=this.wheelIndex(el);Array.from(el.children).forEach((b,i)=>b.setAttribute('aria-selected',String(i===v)));}
  bindWheels(){if(!this.timePicker)return;for(const el of this.shadowRoot.querySelectorAll('.wheel')){const v=this.timePicker[el.dataset.wheel];el.scrollTop=v*32;this.syncWheel(el);el.addEventListener('scroll',()=>{if(!this.timePicker||!el.isConnected)return;this.timePicker[el.dataset.wheel]=this.wheelIndex(el);this.syncWheel(el);},{passive:true});el.addEventListener('keydown',e=>{if(!['ArrowUp','ArrowDown','Home','End'].includes(e.key))return;e.preventDefault();const n=this.wheelIndex(el),last=el.children.length-1;el.scrollTop=32*(e.key==='Home'?0:e.key==='End'?last:Math.max(0,Math.min(last,n+(e.key==='ArrowDown'?1:-1))));this.syncWheel(el);});}}
  focusTimeRow(row){const index=this.rows.indexOf(row);if(index>=0)this.shadowRoot.querySelector('[data-action="pick-time"][data-index="'+index+'"]')?.focus({preventScroll:true});}
  cancelTime(){const row=this.timePicker?.row;this.timePicker=null;this.render();this.focusTimeRow(row);this.requestSync();}
  async click(e){const btn=e.target.closest('button');if(!btn||btn.disabled)return;const a=btn.dataset.action,l=this.limits;
    if(a==='setup'){this.pendingSetup=true;this.render();return;}
    if(a==='cancel-setup'){this.pendingSetup=false;this.render();this.requestSync();return;}
    if(a==='confirm-setup'){this.pendingSetup=false;await this.setup();return;}
    if(a==='pick-time'){if(!this.canEdit)return;const i=Number(btn.dataset.index),r=this.rows[i];if(!r)return;const [hour,minute]=r.time.split(':').map(Number);this.timePicker={row:r,hour,minute};this.render();return;}
    if(a==='wheel-option'){const el=btn.closest('.wheel');if(el){el.scrollTop=Number(btn.dataset.value)*32;this.syncWheel(el);}return;}
    if(a==='cancel-time'){this.cancelTime();return;}
    if(a==='done-time'){if(!this.canEdit||!this.timePicker)return;const p=this.timePicker;const h=this.wheelIndex(this.shadowRoot.querySelector('[data-wheel=hour]')),m=this.wheelIndex(this.shadowRoot.querySelector('[data-wheel=minute]'));const time=[h,m].map(x=>String(x).padStart(2,'0')).join(':');if(p.row.enabled&&this.rows.some(r=>r!==p.row&&r.enabled&&r.time===time)){const err=this.shadowRoot.querySelector('.picker-error');err.textContent='This time is already active.';return;}this.timePicker=null;if(time===p.row.time){this.render();this.focusTimeRow(p.row);this.requestSync();return;}p.row.time=time;sortRows(this.rows);this.edited();this.focusTimeRow(p.row);return;}
    if(a==='reload'){if(this.dirty){this.pendingReload=true;this.render();}else await this.load();return;}
    if(a==='cancel-reload'){this.pendingReload=false;this.render();return;}
    if(a==='confirm-reload'){this.pendingReload=false;await this.load();return;}
    if(a==='cancel-feed'){this.pendingFeed=false;this.render();this.requestSync();return;}
    if(a==='retry'){await this.save();return;}
    if(a==='manual-minus'||a==='manual-plus'){if(!this.available||this.feeding)return;this.pendingFeed=false;this.manual=Math.min(l.max,Math.max(l.min,this.manual+(a.endsWith('plus')?1:-1)));this.render();return;}
    if(a==='feed'){if(!this.available||this.feeding)return;this.pendingFeed=true;this.render();return;}
    if(a==='confirm-feed'){if(!this.pendingFeed||!this.available||this.feeding)return;const n=this.manual;if(!Number.isInteger(n)||n<l.min||n>l.max)return;this.pendingFeed=false;this.feeding=true;this.feedError='';this.notice='';this.render();try{await this._hass.callService('number','set_value',{value:n},{entity_id:this.config.feeder});this.notice='Feeding command sent.';}catch(e){const detail=e.message||String(e);const rejected=['unauthorized','service_not_found','invalid_format'].includes(e?.code)||[400,401,403,404].includes(Number(e?.status??e?.status_code));this.feedError=rejected?'Feeding command rejected. '+detail:'Feeding outcome unknown. Check the feeder before trying again. '+detail;}finally{this.feeding=false;this.render();this.requestSync();}return;}
    if(!this.canEdit)return;this.timePicker=null;const idx=Number(btn.dataset.index),r=this.rows[idx];if(a==='add'){if(this.rows.length>=MAX_ROWS)return;if(this.rows.some(x=>x.enabled&&x.time==='00:00'))return;this.rows.push({time:'00:00',portions:l.min,enabled:true});sortRows(this.rows);}else if(a==='delete'){if(!r)return;this.rows.splice(idx,1);}else if(a==='minus'||a==='plus'){if(!r)return;r.portions=Math.min(l.max,Math.max(l.min,r.portions+(a==='plus'?1:-1)));}else return;this.edited();}
  updateStatus(){const el=this.shadowRoot.querySelector('.save-status');if(!el)return;el.innerHTML=this.error?`<span class="error" role="alert">${esc(this.error)}</span><div class="recovery">${this.dirty&&!this.conflict?'<button data-action="retry">Retry</button>':''}<button data-action="reload">Reload schedule</button></div>`:'';el.hidden=!el.innerHTML;}
  render(){if(!this.config)return;if(this.timePicker&&(!this.canEdit||!this.rows.includes(this.timePicker.row)))this.timePicker=null;const l=this.limits,ed=this.canEdit?'':'disabled',mDis=!this.available||this.feeding?'disabled':'';const manual=Math.min(l?.max??this.manual,Math.max(l?.min??1,this.manual));this.manual=manual;const rows=this.rows.map((r,i)=>`<div class="row"><button class="time-field" aria-label="Edit feeding time ${esc(r.time)}" data-action="pick-time" data-index="${i}" ${ed}>${esc(r.time)}</button><div class="stepper"><button class="circle" aria-label="Decrease portions" data-action="minus" data-index="${i}" ${ed} ${r.portions<=(l?.min??1)?'disabled':''}>−</button><span class="amount">${esc(r.portions)}</span><button class="circle" aria-label="Increase portions" data-action="plus" data-index="${i}" ${ed} ${r.portions>=(l?.max??0)?'disabled':''}>+</button></div><input type="checkbox" role="switch" aria-label="Active" data-field="enabled" data-index="${i}" ${r.enabled?'checked':''} ${ed}><button class="trash" aria-label="Delete feeding time" title="Delete feeding time" data-action="delete" data-index="${i}" ${ed}>${icon('trash')}</button></div>`).join('');
    this.shadowRoot.innerHTML=`<style>${CARD_STYLE}</style><ha-card><h2>${icon('cat')}${esc(this.config.title||'Cat feeder')}</h2><hr>${this.loaded?`<div class="row header"><span>Time</span><span>Portions</span><span>Active</span><span></span></div><div class="schedule-rows">${rows||'<p class="empty">No scheduled feedings</p>'}</div><button class="add" data-action="add" ${ed} ${this.rows.length>=MAX_ROWS?'disabled title="Maximum 18 feeding times."':this.rows.some(r=>r.enabled&&r.time==='00:00')?'disabled title="Change or disable the active 00:00 entry before adding another."':''}>＋ Add feeding time</button><p class="error automation-warning" ${this._hass?.states[this.automation]?.state!=='on'?'':'hidden'}>The scheduling automation is not active.</p>`:`<p class="muted">${this.loading?'Loading schedule…':!this.config.feeder?'Select your feeder in the card editor.':this.ambiguous?'Multiple managed entities found.':this.ready?'Schedule not loaded.':this._hass?.user?.is_admin?'Set up the native schedule helper and automation once.':'Ask an administrator to set up this card.'}</p>${!this.ready&&!this.ambiguous&&this.config.feeder&&this._hass?.user?.is_admin?`<button data-action="setup" ${this.setupBusy||!this.limits?'disabled':''}>${this.setupBusy?'Setting up…':'Set up'}</button>`:''}`}<div class="save-status" aria-live="polite" hidden></div>${this.rangeMismatch?'<p class="error" role="alert">Some scheduled portions are outside the feeder range. Correct them before relying on scheduled feeding.</p>':''}${this.pendingReload?`<div class="inline-confirm"><span>Discard unsaved changes?</span><button data-action="cancel-reload">Cancel</button><button data-action="confirm-reload">Reload</button></div>`:''}${this.ready&&!this.loaded&&!this.loading&&!this.error?'<button data-action="reload">Reload schedule</button>':''}<hr><div class="row manual-row"><span class="manual-label">Manual feeding</span><div class="stepper"><button class="circle" aria-label="Decrease manual portions" data-action="manual-minus" ${mDis} ${manual<=(l?.min??1)?'disabled':''}>−</button><span class="amount">${manual}</span><button class="circle" aria-label="Increase manual portions" data-action="manual-plus" ${mDis} ${manual>=(l?.max??0)?'disabled':''}>+</button></div><button class="feed" data-action="feed" ${mDis}>${icon('feed')}${this.feeding?'Sending…':'Feed now'}</button></div>${this.pendingSetup?`<dialog class="feed-dialog" aria-labelledby="setup-dialog-title"><h3 id="setup-dialog-title">Set up feeding schedule</h3><p>Disable any previous feeding automation for this feeder first to avoid duplicate meals. Setup creates a native helper and automation.</p><div class="dialog-actions"><button data-action="cancel-setup" autofocus>Cancel</button><button class="confirm" data-action="confirm-setup">Set up</button></div></dialog>`:''}${this.timePicker?`<dialog class="feed-dialog time-picker" aria-labelledby="time-dialog-title"><h3 id="time-dialog-title">Select feeding time</h3><div class="wheel-labels"><span>Hour</span><span>Minute</span></div><div class="wheels">${this.wheel('hour',24)}<span class="colon">:</span>${this.wheel('minute',60)}</div><div class="picker-error error" role="alert"></div><div class="picker-actions dialog-actions"><button data-action="cancel-time" autofocus>Cancel</button><button class="picker-done confirm" data-action="done-time" ${ed}>Done</button></div></dialog>`:''}${this.pendingFeed?`<dialog class="feed-dialog" aria-labelledby="feed-dialog-title"><h3 id="feed-dialog-title">Confirm manual feeding</h3><p>Dispense ${manual} portion${manual===1?'':'s'}?</p><div class="dialog-actions"><button data-action="cancel-feed" autofocus>Cancel</button><button class="confirm" data-action="confirm-feed" ${mDis}>Confirm</button></div></dialog>`:''}${!this.available?'<p class="muted">Feeder unavailable or portion limits unsupported.</p>':''}${this.feedError?`<p class="error" role="alert">${esc(this.feedError)}</p>`:''}${this.notice?`<p class="notice" role="status">${esc(this.notice)}</p>`:''}</ha-card>`;this.updateStatus();const dialog=this.shadowRoot.querySelector('dialog');if(dialog){dialog.addEventListener('cancel',e=>{e.preventDefault();if(this.timePicker)this.cancelTime();else{this.pendingFeed=false;this.pendingSetup=false;this.render();this.requestSync();}});dialog.showModal();this.bindWheels();}}
}
if(!customElements.get('feeder-schedule-card'))customElements.define('feeder-schedule-card',FeederScheduleCard);


class FeederScheduleCardEditor extends HTMLElement {
  constructor(){super();this.attachShadow({mode:'open'});this.shadowRoot.addEventListener('change',e=>{
    if(!e.target.name)return;
    const next={...this.config,[e.target.name]:e.target.value};
    this.config=next;this.dispatchEvent(new CustomEvent('config-changed',{detail:{config:next},bubbles:true,composed:true}));
  });}
  setConfig(config){this.config={...config};this.render();}
  set hass(hass){this._hass=hass;const key=Object.keys(hass.states).filter(k=>k.startsWith('number.')).join('|');if(key!==this.key){this.key=key;this.render();}}
  render(){
    if(!this.config)return;
    const entities=Object.values(this._hass?.states??{}).filter(s=>s.entity_id.startsWith('number.')).sort((a,b)=>(a.attributes.friendly_name||a.entity_id).localeCompare(b.attributes.friendly_name||b.entity_id));
    this.shadowRoot.innerHTML='<style>:host{display:block;color:var(--primary-text-color);font:inherit}label{display:block;margin:12px 0 6px}input,select{width:100%;box-sizing:border-box;font:inherit;color:inherit;background:var(--card-background-color,#fff);border:1px solid var(--divider-color,#888);border-radius:8px;padding:12px}p{color:var(--secondary-text-color);font-size:13px}</style><label for="title">Title</label><input id="title" name="title" value="'+esc(this.config.title||'Cat feeder')+'"><label for="feeder">Feeder number entity</label><select id="feeder" name="feeder"><option value="">Select a feeder</option>'+entities.map(s=>'<option value="'+esc(s.entity_id)+'" '+(s.entity_id===this.config.feeder?'selected':'')+'>'+esc(s.attributes.friendly_name||s.entity_id)+' ('+esc(s.entity_id)+')</option>').join('')+'</select><p>Save the dashboard, then select Set up on the card as an administrator. Choose only a number entity that dispenses food when set.</p><p>Changing the feeder creates a separate schedule; the old schedule remains active until you disable it in Automations.</p>';
  }
}
if(!customElements.get('feeder-schedule-card-editor'))customElements.define('feeder-schedule-card-editor',FeederScheduleCardEditor);
window.customCards=window.customCards||[];
if(!window.customCards.some(c=>c.type==='feeder-schedule-card'))window.customCards.push({type:'feeder-schedule-card',name:'Feeder Schedule Card',description:'Schedule and manually dispense pet food.'});
