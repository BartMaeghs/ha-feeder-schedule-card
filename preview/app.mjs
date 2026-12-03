import {createSimulator} from './simulator.mjs';

// Minimal HA card shell; the feeder card itself is always the production bundle.
if(!customElements.get('ha-card'))customElements.define('ha-card',class extends HTMLElement{
  constructor(){super();this.attachShadow({mode:'open'}).innerHTML='<style>:host{box-sizing:border-box;display:block;background:var(--card-background-color);border:1px solid var(--divider-color);border-radius:12px}</style><slot></slot>';}
});
const params=new URLSearchParams(location.search);
const cards=document.querySelector('#cards'),theme=document.querySelector('#theme'),role=document.querySelector('#role');
theme.value=params.get('theme')==='dark'?'dark':'light';
role.value=params.get('role')==='user'?'user':'admin';
let sim,subscriptions=[],showSecond=params.get('second')==='1';
function updateTheme(){document.documentElement.classList.toggle('dark',theme.value==='dark');}
function inspect(){document.querySelector('#state').textContent=JSON.stringify({states:sim.snapshot(),feedCommands:sim.feedCommands},null,2);}
function mount(){
  for(const unsubscribe of subscriptions)unsubscribe();
  subscriptions=[];cards.replaceChildren();
  const add=admin=>{
    const card=document.createElement('feeder-schedule-card');
    card.setConfig({title:'Cat feeder',feeder:sim.feeder});cards.append(card);
    subscriptions.push(sim.client({admin}).subscribe(hass=>{card.hass=hass;inspect();}));
    return card;
  };
  add(role.value==='admin');if(showSecond)add(false);
}
function reset(provisioned=true){sim=createSimulator({provisioned});mount();}
theme.addEventListener('change',updateTheme);role.addEventListener('change',mount);
document.querySelector('#reset').addEventListener('click',()=>reset());
document.querySelector('#empty').addEventListener('click',()=>reset(false));
document.querySelector('#second').addEventListener('click',()=>{showSecond=!showSecond;mount();});
updateTheme();reset(params.get('setup')!=='empty');
// Explicit test seam, available only on the local preview page.
window.preview={get simulator(){return sim;},reset,mount};
