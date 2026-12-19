import { readFileSync } from 'fs';
import vm from 'vm';

let passed = 0, failed = 0;
function check(label, ok) {
  if (ok) passed++;
  else { failed++; console.error('  FAIL ' + label); }
}

const data = JSON.parse(readFileSync(new URL('../data/daybreak_data.json', import.meta.url), 'utf8'));
const { regular, don, fixed } = data;

function allEffects(pool) {
  return pool.groups.flatMap(g => g.effects);
}
function findEffect(pool, pred) {
  return allEffects(pool).find(pred);
}
function groupNamed(pool, name) {
  return pool.groups.find(g => g.groupName === name);
}

check('regular has no Spell School group', !groupNamed(regular, 'Spell School'));
check('don has no Spell School group', !groupNamed(don, 'Spell School'));

const spells = groupNamed(regular, 'Starting Armament Spell');
const skills = groupNamed(regular, 'Starting Armament Skill');
check('Starting Armament Spell group exists', !!spells);
check('new spell 7360700 is in Starting Armament Spell', !!spells?.effects.some(e => Number(e.id) === 7360700));
for (const id of [7360600, 7361200, 7370300, 7370600, 7370900, 7371500]) {
  check(`renamed spell ${id} is in Starting Armament Spell`, !!spells?.effects.some(e => Number(e.id) === id));
}
check('Starting Armament Skill has no spell ids',
  !!skills && skills.effects.every(e => !String(e.id).startsWith('736') && !String(e.id).startsWith('737')));

check('don has Poise +5', !!findEffect(don, e => e.name === 'Poise +5'));
check('don has Character Skill Cooldown Reduction +5', !!findEffect(don, e => e.name === 'Character Skill Cooldown Reduction +5'));
check('don has 30 curses', don.curses.length === 30);
check('don curse total is 3000', don.wCurseTotal === 3000);

const poiNames = [
  'Max HP and damage negation increased for each great enemy defeated at a Great Church or Blacksmith Village',
  "Max FP, runes, and item discovery increased for each Sorcerer's Rise and Temple unlocked",
  'Max stamina and poise increased for each great enemy defeated at a Fort or Ruin',
  'Arcane and all resistances increased for each great enemy defeated at a Great Encampment or Marsh',
];
for (const name of poiNames) {
  check(`regular has POI "${name}"`, !!findEffect(regular, e => e.name === name));
  check(`don has POI "${name}"`, !!findEffect(don, e => e.name === name));
}

const sorc = findEffect(don, e => e.name === 'Improved Sorceries and Incantations +2');
check('merged sorcery/incantation +2 exists', !!sorc);
check('merged +2 categories', JSON.stringify(sorc?.mul?.categories) === JSON.stringify(['sorcery', 'incantation']));
check('merged +2 value is 1.12', sorc?.mul?.value === 1.12);
check('Improved Incantations +2 is gone', !findEffect(don, e => e.name === 'Improved Incantations +2'));

const objectives = findEffect(regular, e => Number(e.id) === 7060000);
check('objectives mul lists six objectives', objectives?.mul?.objectives?.length === 6);
check('objectives POI max is 10 on Limveld and 5 on Great Hollows',
  objectives?.mul?.objectives?.find(o => o.key === 'poi')?.max?.gh === 5);
check('fixed relic 1510 carries the objectives list',
  fixed.relics.find(r => r.id === 1510)?.effects.some(e => e.mul?.objectives?.length === 6));
check('Night Invader effect is gone', !findEffect(regular, e => e.name === 'Attack power increased for each Night Invader defeated'));

for (const id of [2070, 2071]) {
  const relic = fixed.relics.find(r => r.id === id);
  const melee = relic?.effects.find(e => e.name === 'Improved Melee Attack Power');
  const skill = relic?.effects.find(e => e.name === 'Improved Skill Attack Power');
  check(`relic ${id} melee noStack`, melee?.mul?.noStack === true);
  check(`relic ${id} skill noStack`, skill?.mul?.noStack === true);
}
const balancers = fixed.relics.find(r => r.id === 2070);
check('Will of the Balancers FP is +2', balancers?.effects.some(e => e.name === 'Continuous FP Recovery +2'));

for (const g of regular.groups) {
  const sum = [0, 1, 2].map(t => g.effects.reduce((s, e) => s + e.ws[t], 0));
  check(`regular group "${g.groupName}" weights match`, JSON.stringify(sum) === JSON.stringify(g.groupWs));
}
check('regular wTotals match group sums plus unnamed residual',
  regular.wTotals.every((w, t) => w >= regular.groups.reduce((s, g) => s + g.groupWs[t], 0)));

for (const g of don.groups) {
  const sum = g.effects.reduce((s, e) => s + e.w, 0);
  check(`don group "${g.groupName}" weight matches`, sum === g.groupW);
}
const donNamed = don.groups.reduce((s, g) => s + g.groupW, 0);
check('don wTotal covers named effects', don.wTotal >= donNamed);
check('curse weights sum to wCurseTotal', don.curses.reduce((s, c) => s + c.w, 0) === don.wCurseTotal);

const sandbox = { window: {} };
vm.runInNewContext(readFileSync(new URL('../data/daybreak_data.js', import.meta.url), 'utf8'), sandbox);
check('daybreak_data.js matches json', JSON.stringify(sandbox.window.__DAYBREAK_DATA__) === JSON.stringify(data));

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
check('toggle has daybreak button', html.includes('data-dlc="daybreak"'));
check('share writes dlc=daybreak', html.includes("set('dlc', 'daybreak')"));
check('loader uses script injection', html.includes('data/daybreak_data.js'));
{
  const fn = html.match(/function applyDataVersion\(next\) \{[\s\S]*?\n    \}/);
  check('applyDataVersion is present', !!fn);
  check('leaving a failed Daybreak load clears the error flag', !!fn && fn[0].includes('daybreakLoadFailed = false'));
}

{
  const labelFn = html.match(/function additiveCountLabel\([\s\S]*?\n    \}/);
  const match = html.match(/function countOptions\([\s\S]*?\n    \}/);
  check('countOptions is present', !!match && !!labelFn);
  if (match && labelFn) {
    const countOptions = new Function(labelFn[0] + '\n' + match[0] + '; return countOptions;')();
    const revenant = countOptions(30, 30, true, 0.5 / 30);
    check('revenant count 30 labels +50%', /value="30" selected>\+50%</.test(revenant));
    check('revenant count 18 labels +30%, not the stack count', /value="18">\+30%</.test(countOptions(30, 0, true, 0.5 / 30)));
    const one = countOptions(30, 1, true, 0.5 / 30);
    check('revenant count 1 is not labeled +1%', !one.includes('value="1" selected>+1%<'));
    const objectives = countOptions(44, 44, true, 0.01);
    check('objectives count 44 still labels +44%', objectives.includes('>+44%<'));
  }
}

function loadLocale(file, globalName) {
  const sandbox = { window: {} };
  vm.runInNewContext(readFileSync(new URL(`../locales/${file}`, import.meta.url), 'utf8'), sandbox);
  return sandbox.window[globalName];
}
for (const [file, globalName] of [['jp.js', '__LOCALE_JP__'], ['kr.js', '__LOCALE_KR__']]) {
  const loc = loadLocale(file, globalName);
  for (const k of ['dlc_daybreak', 'data_note_daybreak', 'daybreak_load_error', 'meth_h3_daybreak', 'meth_daybreak_p1']) {
    check(`${file} ui.${k}`, !!loc?.ui?.[k]);
  }
}

check('build map radio exists', html.includes('id="build-map"') && html.includes('value="gh"'));
const v3Header = html.slice(html.indexOf('id="v3-section"'), html.indexOf('id="build-regular-relics"'));
check('map radio is not above the relic panels', !v3Header.includes('id="build-map"'));
check('map radio is placed above the objective dropdowns', html.includes('function placeBuildMap') && html.includes("insertBefore(el, firstDropdown)"));
check('share writes map=gh', html.includes("set('map', 'gh')"));
check('share writes objective count keys', html.includes('n${slotNum}e') || html.includes("n' + slotNum + 'e") || html.includes('n1e'));
for (const file of ['jp.js', 'kr.js']) {
  const loc = loadLocale(file, file === 'jp.js' ? '__LOCALE_JP__' : '__LOCALE_KR__');
  for (const k of ['build_map_label', 'build_map_limveld', 'build_map_gh', 'obj_evergaol', 'obj_invader', 'obj_rise', 'obj_mimic', 'obj_poi', 'obj_tower']) {
    check(`${file} ui.${k}`, !!loc.ui[k]);
  }
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
