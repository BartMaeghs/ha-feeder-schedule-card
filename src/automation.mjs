import {MAX_ROWS, MAX_PORTIONS} from './constants.mjs';
import {checkEntity, setupRE} from './identity.mjs';

export function buildAutomation({title,feeder,helper,setup_id}) {
  checkEntity(feeder,'number'); checkEntity(helper,'input_text');
  if(!setupRE.test(setup_id)) throw Error('Invalid setup ID.');
  // Snapshot once. Reject the entire schedule if malformed, duplicated or out of range.
  const template = [
    "{% set rows = states('"+helper+"') | from_json(default=none) %}",
    "{% set ns = namespace(ok=true, seen=[], amount=0) %}",
    "{% set lo = state_attr('"+feeder+"','min') | float(default=99) %}",
    "{% set hi = state_attr('"+feeder+"','max') | float(default=0) %}",
    "{% set step = state_attr('"+feeder+"','step') | float(default=0) %}",
    "{% if rows is not sequence or rows is string or rows is mapping or rows | count > "+MAX_ROWS+" or step != 1 or lo % 1 != 0 or not has_value('"+feeder+"') %}",
    "  {% set ns.ok = false %}",
    "{% else %}",
    "  {% for r in rows %}",
    "    {% if r is not sequence or r is string or r is mapping or r | count != 3 %}",
    "      {% set ns.ok = false %}",
    "    {% elif r[0] is not string or not r[0] | regex_match('^(?:[01][0-9]|2[0-3]):[0-5][0-9]$') or r[1] is not integer or not (1 <= r[1] <= "+MAX_PORTIONS+" and lo <= r[1] <= hi) or r[2] is not integer or r[2] not in [0,1] %}",
    "      {% set ns.ok = false %}",
    "    {% elif r[2] == 1 %}",
    "      {% if r[0] in ns.seen %}{% set ns.ok = false %}{% endif %}",
    "      {% set ns.seen = ns.seen + [r[0]] %}",
    "      {% if r[0] == trigger.now.strftime('%H:%M') %}{% set ns.amount = r[1] %}{% endif %}",
    "    {% endif %}",
    "  {% endfor %}",
    "{% endif %}",
    "{{ ns.amount if ns.ok else 0 }}"
  ].join('\n');
  return {
    alias: (title||'Cat feeder')+' - Feeding Schedule',
    description:'Managed by Feeder Schedule Card ('+setup_id+'). Do not edit manually.',
    triggers:[{trigger:'time_pattern',minutes:'/1',seconds:0,id:'feeder_tick'}],
    conditions:[],
    actions:[
      {condition:'template',value_template:"{{ trigger is defined and trigger.platform | default('') == 'time_pattern' and trigger.id | default('') == 'feeder_tick' and trigger.now is defined and trigger.now.fold == 0 }}"},
      {variables:{portions:template}},
      {condition:'template',value_template:`{{ portions | int(default=0) > 0 and portions | int(default=0) <= ${MAX_PORTIONS} }}`},
      {action:'number.set_value',target:{entity_id:feeder},data:{value:'{{ portions | int }}'}}
    ],
    mode:'single'
  };
}
