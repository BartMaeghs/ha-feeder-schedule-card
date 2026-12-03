import {esc} from './utils.mjs';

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
