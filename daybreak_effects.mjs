// Declarative Daybreak 2.1.9 relic changes for prepare_daybreak_data.mjs.
// Weights are vanilla-peer approximations (v1). Ids match the MMV relic sheets.

export const CHAR_ORDER = ['Wylder', 'Guardian', 'Ironeye', 'Duchess', 'Raider', 'Revenant', 'Recluse', 'Executor', 'Scholar', 'Undertaker'];

export const POI = {
  church: {
    name: 'Max HP and damage negation increased for each great enemy defeated at a Great Church or Blacksmith Village',
    desc: '+3% max HP, +3% damage negation per stack (max 10)',
    groupName: 'Max HP & Negation per Great Church / Blacksmith Boss',
    mul: {
      noStack: true, variableCount: true, maxCount: 10,
      parts: [
        { counted: true, tier: 'baseline', bucket: 'resource', stat: 'maxHP', value: 1.03 },
        { counted: true, tier: 'baseline', bucket: 'negation', axes: ['universal'], value: 0.03 },
      ],
    },
  },
  rise: {
    name: "Max FP, runes, and item discovery increased for each Sorcerer's Rise and Temple unlocked",
    desc: '+18% max FP, +5.5% rune gain, +16 item discovery per stack (max 10)',
    groupName: 'Max FP, Runes & Discovery per Rise / Temple',
    mul: {
      noStack: true, variableCount: true, maxCount: 10,
      parts: [
        { counted: true, tier: 'baseline', bucket: 'resource', stat: 'maxFP', value: 1.18 },
        { counted: true, tier: 'baseline', bucket: 'resource', stat: 'runeGain', value: 1.055 },
        { counted: true, tier: 'flat', value: 16, template: '{v} Item Discovery' },
      ],
    },
  },
  fort: {
    name: 'Max stamina and poise increased for each great enemy defeated at a Fort or Ruin',
    desc: '+7.5% max stamina, +10% poise per stack (max 10)',
    groupName: 'Max Stamina & Poise per Fort / Ruin Boss',
    mul: {
      noStack: true, variableCount: true, maxCount: 10,
      parts: [
        { counted: true, tier: 'baseline', bucket: 'resource', stat: 'maxStamina', value: 1.075 },
        { counted: true, tier: 'baseline', bucket: 'resource', stat: 'poiseDamageTaken', value: 1 / 1.1 },
      ],
    },
  },
  camp: {
    name: 'Arcane and all resistances increased for each great enemy defeated at a Great Encampment or Marsh',
    desc: '+4 Arcane, +30 all resistances per stack (max 10)',
    groupName: 'Arcane & Resistances per Encampment / Marsh Boss',
    mul: {
      noStack: true, variableCount: true, maxCount: 10,
      parts: [
        { counted: true, tier: 'flat', pools: [{ pool: 'arcane', value: 4 }] },
        { counted: true, tier: 'flat', value: 30, template: '{v} all status resistances' },
      ],
    },
  },
};

export const OBJECTIVES = {
  name: 'Attack power permanently increased for objectives felled',
  desc: 'Additive attack power for objectives felled (+2% Evergaol, +3% Invader, +4% Rise/Temple, +5% Mimic, +1%/+2% POI boss on Limveld/Great Hollows, +5% Tower floor)',
  mul: {
    tier: 'baseline', bucket: 'damage', axes: ['universal'], value: 1,
    additive: true, noStack: true,
    objectives: [
      { key: 'evergaol', stepPct: 0.02, max: 3 },
      { key: 'invader', stepPct: 0.03, max: 2 },
      { key: 'rise', stepPct: 0.04, max: 2 },
      { key: 'mimic', stepPct: 0.05, max: 1 },
      { key: 'poi', stepPct: { limveld: 0.01, gh: 0.02 }, max: { limveld: 10, gh: 5 } },
      { key: 'tower', stepPct: 0.05, max: 3 },
    ],
  },
};

export const SPELL_RENAMES = {
  7360600: "Changes compatible armament's sorcery to Glintblade Phalanx at start of expedition",
  7361200: "Changes compatible armament's sorcery to Rock Sling at start of expedition",
  7370300: "Changes compatible armament's incantation to Discus of Light at start of expedition",
  7370600: "Changes compatible armament's incantation to Flame Sling at start of expedition",
  7370900: "Changes compatible armament's incantation to Aspect of the Crucible: Horns at start of expedition",
  7371500: "Changes compatible armament's incantation to Swarm of Flies at start of expedition",
};

export const NEW_SPELLS = [
  [7360700, "Changes compatible armament's sorcery to Scholar's Armament at start of expedition"],
  [7360800, "Changes compatible armament's sorcery to Carian Boon at start of expedition"],
  [7370901, "Changes compatible armament's incantation to Lightning Stake at start of expedition"],
  [7371600, "Changes compatible armament's incantation to Order's Blade at start of expedition"],
  [7371700, "Changes compatible armament's incantation to Erdtree Boon at start of expedition"],
];

const dmg = (value, extra = {}) => ({ tier: 'baseline', bucket: 'damage', axes: ['universal'], value, ...extra });
const special = (value, condition, extra = {}) => ({
  tier: 'conditional', special: true, bucket: 'damage', axes: ['universal'], group: 'status', value, condition, noStack: true, ...extra,
});

export const CHARACTER_ABILITIES = [
  { id: 7033300, name: '[Wylder] Impaired damage negation, improved attack power & stamina after Art activation',
    desc: '+20% attack power, +20% max stamina, +20% damage taken for 40s after using ult',
    mul: { noStack: true, parts: [
      { tier: 'conditional', special: true, bucket: 'damage', axes: ['universal'], group: 'status', value: 1.2, condition: '40s after using ult' },
      { tier: 'conditional', special: true, bucket: 'negation', axes: ['universal'], group: 'status', value: -0.2, condition: '40s after using ult' },
      { tier: 'conditional', bucket: 'resource', stat: 'maxStamina', group: 'status', value: 1.2, condition: '40s after using ult' },
    ] } },
  { id: 7033500, name: '[Wylder] Improved attack power when Character Skill is activated',
    desc: '+10% attack power for 10s after using grapple',
    mul: special(1.1, '10s after using grapple') },
  { id: 7032500, name: '[Wylder] Improved attack power when ability is activated',
    desc: '+50% attack power for 20s after triggering Sixth Sense',
    mul: special(1.5, '20s after triggering Sixth Sense') },
  { id: 7011400, name: '[Guardian] Damage negation for allies improved when using Ultimate Art',
    desc: '-90% damage taken (1 hit) for 60s for nearby allies, -20% damage taken for 30s for self when using ult' },
  { id: 7011100, name: "[Guardian] Restores allies' HP when Character Skill is used",
    desc: 'Heal nearby allies for 15% of max HP when using whirlwind' },
  { id: 7011300, name: '[Guardian] Become the target of enemy aggression when ability is activated',
    desc: '+600 targeting priority while holding Steel Guard' },
  { id: 7280100, name: '[Ironeye] Defeating enemies permanently ups item discovery for self and allies',
    desc: '+1 item discovery for self and allies per enemy killed (max 100)' },
  { id: 7037200, name: '[Ironeye] Increased Character Skill cooldown; melee attack power increases over time but resets on taking damage',
    desc: '+50% character skill cooldown, attack power +3% every 10s (max 10 stacks), resets on taking damage',
    mul: { noStack: true, variableCount: true, maxCount: 10, parts: [
      { tier: 'baseline', bucket: 'resource', stat: 'cooldown', value: 1.5 },
      { counted: true, ...dmg(1.03) },
    ] } },
  { id: 7033000, name: '[Duchess] Art duration extended but only affects self; successive attacks boost attack power during Art',
    desc: 'Ult lasts 25s and affects only self; successive attacks raise attack power to 9% / 23% / 48%',
    mul: { ...dmg(1.09), variableCount: true, maxCount: 3, stepValues: [1.09, 1.23 / 1.09, 1.48 / 1.23], noStack: true } },
  { id: 7033100, name: "[Duchess] Character Skill increases enemies' vulnerability to stance breaking",
    desc: 'Restage increases stance damage taken by affected enemies by 30% for 6s' },
  { id: 7031500, name: '[Raider] Character Skill damage up, damage negation impaired during use',
    desc: '+50%/+100% (regular/charged) Retaliate damage, +30% damage taken during Retaliate' },
  { id: 7031400, name: "[Raider] Permanently increase attack power when performing Character Skill's final attack",
    desc: '+3% attack power permanently when using charged Retaliate (max 10 stacks)',
    mul: { ...dmg(1.03), variableCount: true, maxCount: 10, noStack: true } },
  { id: 7220100, name: '[Revenant] Summoning family imbues weapon with ghostflame',
    desc: 'Summoning grants righthand weapon +50 magic damage, +40 frostbite buildup for 20s' },
  { id: 7220200, name: '[Revenant] Damage taken during Art improves attack power and restores FP',
    desc: 'Taking damage during ult restores 25% of max FP and increases attack power by 10% for 30s',
    mul: special(1.1, '30s after taking damage during ult') },
  { id: 7220210, name: '[Revenant] Art activation fully summons family',
    desc: 'Ult summons all three spirits and grants them immortality for the ult duration' },
  { id: 7034300, name: '[Recluse] Extends duration of blood sigils',
    desc: 'Ult duration increased to 20s' },
  { id: 7034200, name: '[Recluse] Strengthens Magic Cocktails but increases spell FP consumption',
    desc: '+25% cocktail damage, +50% spell FP cost, and enhanced non-damaging cocktails',
    mul: { tier: 'baseline', bucket: 'resource', stat: 'fpConsumption', value: 1.5, noStack: true } },
  { id: 7034900, name: '[Executor] Attack power up while Ultimate Art is active',
    desc: '+20% ult damage',
    mul: special(1.2, 'While Ultimate Art is active') },
  { id: 7034800, name: '[Executor] Improves effect of ability but lowers resistance to status ailments',
    desc: 'Tenacity increases attack power by an additional 5%, -80 resistance to all status',
    mul: { noStack: true, parts: [
      { tier: 'conditional', special: true, bucket: 'damage', axes: ['universal'], group: 'status', value: 1.05, condition: 'While Tenacity is active' },
      { tier: 'flat', value: -80, template: '{v} all status resistances' },
    ] } },
  { id: 7036600, name: "[Scholar] Shockwave from Character Skill's shield greatly but briefly lowers enemy damage negation",
    desc: 'Bubble parry causes hit enemies to take +50% damage for 5s' },
  { id: 7036700, name: '[Scholar] Ailments cause increased damage for targets threaded by Ultimate Art',
    desc: '+30% status damage taken by enemies threaded by ult' },
  { id: 7036710, name: '[Scholar] Precise feints with signature moveset parry enemy attacks',
    desc: 'Grants parry frames to (heavy) thrusting sword feint attacks' },
  { id: 7037400, name: '[Undertaker] Activating enhanced Character Skill permanently increases maximum stamina',
    desc: '+4% max stamina permanently when using charged Trance (max 10 stacks)',
    mul: { tier: 'baseline', bucket: 'resource', stat: 'maxStamina', value: 1.04, variableCount: true, maxCount: 10, noStack: true } },
  { id: 7037500, name: '[Undertaker] Landing charged spell improves damage negation and poise',
    desc: '-35% damage taken and infinite poise for 10s after landing charged spell',
    mul: { tier: 'conditional', special: true, bucket: 'negation', axes: ['universal'], group: 'status', value: 0.35, condition: '10s after landing charged spell', noStack: true } },
];

export const NEW_CURSES = [
  { id: '6850600', name: 'Increased Stamina Consumption of Attacks', w: 100, desc: '+13% stamina consumption of weapons' },
  { id: '6851500', name: 'Max HP Reduces Attack Power', w: 100, desc: '−8.5% attack power at max HP',
    mul: { tier: 'conditional', special: true, bucket: 'damage', axes: ['universal'], group: 'status', value: 0.915, condition: 'While at max HP' } },
  { id: '6851000', name: 'Max HP Reduces Damage Negation', w: 100, desc: '+10% damage taken at max HP',
    mul: { tier: 'conditional', special: true, bucket: 'negation', axes: ['universal'], group: 'status', value: -0.10, condition: 'While at max HP' } },
  { id: '6851010', name: 'Impaired Negation When Below Max HP', w: 100, desc: '+10% damage taken when below 85% of max HP',
    mul: { tier: 'conditional', special: true, bucket: 'negation', axes: ['universal'], group: 'status', value: -0.10, condition: 'While below 85% HP' } },
  { id: '6851701', name: 'Near Death Reduces Attack Power', w: 100, desc: '−30% attack power for 60s after being revived from near death',
    mul: { tier: 'conditional', special: true, bucket: 'damage', axes: ['universal'], group: 'status', value: 0.70, condition: '60s after revival from near death' } },
  { id: '6851100', name: 'Madness Buildup for Flask Usages', w: 100, desc: '6 madness buildup every 0.1s while drinking flask' },
];
