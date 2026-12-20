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
  for (const k of ['dlc_daybreak', 'data_note_daybreak', 'daybreak_load_error', 'meth_h3_daybreak', 'meth_daybreak_p1', 'meth_src_daybreak', 'meth_src_daybreak_sheet', 'meth_translation_daybreak']) {
    check(`${file} ui.${k}`, !!loc?.ui?.[k]);
  }
}

check('Daybreak fixed relics include the 30 new named premades', fixed.relics.length === 114);
check('vanilla guaranteed relic count stays 84', fixed.relics.filter(r => ![136, 10003, 10004, 10006, 10007, 10008, 10009, 10010,
  11015, 11016, 12018, 12019, 13010, 13013, 14013, 14014, 15011, 15013, 16010, 16013, 16014,
  17010, 17013, 18011, 18013, 19012, 19013, 19014, 19062, 19063].includes(r.id)).length === 84);

const NEW_IDS = [136, 10003, 10004, 10006, 10007, 10008, 10009, 10010,
  11015, 11016, 12018, 12019, 13010, 13013, 14013, 14014, 15011, 15013, 16010, 16013, 16014,
  17010, 17013, 18011, 18013, 19012, 19013, 19014, 19062, 19063];
const byFixedId = new Map(fixed.relics.map(r => [r.id, r]));
for (const id of NEW_IDS) check(`Daybreak premade ${id} is present`, byFixedId.has(id));
check('unnamed test relics are absent', ![...byFixedId.keys()].some(id => id >= 7900000 && id <= 7900015));
check('random Deep Grand Scene relics are absent', !fixed.relics.some(r => /Deep Grand/.test(r.name)));

const luminous = byFixedId.get(136);
check('Polished Luminous Scene is a regular relic', luminous && !luminous.deep && luminous.group === 'misc');
check('Polished Luminous Scene keeps the Lightning Stake line break',
  luminous?.effects.some(e => e.name === "Changes compatible armament's incantation to\nLightning Stake at start of expedition"));
check('Polished Luminous Scene lightning +2 keeps its multiplier',
  luminous?.effects.find(e => e.name === 'Lightning Attack Power Up +2')?.mul?.value === 1.065);

const tome = byFixedId.get(10010);
check('Harmonic Tome is a regular Signboard relic', tome && !tome.deep && tome.group === 'signboard');
check('Harmonic Tome random attack/negation has no stable multiplier',
  tome?.effects.some(e => e.name === 'Attack Power and Damage Negation Randomly Increased or Decreased' && !e.mul));

const hollows = byFixedId.get(10003);
check('Hollows Crystal Shard is a Deep Signboard relic with no curses',
  hollows?.deep === true && hollows.group === 'signboard' && (hollows.curses || []).length === 0);
const fp1 = hollows?.effects.find(e => e.name === 'Continuous FP Recovery +1');
check('Continuous FP Recovery +1 is +1 FP every 2s', fp1?.desc === '+1 FP every 2s');
check('Hollows Crystal Shard FP consumption is the relic-only 0.91× effect',
  hollows?.effects.find(e => e.id === 8850200)?.mul?.value === 0.91);

const amber = byFixedId.get(10006);
check('Erdtree Amber is Deep and carries two curses', amber?.deep === true && amber.curses?.length === 2);
check('Erdtree Amber HP +1 is 1.12× max HP',
  amber?.effects.find(e => e.name === 'Increased Maximum HP +1')?.mul?.value === 1.12);
check('Erdtree Amber curses keep their names',
  JSON.stringify((amber?.curses || []).map(c => c.name)) === JSON.stringify(['Near Death Reduces Max HP', 'Lower Attack When Below Max HP']));

const glass = byFixedId.get(19063);
check('Night-Hued Glass keeps the game curse name',
  glass?.curses?.some(c => c.name === 'Max HP Impairs Damage Negation' && c.mul?.value === -0.10));
check('Night-Hued Glass is a Deep character-related relic', glass?.deep === true && glass.group === 'character');
check('Daybreak character-specific Deep relics are not remembrance relics',
  fixed.relics.filter(r => r.deep && NEW_IDS.includes(r.id) && ![10003, 10004, 10006, 10007, 10008, 10009].includes(r.id))
    .every(r => r.group === 'character'));
check('vanilla remembrance relics stay remembrance',
  fixed.relics.filter(r => !r.deep && r.group === 'remembrance').length === 24);
check('Daybreak fixed groups list Character related',
  JSON.stringify(fixed.groups) === JSON.stringify(['boss', 'remembrance', 'character', 'signboard', 'misc']));
check('Character related group label',
  html.includes("character: 'Character related'"));

const coins = byFixedId.get(11016);
const wylderArt = coins?.effects.find(e => e.id === 7033301);
check('special Wylder Art effect keeps the relic name and the base ability multiplier',
  wylderArt?.name === '[Wylder] Impaired damage negation, improved attack\npower & stamina after Art activation'
  && wylderArt.mul?.parts?.[0]?.value === 1.2);

const grease = byFixedId.get(10008);
check('grease melee bonus is conditional 1.2',
  grease?.effects.find(e => e.name === 'Melee attack power increases after using grease items')?.mul?.value === 1.2);
check('grease duration has a description and no damage multiplier',
  !!grease?.effects.find(e => e.name === 'Extended duration of grease items')?.desc
  && !grease?.effects.find(e => e.name === 'Extended duration of grease items')?.mul);

const revenantFp = findEffect(don, e => String(e.id) === '6500500');
check('Revenant max FP keeps its description', revenantFp?.desc?.includes('30 stacks'));
check('Revenant max FP has no stack count', revenantFp && !revenantFp.mul?.variableCount);
check('Spiritcalling Bell max FP has no stack count',
  !byFixedId.get(16014)?.effects.find(e => Number(e.id) === 6500500)?.mul?.variableCount);

check('premade-only grease effect stays out of the free-form pools',
  !findEffect(regular, e => e.name === 'Melee attack power increases after using grease items')
  && !findEffect(don, e => e.name === 'Melee attack power increases after using grease items'));

check('Deep panels get the guaranteed-relic picker only in Daybreak',
  /createRelicPanel\(currentDonData\(\), true,[\s\S]{0,160}dataVersion === 'daybreak'/.test(html));
check('guaranteed dropdowns cover Deep panels',
  html.includes('#build-don-relics .fixed-relic-select'));
check('fixed relic totals include curses', html.includes('relic.curses'));
check('share restore reads Deep guaranteed relics',
  html.includes("parseFixedPanelParams(params, r, 'd')"));
{
  const parseFn = html.match(/function parseFixedPanelParams\([\s\S]*?\n    \}/);
  check('parseFixedPanelParams is present', !!parseFn);
  if (parseFn) {
    const parseFixedPanelParams = new Function('readObjectiveParams', parseFn[0] + '\nreturn parseFixedPanelParams;')(() => null);
    const deep = parseFixedPanelParams(new URLSearchParams('d1f=10006'), 1, 'd');
    check('Deep share key d1f decodes the relic id', deep.relicId === 10006);
    check('Regular share key still ignores a Deep key',
      parseFixedPanelParams(new URLSearchParams('d1f=10006'), 1).relicId == null);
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

check('skill cooldown +1 description is the time cut',
  findEffect(regular, e => e.name === 'Character Skill Cooldown Reduction +1')?.desc === '−5% skill cooldown');
check('skill cooldown +2 description is the time cut',
  findEffect(regular, e => e.name === 'Character Skill Cooldown Reduction +2')?.desc === '−7.5% skill cooldown');
check('skill cooldown +3 description is the time cut',
  findEffect(regular, e => e.name === 'Character Skill Cooldown Reduction +3')?.desc === '−10% skill cooldown');
check('skill cooldown +4 description is the time cut',
  findEffect(don, e => e.name === 'Character Skill Cooldown Reduction +4')?.desc === '−15% skill cooldown');
check('skill cooldown +5 description is the time cut',
  findEffect(don, e => e.name === 'Character Skill Cooldown Reduction +5')?.desc === '−17.5% skill cooldown');
check('guaranteed relic cooldown description is the time cut',
  fixed.relics.some(r => r.effects.some(e => e.name === 'Character Skill Cooldown Reduction +3' && e.desc === '−10% skill cooldown')));
check('embedded regular pool shows the skill cooldown time cut',
  html.includes('"desc":"−5% skill cooldown"'));
for (const [file, globalName, plus1, plus4] of [
  ['jp.js', '__LOCALE_JP__', 'スキルクールタイム−5%', 'スキルクールタイム−15%'],
  ['kr.js', '__LOCALE_KR__', '스킬 쿨 타임 −5%', '스킬 쿨 타임 −15%'],
]) {
  const loc = loadLocale(file, globalName);
  check(`${file} cooldown +1 desc is the time cut`, loc?.effects?.['Character Skill Cooldown Reduction +1']?.desc === plus1);
  check(`${file} cooldown +4 desc is the time cut`, loc?.effects?.['Character Skill Cooldown Reduction +4']?.desc === plus4);
}

check('Deep of Night is the default mode', html.includes("let mode = 'don'"));
check('Deep of Night button starts active',
  html.includes('class="mode-btn active" data-mode="don"')
  && html.includes('class="mode-btn" data-mode="regular"'));
check('a bare URL restores Deep of Night',
  html.includes("mode = params.get('mode') === 'regular' ? 'regular' : 'don'"));
check('Regular shares write mode=regular',
  html.includes("if (mode === 'regular') sp.set('mode', 'regular')"));
check('an explicit Deep of Night link still restores Deep of Night',
  html.includes("params.get('mode') === 'regular' ? 'regular' : 'don'"));

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
