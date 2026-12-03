// Approved styles, extracted without visual changes.
export const CARD_STYLE=`
    :host{display:block;container-type:inline-size;color:var(--primary-text-color,#202020);font-family:inherit;--line:var(--divider-color,#444);--muted:var(--secondary-text-color,#aaa);--accent:var(--feeder-active-color,#469b7b)}
    *{box-sizing:border-box}
    ha-card{display:block;padding:18px 16px;font-size:14px}
    h2{display:flex;align-items:center;gap:8px;font-size:18px;font-weight:650;margin:0}
    h3{font-size:15px;font-weight:650;margin:0 0 15px}
    svg{width:20px;height:20px;vertical-align:middle;flex-shrink:0}
    hr{border:0;border-top:1px solid var(--line);margin:18px 0}
    .row{display:grid;align-items:center;margin:9px 0}
    .header{color:var(--muted);font-size:13px;margin:0 0 10px;text-align:center}
    .header span:first-child{text-align:left}
    input,button{font:inherit;color:inherit}
    button{border:1px solid var(--line);border-radius:999px;background:transparent;cursor:pointer;min-height:32px;padding:5px 12px}
    button:hover:not(:disabled){background:var(--secondary-background-color,#eee)}
    button:disabled,input:disabled{opacity:.36;cursor:default}
    .stepper{display:flex;align-items:center;justify-content:space-between;gap:4px}
    .amount{font-weight:650;font-variant-numeric:tabular-nums;min-width:18px;text-align:center;font-size:16px}
    .circle{width:29px;height:29px;min-height:29px;padding:0;display:grid;place-items:center;font-size:20px;line-height:1;font-weight:400}
    .trash{border:0;padding:0;display:grid;place-items:center;width:24px;color:var(--muted)}
    .trash svg{width:16px;height:16px}
    input[type=checkbox]{appearance:none;width:36px;height:21px;border-radius:999px;background:var(--disabled-text-color,#888);position:relative;cursor:pointer;margin:auto;transition:background .12s}
    input[type=checkbox]:checked{background:var(--accent)}
    input[type=checkbox]:before{content:'';position:absolute;top:3px;left:3px;width:15px;height:15px;background:#fff;border-radius:50%;transition:transform .12s}
    input[type=checkbox]:checked:before{transform:translateX(15px)}
    .add,.feed{width:100%;min-height:36px;font-weight:650}
    .add{margin:4px 0 0;color:var(--muted)}
    .feed{background:var(--primary-text-color,#eee);color:var(--card-background-color,#fff);border:0;display:flex;align-items:center;justify-content:center;gap:5px}
    .feed:hover:not(:disabled){background:var(--primary-text-color);opacity:.88}
    .save-status,.muted,.notice,.error{font-size:12px;color:var(--muted);overflow-wrap:anywhere;margin:9px 0 0}
    .error{color:var(--error-color,#d9534f)}
    .recovery{display:flex;gap:6px;margin-top:8px}
    .recovery button{font-size:12px}
    button:focus-visible,input:focus-visible{outline:2px solid var(--primary-color,#03a9f4);outline-offset:2px}
    .manual-row{margin:0}
    .manual-label{font-weight:650;font-size:14px}
    .inline-confirm{display:flex;align-items:center;gap:7px;flex-wrap:wrap;font-size:13px;margin:6px 0 10px;color:var(--muted)}
    .inline-confirm span{flex:1;min-width:80px}
    .inline-confirm button{min-height:30px;font-size:12px;padding:4px 10px}

    .row,.manual-row{grid-template-columns:minmax(68px,1fr) 100px 48px 32px;gap:8px}
    .manual-row .feed{grid-column:3/5;min-width:0;width:100%;padding:5px 4px;font-size:12px;gap:0;white-space:nowrap}
    .manual-row .feed svg{display:none}
    .time-field{width:100%;height:39px;min-width:0;display:flex;align-items:center;justify-content:space-between;padding:0 12px;font-variant-numeric:tabular-nums;text-align:left}
    .time-picker{max-height:calc(100dvh - 32px);overflow-y:auto}
    .wheel-labels{display:grid;grid-template-columns:1fr 1fr;max-width:184px;margin:auto;text-align:center;color:var(--muted);font-size:12px}
    .wheels{display:flex;align-items:center;justify-content:center;gap:8px;position:relative;margin:6px auto;max-width:184px}
    .wheel{height:160px;width:72px;overflow-y:auto;scroll-snap-type:y mandatory;scrollbar-width:none;padding:64px 0;overscroll-behavior:contain;touch-action:pan-y;position:relative}
    .wheel::-webkit-scrollbar{display:none}
    .wheel button{width:100%;height:32px;min-height:32px;display:block;scroll-snap-align:center;border:0;border-radius:8px;padding:0;font-size:18px;font-variant-numeric:tabular-nums;color:var(--muted);opacity:.65}
    .wheel button[aria-selected=true]{font-weight:650;color:var(--primary-text-color);background:var(--secondary-background-color);opacity:1}
    .colon{font-weight:650;font-size:20px}
    .picker-error:empty{display:none}
    .empty{color:var(--muted);text-align:center;padding:8px 0;margin:0;font-size:13px}
    @container(max-width:350px){
      ha-card{padding:14px 10px}
      .circle{width:26px;height:26px;min-height:26px}
      .row,.manual-row{grid-template-columns:minmax(65px,1fr) 90px 42px 28px;gap:5px}
      .manual-label{font-size:12px}
      .manual-row .feed{font-size:11px}
      .time-field{padding:0 8px}
    }
    .feed-dialog{border:1px solid var(--line);border-radius:18px;padding:22px;width:min(340px,calc(100vw - 32px));background:var(--card-background-color,#fff);color:var(--primary-text-color,#202020);box-shadow:0 12px 42px #0005;font:inherit}
    .feed-dialog::backdrop{background:rgba(0,0,0,.5)}
    .feed-dialog h3{margin:0 0 12px;font-size:17px}
    .feed-dialog p{margin:0 0 22px;color:var(--muted);font-size:14px}
    .dialog-actions{display:flex;justify-content:flex-end;gap:8px}
    .dialog-actions button{min-width:80px;min-height:36px;font-weight:600}
    .dialog-actions .confirm{background:var(--primary-text-color);color:var(--card-background-color)}
    .dialog-actions .confirm:hover:not(:disabled){background:var(--primary-text-color);opacity:.85}
    .save-status[hidden],.automation-warning[hidden]{display:none}
    .circle,.trash{position:relative}
    .circle::after,.trash::after{content:'';position:absolute;inset:-5px -5px;border-radius:inherit}
    .trash::after{inset:-4px -3px}
    .row input[type=checkbox]::after{content:'';position:absolute;inset:-7px -4px;border-radius:inherit}
    `;
