const entityRE = /^[a-z_]+\.[a-z0-9_]+$/;
export const setupRE = /^[a-z0-9]{16,40}$/;
export const checkEntity = (entity, domain) => {
  if (typeof entity !== 'string' || !entityRE.test(entity) || !entity.startsWith(domain+'.')) throw Error('Invalid '+domain+' entity.');
  return entity;
};
// Stable per-feeder identity: duplicate cards share the same managed schedule.
// FNV-1a 64-bit hash of the entity ID; no random ID or secure-context requirement.
export function setupId(feeder) {
  checkEntity(feeder,'number');
  let hash=0xcbf29ce484222325n;
  for(const c of feeder) hash=BigInt.asUintN(64,(hash^BigInt(c.charCodeAt(0)))*0x100000001b3n);
  return hash.toString(16).padStart(16,'0');
}

export const helperName = id => 'Feeder Schedule '+id;
export const managedAutomationId = id => 'feeder_schedule_'+id;
export const automationConfigPath = id => 'config/automation/config/'+managedAutomationId(id);
