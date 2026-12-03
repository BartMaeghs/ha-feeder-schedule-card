import {WHEEL_ITEM_HEIGHT} from './constants.mjs';

function wheel(kind,count){return `<div class="wheel" data-wheel="${kind}" tabindex="0" role="listbox" aria-label="${kind}">${Array.from({length:count},(_,i)=>`<button role="option" aria-selected="false" data-action="wheel-option" data-value="${i}" tabindex="-1">${String(i).padStart(2,'0')}</button>`).join('')}</div>`;}
export function wheelIndex(el){return Math.max(0,Math.min(el.children.length-1,Math.round(el.scrollTop/WHEEL_ITEM_HEIGHT)));}
export function syncWheel(el){const v=wheelIndex(el);Array.from(el.children).forEach((b,i)=>b.setAttribute('aria-selected',String(i===v)));}
export function bindWheels(card){if(!card.timePicker)return;for(const el of card.shadowRoot.querySelectorAll('.wheel')){const v=card.timePicker[el.dataset.wheel];el.scrollTop=v*WHEEL_ITEM_HEIGHT;syncWheel(el);el.addEventListener('scroll',()=>{if(!card.timePicker||!el.isConnected)return;card.timePicker[el.dataset.wheel]=wheelIndex(el);syncWheel(el);},{passive:true});el.addEventListener('keydown',e=>{if(!['ArrowUp','ArrowDown','Home','End'].includes(e.key))return;e.preventDefault();const n=wheelIndex(el),last=el.children.length-1;el.scrollTop=WHEEL_ITEM_HEIGHT*(e.key==='Home'?0:e.key==='End'?last:Math.max(0,Math.min(last,n+(e.key==='ArrowDown'?1:-1))));syncWheel(el);});}}

function confirmationDialog(id,title,message,cancel,confirm,buttonText,disabled){
  return `<dialog class="feed-dialog" aria-labelledby="${id}-dialog-title"><h3 id="${id}-dialog-title">${title}</h3><p>${message}</p><div class="dialog-actions"><button data-action="${cancel}" autofocus>Cancel</button><button class="confirm" data-action="${confirm}"${disabled===undefined?'':' '+disabled}>${buttonText}</button></div></dialog>`;
}

export function renderDialogs(card,manual,ed,mDis){
  return `${card.pendingSetup?confirmationDialog('setup','Set up feeding schedule','Disable any previous feeding automation for this feeder first to avoid duplicate meals. Setup creates a native helper and automation.','cancel-setup','confirm-setup','Set up'):''}${card.timePicker?`<dialog class="feed-dialog time-picker" aria-labelledby="time-dialog-title"><h3 id="time-dialog-title">Select feeding time</h3><div class="wheel-labels"><span>Hour</span><span>Minute</span></div><div class="wheels">${wheel('hour',24)}<span class="colon">:</span>${wheel('minute',60)}</div><div class="picker-error error" role="alert"></div><div class="picker-actions dialog-actions"><button data-action="cancel-time" autofocus>Cancel</button><button class="picker-done confirm" data-action="done-time" ${ed}>Done</button></div></dialog>`:''}${card.pendingFeed?confirmationDialog('feed','Confirm manual feeding',`Dispense ${manual} portion${manual===1?'':'s'}?`,'cancel-feed','confirm-feed','Confirm',mDis):''}`;
}
