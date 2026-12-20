import { readFileSync, writeFileSync } from 'fs';
import {
  CHAR_ORDER, POI, OBJECTIVES, SPELL_RENAMES, NEW_SPELLS, CHARACTER_ABILITIES, NEW_CURSES,
} from './daybreak_effects.mjs';

const clone = v => JSON.parse(JSON.stringify(v));
const regular = clone(JSON.parse(readFileSync('data/relic_data.json', 'utf8')));
const don = clone(JSON.parse(readFileSync('data/don_relic_data.json', 'utf8')));
const fixed = clone(JSON.parse(readFileSync('data/fixed_relics.json', 'utf8')));

const vanillaRegularNamed = [0, 1, 2].map(t => regular.groups.reduce((s, g) => s + g.effects.reduce((n, e) => n + e.ws[t], 0), 0));
const vanillaDonNamed = don.groups.reduce((s, g) => s + g.effects.reduce((n, e) => n + e.w, 0), 0);
const regularResidual = regular.wTotals.map((w, t) => w - vanillaRegularNamed[t]);
const donResidual = don.wTotal - vanillaDonNamed;

function findGroup(pool, name) {
  return pool.groups.find(g => g.groupName === name);
}
function ensureGroup(pool, name) {
  let g = findGroup(pool, name);
  if (!g) {
    g = pool === regular ? { groupName: name, groupWs: [0, 0, 0], effects: [] } : { groupName: name, groupW: 0, effects: [] };
    pool.groups.push(g);
  }
  return g;
}
function dropWhere(pool, pred) {
  for (const g of pool.groups) g.effects = g.effects.filter(e => !pred(e, g));
  pool.groups = pool.groups.filter(g => g.effects.length > 0);
}
function eachEffect(pool, fn) {
  for (const g of pool.groups) for (const e of g.effects) fn(e, g);
}
function addRegular(groupName, effect) {
  ensureGroup(regular, groupName).effects.push(effect);
}
function addDon(groupName, effect) {
  ensureGroup(don, groupName).effects.push(effect);
}
function rewrite(effect, patch) {
  if (patch.name) effect.name = patch.name;
  if (patch.desc) effect.desc = patch.desc;
  if (patch.mul) effect.mul = patch.mul;
  else if (patch.mul === null) delete effect.mul;
}

// Removals
dropWhere(regular, (_e, g) => g.groupName === 'Spell School');
dropWhere(don, (_e, g) => g.groupName === 'Spell School');
dropWhere(don, e => ['6611300', '6611301', '6611302'].includes(String(e.id)));
dropWhere(regular, e => Number(e.id) === 7060200);

// POI rewrites. Regular only had the Rise effect (7060100).
eachEffect(don, e => {
  const id = String(e.id);
  if (id === '6060300') rewrite(e, POI.church);
  if (id === '6060400') rewrite(e, POI.rise);
  if (id === '6060500') rewrite(e, POI.fort);
  if (id === '6060600') rewrite(e, POI.camp);
});
// Regular never had the Church/Fort/Camp POI effects. The Rise effect stays id 7060100.
for (const [id, poi] of [['6060300', POI.church], ['6060500', POI.fort], ['6060600', POI.camp]]) {
  addRegular(poi.groupName, { id: Number(id), name: poi.name, desc: poi.desc, mul: poi.mul, ws: [46, 40, 35] });
}
eachEffect(regular, e => {
  if (Number(e.id) === 7060100) rewrite(e, POI.rise);
  if (Number(e.id) === 7060000) rewrite(e, OBJECTIVES);
});

// Move POI effects into their Daybreak group names.
function regroup(pool, id, groupName) {
  let found = null;
  for (const g of pool.groups) {
    const i = g.effects.findIndex(e => String(e.id) === String(id));
    if (i !== -1) found = g.effects.splice(i, 1)[0];
  }
  pool.groups = pool.groups.filter(g => g.effects.length > 0);
  if (found) ensureGroup(pool, groupName).effects.push(found);
}
regroup(don, 6060300, POI.church.groupName);
regroup(don, 6060400, POI.rise.groupName);
regroup(don, 6060500, POI.fort.groupName);
regroup(don, 6060600, POI.camp.groupName);
regroup(regular, 7060100, POI.rise.groupName);
regroup(regular, 6060300, POI.church.groupName);
regroup(regular, 6060500, POI.fort.groupName);
regroup(regular, 6060600, POI.camp.groupName);

// Sorcery / incantation merge
const merged = [
  ['6611200', 'Improved Sorceries and Incantations', 1.06, false],
  ['6611201', 'Improved Sorceries and Incantations +1', 1.1, true],
  ['6611202', 'Improved Sorceries and Incantations +2', 1.12, true],
];
eachEffect(don, e => {
  const row = merged.find(r => r[0] === String(e.id));
  if (!row) return;
  e.name = row[1];
  e.desc = `${row[2]}× sorcery and incantation damage`;
  e.hasCurse = row[3];
  e.mul = { tier: 'baseline', bucket: 'damage', categories: ['sorcery', 'incantation'], value: row[2] };
});

// Buffs and description updates
for (const pool of [regular, don]) {
  eachEffect(pool, e => {
    const id = String(e.id);
    if (id === '7332400') {
      e.desc = '1.09× bow attack power';
      if (e.mul) e.mul = { ...e.mul, value: 1.09 };
    }
    if (id === '7082400') {
      e.desc = '1.2× attack power with 3+ bows';
      if (e.mul) e.mul = { ...e.mul, value: 1.2, noStack: true };
    }
    if (/^Improved Attack Power with 3\+ /.test(e.name) && e.mul) e.mul = { ...e.mul, noStack: true };
    if (e.name === 'Taking attacks improves attack power' && e.mul) e.mul = { ...e.mul, noStack: true };
    if (id === '6043100') {
      e.desc = '1.1× perfume bottle attack power';
      e.hasCurse = false;
      e.mul = { tier: 'conditional', bucket: 'damage', axes: ['universal'], group: 'weapon', value: 1.1, condition: 'Perfume bottle attacks only' };
    }
  });
}
eachEffect(regular, e => {
  if (['7000900', '7000901', '7000902'].includes(String(e.id))) {
    e.desc = (e.desc || e.name) + ' from all sources';
  }
  const renamed = SPELL_RENAMES[Number(e.id)];
  if (renamed) { e.name = renamed; e.desc = renamed; }
});
eachEffect(don, e => {
  if (String(e.id) === '6500500') {
    e.desc = 'Necromancy activation permanently increases max FP, up to +50% at 30 stacks';
    delete e.mul;
  }
});

// Starting spells split out of Starting Armament Skill
{
  const skill = findGroup(regular, 'Starting Armament Skill');
  const spells = skill.effects.filter(e => /^73[67]/.test(String(e.id)));
  skill.effects = skill.effects.filter(e => !/^73[67]/.test(String(e.id)));
  const group = ensureGroup(regular, 'Starting Armament Spell');
  group.effects.push(...spells);
  for (const [id, name] of NEW_SPELLS) group.effects.push({ id, name, desc: name, ws: [20, 20, 20] });
}

// Perfuming Arts +0
const perfume0 = {
  name: 'Improved Perfuming Arts',
  desc: '1.05× perfume bottle attack power',
  mul: { tier: 'conditional', bucket: 'damage', axes: ['universal'], group: 'weapon', value: 1.05, condition: 'Perfume bottle attacks only' },
};
addRegular('Improved Perfuming Arts', { id: 7043100, ...perfume0, ws: [46, 40, 35] });
addDon('Improved Perfuming Arts', { id: '7043100', ...perfume0, w: 28, hasCurse: false });

// New weapon classes
const weapons = [
  ['Light Greatsword', 'Light Greatswords', 7342500, 7352500, 7332500, 7083000, 6633300],
  ['Great Katana', 'Great Katanas', 7342600, 7352600, 7332600, 7083100, 6633400],
  ['Backhand Blade', 'Backhand Blades', 7342700, 7352700, 7332700, 7083200, 6633500],
  ['Perfume Bottle', 'Perfume Bottles', 7342800, 7352800, null, 7083300, 6633600],
];
for (const [one, many, hp, fp, atk, three, dormant] of weapons) {
  const hpName = `HP Restoration upon ${one} Attacks`;
  const fpName = `FP Restoration upon ${one} Attacks`;
  addRegular('HP Restoration on Attack (by Weapon Type)', { id: hp, name: hpName, desc: 'Restore 15 HP on hit', ws: [9, 9, 9] });
  addDon('HP Restoration on Attack (by Weapon Type)', { id: String(hp), name: hpName, desc: 'Restore 15 HP on hit', w: 10, hasCurse: false });
  addRegular('FP Restoration on Attack (by Weapon Type)', { id: fp, name: fpName, desc: 'Restore 2 FP on hit', ws: [9, 9, 9] });
  addDon('FP Restoration on Attack (by Weapon Type)', { id: String(fp), name: fpName, desc: 'Restore 2 FP on hit', w: 10, hasCurse: false });
  if (atk) {
    const atkName = `Improved ${one} Attack Power`;
    const mul = { tier: 'conditional', bucket: 'damage', axes: ['physical'], group: 'weapon', value: 1.09, condition: `${one} hits only` };
    addRegular('Attack Power', { id: atk, name: atkName, desc: `1.09× ${one} attack power`, mul, ws: [9, 9, 9] });
    addDon('Attack Power', { id: String(atk), name: atkName, desc: `1.09× ${one} attack power`, mul, w: 10, hasCurse: false });
  }
  const threeName = `Improved Attack Power with 3+ ${many} Equipped`;
  const threeMul = { tier: 'conditional', special: true, bucket: 'damage', axes: ['universal'], group: 'weapon', value: 1.2, condition: `3+ ${many} Equipped`, noStack: true };
  addRegular('Attack Power', { id: three, name: threeName, desc: `1.2× attack power with 3+ ${many}`, mul: threeMul, ws: [9, 9, 9] });
  addDon('Attack Power', { id: String(three), name: threeName, desc: `1.2× attack power with 3+ ${many}`, mul: threeMul, w: 10, hasCurse: false });
  const dName = `Dormant Power Helps Discover ${many}`;
  addRegular('Dormant Power - Weapon Discovery', { id: dormant, name: dName, desc: dName, ws: [4, 4, 4], dlc: true });
  addDon('Dormant Power - Weapon Discovery', { id: String(dormant), name: dName, desc: dName, w: 31, hasCurse: false, dlc: true });
}

// Deep tier additions
const deepAdds = [
  ['Poise', '7001003', 'Poise +4', '0.75× incoming poise damage', 269, { tier: 'baseline', bucket: 'resource', stat: 'poiseDamageTaken', value: 0.75 }],
  ['Poise', '7001004', 'Poise +5', '0.7× incoming poise damage', 130, { tier: 'baseline', bucket: 'resource', stat: 'poiseDamageTaken', value: 0.7 }],
  ['Character Skill Cooldown Reduction', '7000803', 'Character Skill Cooldown Reduction +4', '0.85× skill cooldown', 269, { tier: 'baseline', bucket: 'resource', stat: 'cooldown', value: 0.85 }],
  ['Character Skill Cooldown Reduction', '7000804', 'Character Skill Cooldown Reduction +5', '0.825× skill cooldown', 130, { tier: 'baseline', bucket: 'resource', stat: 'cooldown', value: 0.825 }],
  ['Ultimate Art Charge', '7000903', 'Ultimate Art Charge +4', '1.15× ultimate gauge gain from all sources', 269, { tier: 'baseline', bucket: 'resource', stat: 'ultimateCharge', value: 1.15 }],
  ['Ultimate Art Charge', '7000904', 'Ultimate Art Charge +5', '1.175× ultimate gauge gain from all sources', 130, { tier: 'baseline', bucket: 'resource', stat: 'ultimateCharge', value: 1.175 }],
  ['Critical Hit Boosts Stamina Recovery Speed', '6035101', 'Critical Hit Boosts Stamina Recovery Speed +2', '+20 stamina regen for 15s after a critical hit', 130, null],
  ['HP Restoration upon Thrusting Counterattack', '6160001', 'HP Restoration upon Thrusting Counterattack +2', 'Heal 4% of max HP on thrusting counter', 130, null],
  ['Reduced FP Consumption', '6610701', 'Reduced FP Consumption +1', '0.87× FP consumption', 269, { tier: 'baseline', bucket: 'resource', stat: 'fpConsumption', value: 0.87 }],
  ['Reduced FP Consumption', '6610702', 'Reduced FP Consumption +2', '0.84× FP consumption', 130, { tier: 'baseline', bucket: 'resource', stat: 'fpConsumption', value: 0.84 }],
  ['Continuous FP Recovery', '7006502', 'Continuous FP Recovery', '+1 FP every 2.5s', 69, null, false],
  ['Attack Power', '7006002', 'Improved Stance-Breaking when Two-Handing +1', '+15% stance damage when two-handing', 269, null],
  ['Attack Power', '7006003', 'Improved Stance-Breaking when Two-Handing +2', '+17.5% stance damage when two-handing', 130, null],
  ['Attack Power', '7006102', 'Improved Stance-Breaking when Wielding Two Armaments +1', '+15% stance damage when powerstancing', 269, null],
  ['Attack Power', '7006103', 'Improved Stance-Breaking when Wielding Two Armaments +2', '+17.5% stance damage when powerstancing', 130, null],
  ['Attack Power', '7032201', 'Taking attacks improves attack power +1', '1.175× damage for 10s after taking a hit', 269, { tier: 'conditional', special: true, bucket: 'damage', axes: ['universal'], group: 'status', value: 1.175, condition: '10s after taking a hit', noStack: true }],
  ['Attack Power', '7032202', 'Taking attacks improves attack power +2', '1.2× damage for 10s after taking a hit', 130, { tier: 'conditional', special: true, bucket: 'damage', axes: ['universal'], group: 'status', value: 1.2, condition: '10s after taking a hit', noStack: true }],
  ['Attack Power', '7040001', 'Improved Initial Standard Attack +1', '1.175× damage on the first light attack', 269, { tier: 'conditional', bucket: 'damage', axes: ['physical'], group: 'hitType', value: 1.175, condition: 'First light attack only' }],
  ['Attack Power', '7040002', 'Improved Initial Standard Attack +2', '1.2× damage on the first light attack', 130, { tier: 'conditional', bucket: 'damage', axes: ['physical'], group: 'hitType', value: 1.2, condition: 'First light attack only' }],
  ['Improved Damage Negation at Low HP', '7012301', 'Improved Damage Negation at Low HP +1', '0.80× damage taken while HP is below 40%', 269, { tier: 'conditional', special: true, bucket: 'negation', axes: ['universal'], group: 'status', value: 0.2, condition: 'While HP is below 40%' }],
  ['Improved Damage Negation at Low HP', '7012302', 'Improved Damage Negation at Low HP +2', '0.76× damage taken while HP is below 40%', 130, { tier: 'conditional', special: true, bucket: 'negation', axes: ['universal'], group: 'status', value: 0.24, condition: 'While HP is below 40%' }],
];
for (const [group, id, name, desc, w, mul, cursed = true] of deepAdds) {
  addDon(group, { id, name, desc, w, hasCurse: cursed, ...(mul && { mul }) });
}

for (const ab of CHARACTER_ABILITIES) {
  addDon('Character Ability', { id: String(ab.id), name: ab.name, desc: ab.desc, w: 160, hasCurse: false, ...(ab.mul && { mul: ab.mul }) });
}

don.curses.push(...NEW_CURSES);
don.curses.sort((a, b) => a.name.localeCompare(b.name));

// Fixed relics
const byId = new Map();
for (const pool of [regular, don]) eachEffect(pool, e => byId.set(String(e.id), e));
for (const relic of fixed.relics) {
  for (const effect of relic.effects) {
    const src = byId.get(String(effect.id));
    if (src && (src.mul || src.desc !== effect.desc || src.name !== effect.name)) {
      effect.name = src.name;
      if (src.desc) effect.desc = src.desc;
      if (src.mul) effect.mul = clone(src.mul);
    }
    if (effect.name === 'Taking attacks improves attack power' && effect.mul) effect.mul = { ...effect.mul, noStack: true };
  }
  if (relic.id === 2070 || relic.id === 2071) {
    for (const effect of relic.effects) {
      if ((effect.name === 'Improved Melee Attack Power' || effect.name === 'Improved Skill Attack Power') && effect.mul) {
        effect.mul = { ...effect.mul, noStack: true };
      }
    }
  }
  if (relic.id === 2070) {
    const fp = relic.effects.find(e => String(e.id) === '7006500' || e.name === 'Continuous FP Recovery');
    if (fp) { fp.name = 'Continuous FP Recovery +2'; fp.desc = '+1 FP every 1s'; }
  }
}

// Daybreak's own guaranteed relics. Source rows were resolved from the
// 2.1.9 regulation (EquipParamAntique → effect tables → AttachEffect names).
// Deep relics keep their fixed curses. Premade-only effects stay off the
// free-form pools; their multipliers live on the relic.
const guaranteedSource = JSON.parse(readFileSync('data/daybreak_guaranteed_source.json', 'utf8'));
const GUARANTEED_GROUP = {
  136: 'misc',
  10003: 'signboard', 10004: 'signboard', 10006: 'signboard', 10007: 'signboard',
  10008: 'signboard', 10009: 'signboard', 10010: 'signboard',
};
const CHARACTER_PREMADE_IDS = new Set([
  11015, 11016, 12018, 12019, 13010, 13013, 14013, 14014, 15011, 15013, 16010, 16013, 16014,
  17010, 17013, 18011, 18013, 19012, 19013, 19014, 19062, 19063,
]);
const PREMADE_EFFECTS = {
  8850200: { desc: '0.91× FP consumption', mul: { tier: 'baseline', bucket: 'resource', stat: 'fpConsumption', value: 0.91 } },
  7006501: { desc: '+1 FP every 2s' },
  8850051: { desc: '1.12× maximum HP', mul: { tier: 'baseline', bucket: 'resource', stat: 'maxHP', value: 1.12 } },
  7036010: { desc: 'Restores 3% of max HP on successive attacks' },
  6030902: { desc: '1.2× melee attack power for 30s after using grease',
    mul: { tier: 'conditional', special: true, bucket: 'damage', axes: ['universal'], group: 'status', value: 1.2, condition: '30s after using grease' } },
  6030903: { desc: '+100% grease duration' },
  6633700: { desc: 'Dormant powers are more likely to offer Smithscript weapons' },
  320906: { desc: '1.1× weapon-throwing attack damage',
    mul: { tier: 'conditional', bucket: 'damage', axes: ['universal'], group: 'weapon', value: 1.1, condition: 'Weapon-throwing attacks only' } },
  7006504: { desc: '1.3× thrown consumable damage',
    mul: { tier: 'conditional', bucket: 'damage', axes: ['universal'], group: 'weapon', value: 1.3, condition: 'Thrown consumables only' } },
  8220001: { desc: '0.85× stamina damage while blocking' },
  8652020: { desc: '0.76× poise damage for 10s after a successful guard' },
  7006503: { desc: 'Randomly raises or lowers attack power and damage negation' },
};
const abilityById = new Map(CHARACTER_ABILITIES.map(ab => [ab.id, ab]));
const poolById = new Map();
const poolByName = new Map();
for (const pool of [regular, don]) {
  eachEffect(pool, e => {
    poolById.set(String(e.id), e);
    poolByName.set(e.name.replace(/\n/g, ' '), e);
  });
}
for (const relic of fixed.relics) {
  for (const effect of relic.effects) {
    if (!poolById.has(String(effect.id))) poolById.set(String(effect.id), effect);
    poolByName.set(effect.name.replace(/\n/g, ' '), effect);
  }
}
const curseById = new Map(don.curses.map(c => [String(c.id), c]));

function enrichEffect(effect) {
  const out = { id: effect.id, name: effect.name };
  const premade = PREMADE_EFFECTS[effect.id];
  const pool = poolById.get(String(effect.id)) || poolByName.get(effect.name.replace(/\n/g, ' '));
  const ability = abilityById.get(effect.id) || abilityById.get(effect.id - 1);
  const src = premade || pool || ability;
  if (src?.desc) out.desc = src.desc;
  if (src?.mul) out.mul = clone(src.mul);
  return out;
}
function enrichCurse(curse) {
  const out = { id: curse.id, name: curse.name };
  const src = curseById.get(String(curse.id));
  if (src?.desc) out.desc = src.desc;
  if (src?.mul) out.mul = clone(src.mul);
  return out;
}

for (const src of guaranteedSource.relics) {
  const relic = {
    id: src.id,
    name: src.name,
    group: GUARANTEED_GROUP[src.id] || (CHARACTER_PREMADE_IDS.has(src.id) ? 'character' : null),
    color: src.color,
    ...(src.deep && { deep: true }),
    effects: src.effects.map(enrichEffect),
  };
  if (src.curses.length) relic.curses = src.curses.map(enrichCurse);
  if (!relic.group) throw new Error(`Daybreak premade ${src.id} has no guaranteed-relic group`);
  fixed.relics.push(relic);
}
fixed.groups = ['boss', 'remembrance', 'character', 'signboard', 'misc'];

function charSortKey(name) {
  const m = name.match(/^\[([^\]]+)\]/);
  if (!m) return CHAR_ORDER.length;
  const idx = CHAR_ORDER.indexOf(m[1]);
  return idx === -1 ? CHAR_ORDER.length - 1 : idx;
}
function sortPool(pool, donPool) {
  for (const g of pool.groups) {
    if (g.groupName === 'Character Ability') {
      g.effects.sort((a, b) => charSortKey(a.name) - charSortKey(b.name) || a.name.localeCompare(b.name));
    } else if (donPool) {
      const tierNum = name => { const m = name.match(/ \+(\d+)$/); return m ? parseInt(m[1]) : -1; };
      const baseName = name => name.replace(/ \+\d+$/, '');
      g.effects.sort((a, b) => baseName(a.name).localeCompare(baseName(b.name)) || tierNum(a.name) - tierNum(b.name));
    } else {
      g.effects.sort((a, b) => a.name.localeCompare(b.name));
    }
  }
  pool.groups.sort((a, b) => a.groupName.localeCompare(b.groupName));
}
sortPool(regular, false);
sortPool(don, true);

for (const g of regular.groups) g.groupWs = [0, 1, 2].map(t => g.effects.reduce((s, e) => s + e.ws[t], 0));
for (const g of don.groups) g.groupW = g.effects.reduce((s, e) => s + e.w, 0);
regular.wTotals = [0, 1, 2].map(t => regular.groups.reduce((s, g) => s + g.groupWs[t], 0) + regularResidual[t]);
don.wTotal = don.groups.reduce((s, g) => s + g.groupW, 0) + donResidual;
don.wCurseTotal = don.curses.reduce((s, c) => s + c.w, 0);
delete regular.wTotalsPreDLC;
delete don.wTotalPreDLC;

const output = { regular, don, fixed };
writeFileSync('data/daybreak_data.json', JSON.stringify(output, null, 2));
writeFileSync('data/daybreak_data.js', 'window.__DAYBREAK_DATA__ = ' + JSON.stringify(output) + ';\n');
console.log(`daybreak fixed relics: ${fixed.relics.length}`);
console.log(`daybreak regular effects: ${regular.groups.reduce((s, g) => s + g.effects.length, 0)}`);
console.log(`daybreak don effects: ${don.groups.reduce((s, g) => s + g.effects.length, 0)}, curses: ${don.curses.length}`);
console.log(`wTotals=${regular.wTotals}, wTotal=${don.wTotal}, wCurseTotal=${don.wCurseTotal}`);
