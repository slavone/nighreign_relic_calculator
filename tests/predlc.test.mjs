// Pre-DLC pool tagging. Dormant Power Helps Discover was Deep of Night
// exclusive before the DLC; the DLC added it to regular relics. Pre-DLC
// mode must keep the effect on Deep of Night relics and drop it from
// regular relics.
import { readFileSync } from 'fs';

let passed = 0, failed = 0;
function check(label, ok) {
  if (ok) { passed++; }
  else { failed++; console.error('  FAIL ' + label); }
}

const regular = JSON.parse(readFileSync(new URL('../data/relic_data.json', import.meta.url), 'utf8'));
const don = JSON.parse(readFileSync(new URL('../data/don_relic_data.json', import.meta.url), 'utf8'));
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

function groupNamed(data, name) {
  return data.groups.find(g => g.groupName === name);
}

function preDlcGroups(data) {
  return data.groups
    .map(g => ({ ...g, effects: g.effects.filter(e => !e.dlc) }))
    .filter(g => g.effects.length > 0);
}

const GROUP = 'Dormant Power - Weapon Discovery';
const regularDormant = groupNamed(regular, GROUP);
const donDormant = groupNamed(don, GROUP);

check('regular pool lists Dormant Power', !!regularDormant && regularDormant.effects.length === 32);
check('regular Dormant Power effects are DLC-only',
  !!regularDormant && regularDormant.effects.every(e => e.dlc === true));
check('pre-DLC regular pool drops the Dormant Power group',
  !groupNamed({ groups: preDlcGroups(regular) }, GROUP));

check('DON pool lists Dormant Power', !!donDormant && donDormant.effects.length === 32);
check('DON Dormant Power effects are not DLC-only',
  !!donDormant && donDormant.effects.every(e => e.dlc !== true));
check('pre-DLC DON pool keeps all 32 Dormant Power effects',
  groupNamed({ groups: preDlcGroups(don) }, GROUP)?.effects.length === 32);

const greenspill = don.groups.flatMap(g => g.effects).find(e => e.id === '6623200');
check('Greenspill Crystal Tear stays in the pre-DLC DON pool',
  !!greenspill && greenspill.dlc !== true && greenspill.w === 28);
check('pre-DLC DON pool keeps Greenspill',
  preDlcGroups(don).flatMap(g => g.effects).some(e => e.id === '6623200'));
// Character-ability weights already match the pre-DLC total, so with no
// remaining DLC-only DON effects the pre-DLC pool total equals the full total.
check('pre-DLC DON total matches the full DON total',
  don.wTotalPreDLC === don.wTotal);

const scholar = don.groups.flatMap(g => g.effects).find(e => e.name.startsWith('[Scholar]'));
check('Scholar Deep abilities stay DLC-only', scholar?.dlc === true);

const embedded = html.match(/const DON_DATA = (\{.*?\});/);
const embeddedDon = embedded ? JSON.parse(embedded[1]) : null;
const embeddedDormant = embeddedDon && groupNamed(embeddedDon, GROUP);
const embeddedGreenspill = embeddedDon?.groups.flatMap(g => g.effects).find(e => e.id === '6623200');
check('embedded DON_DATA keeps Dormant Power and Greenspill in the pre-DLC pool',
  !!embeddedDormant && embeddedDormant.effects.every(e => e.dlc !== true)
  && embeddedGreenspill?.dlc !== true
  && embeddedDon.wTotalPreDLC === embeddedDon.wTotal);

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
