import {CARD_STYLE} from './card-style.mjs';
import {MAX_ROWS} from './constants.mjs';
import {esc} from './utils.mjs';
import {icon} from './icons.mjs';
import {renderDialogs} from './dialogs.mjs';

function renderStepper(value,limits,disabled,index){
  const manual=index===undefined;
  const label=manual?'manual portions':'portions';
  const prefix=manual?'manual-':'';
  const row=manual?'':' data-index="'+index+'"';
  const min=limits?.min??1,max=limits?.max??0;
  return `<div class="stepper"><button class="circle" aria-label="Decrease ${label}" data-action="${prefix}minus"${row} ${disabled} ${value<=min?'disabled':''}>−</button><span class="amount">${manual?value:esc(value)}</span><button class="circle" aria-label="Increase ${label}" data-action="${prefix}plus"${row} ${disabled} ${value>=max?'disabled':''}>+</button></div>`;
}

function renderSchedule(card,rows,ed){
  return card.loaded?`<div class="row header"><span>Time</span><span>Portions</span><span>Active</span><span></span></div><div class="schedule-rows">${rows||'<p class="empty">No scheduled feedings</p>'}</div><button class="add" data-action="add" ${ed} ${card.rows.length>=MAX_ROWS?'disabled title="Maximum '+MAX_ROWS+' feeding times."':card.rows.some(r=>r.enabled&&r.time==='00:00')?'disabled title="Change or disable the active 00:00 entry before adding another."':''}>＋ Add feeding time</button><p class="error automation-warning" ${card._hass?.states[card.automation]?.state!=='on'?'':'hidden'}>The scheduling automation is not active.</p>`:`<p class="muted">${card.loading?'Loading schedule…':!card.config.feeder?'Select your feeder in the card editor.':card.ambiguous?'Multiple managed entities found.':card.ready?'Schedule not loaded.':card._hass?.user?.is_admin?'Set up the native schedule helper and automation once.':'Ask an administrator to set up this card.'}</p>${!card.ready&&!card.ambiguous&&card.config.feeder&&card._hass?.user?.is_admin?`<button data-action="setup" ${card.setupBusy||!card.limits?'disabled':''}>${card.setupBusy?'Setting up…':'Set up'}</button>`:''}`;
}

export function renderCard(card, l, ed, mDis, manual){
  const rows=card.rows.map((r,i)=>`<div class="row"><button class="time-field" aria-label="Edit feeding time ${esc(r.time)}" data-action="pick-time" data-index="${i}" ${ed}>${esc(r.time)}</button>${renderStepper(r.portions,l,ed,i)}<input type="checkbox" role="switch" aria-label="Active" data-field="enabled" data-index="${i}" ${r.enabled?'checked':''} ${ed}><button class="trash" aria-label="Delete feeding time" title="Delete feeding time" data-action="delete" data-index="${i}" ${ed}>${icon('trash')}</button></div>`).join('');
    return `<style>${CARD_STYLE}</style><ha-card><h2>${icon('cat')}${esc(card.config.title||'Cat feeder')}</h2><hr>${renderSchedule(card,rows,ed)}<div class="save-status" aria-live="polite" hidden></div>${card.rangeMismatch?'<p class="error" role="alert">Some scheduled portions are outside the feeder range. Correct them before relying on scheduled feeding.</p>':''}${card.pendingReload?`<div class="inline-confirm"><span>Discard unsaved changes?</span><button data-action="cancel-reload">Cancel</button><button data-action="confirm-reload">Reload</button></div>`:''}${card.ready&&!card.loaded&&!card.loading&&!card.error?'<button data-action="reload">Reload schedule</button>':''}<hr><div class="row manual-row"><span class="manual-label">Manual feeding</span>${renderStepper(manual,l,mDis)}<button class="feed" data-action="feed" ${mDis}>${icon('feed')}${card.feeding?'Sending…':'Feed now'}</button></div>${renderDialogs(card,manual,ed,mDis)}${!card.available?'<p class="muted">Feeder unavailable or portion limits unsupported.</p>':''}${card.feedError?`<p class="error" role="alert">${esc(card.feedError)}</p>`:''}${card.notice?`<p class="notice" role="status">${esc(card.notice)}</p>`:''}</ha-card>`;
}
