# MMV / Daybreak Mode (v1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add an `MMV/Daybreak` option to the existing All Effects / Pre-DLC toggle so all three tabs show Daybreak 2.1.9's updated and new relic effects, with approximate roll weights and the Effect Multipliers rules from the spec.

**Architecture:** Vanilla `DATA` / `DON_DATA` / `FIXED_RELICS` stay embedded and untouched. A new prepare script writes `data/daybreak_data.json` and `data/daybreak_data.js` (`window.__DAYBREAK_DATA__ = { regular, don, fixed }`). `index.html` lazy-loads that script the same way `locales/jp.js` is loaded, and every pool/curse/fixed-relic read goes through accessors that return the Daybreak dataset when the toggle is on. The build engine grows four backwards-compatible `mul` shapes: `categories`, `additive` + `stepPct`, `parts`, `noStack`.

**Tech Stack:** Vanilla JS single-file app, Node ESM prepare scripts and tests (`node tests/*.mjs`, no framework).

**Spec:** `docs/superpowers/specs/2026-12-19-daybreak-mode-design.md`

## Global Constraints

- Vanilla `All Effects` and `Pre-DLC` data, probabilities, and existing test assertions must not change. `data/relic_data.json`, `data/don_relic_data.json`, `data/fixed_relics.json`, and the embedded constants in `index.html` are not regenerated.
- Daybreak data is generated: edit `daybreak_effects.mjs`, run `node prepare_daybreak_data.mjs`, commit the generated files. Never hand-edit `data/daybreak_data.json` or `data/daybreak_data.js`.
- `file://` must keep working. Daybreak data loads via `<script>` injection, never `fetch()`.
- New UI strings (`dlc_daybreak`, `data_note_daybreak`, `daybreak_load_error`, methodology strings) are translated in both `locales/jp.js` and `locales/kr.js`. Daybreak-only effect names and descriptions may fall back to English; `tests/locales.test.mjs` stays scoped to vanilla data.
- v1 does not extract `regulation.bin` weights, specialized gamba lots, or new Daybreak premade relics. Probabilities in Daybreak mode are approximate; the data note says so.
- Spell Schools are absent from Regular, DON, and Effect Multipliers in Daybreak mode.
- `computeBuildTotals` in `index.html` stays byte-for-byte in sync with the copy in `tests/build.test.mjs` (project convention).
- Tests are plain Node scripts that print pass/fail counts and exit non-zero on failure.
- Commit on the current branch.

## Review Focus

1. **A Daybreak-only effect id in a share link** (`?dlc=daybreak&pool=7001003`). Restore waits for the script, then selects that effect. On `?dlc=pre` the same id is ignored and nothing throws. Test: Task 4.
2. **`data/daybreak_data.js` missing or blocked.** Clicking MMV/Daybreak leaves the previous toggle active and shows `daybreak_load_error` in `#data-note`. Test: Task 4.
3. **Objectives felled at count 0, and at count 44.** Count 0 contributes nothing (no `×1.00` row). Count 44 yields universal damage `1.44`, not `1.01^44`. Test: Task 1.
4. **Both Balancer relics equipped in Daybreak mode.** `Improved Melee Attack Power` and `Improved Skill Attack Power` each apply once. In All Effects they still stack, because vanilla data has no `noStack`. Test: Task 2 (data) and Task 1 (engine).
5. **Wylder's Art effect toggled in either section.** Checking the damage special also applies the negation special, because both parts share the parent effect name. The stamina part stays an untoggled `Other Effects > Actions` row. Test: Task 1.

---

### Task 1: Build-engine shapes (`categories`, `additive`, `parts`, `noStack`)

**Files:**
- Modify: `index.html` (`computeBuildTotals` starting around line 448, `countedEntries` around line 1814, the three count-dropdown builders around lines 1602, 1704, and 2416)
- Modify: `tests/build.test.mjs` (duplicate the same engine changes; add the new cases)

**Interfaces:**
- Consumes: existing `computeBuildTotals(effects, enabledSpecialNames)` and `countedEntries(effect, count)`.
- Produces, for later tasks, these optional `mul` fields. Absent fields keep today's behavior.
  - `categories: ('sorcery'|'incantation')[]` on a baseline damage mul. Each listed category multiplies `categoryBaseline`. `category`, if also present, is unchanged; Daybreak entries use `categories` only.
  - `additive: true`, `stepPct: number`, `variableCount: true`, `maxCount: number`. `countedEntries` returns `[]` when `count <= 0`, otherwise one entry whose `mul.value` is `1 + count * stepPct`.
  - `parts: mul[]`. Each part is a complete mul of tier `baseline`, `conditional`, or `flat`, and must not itself contain `parts`, `variableCount`, `stepValues`, or `additive`.
  - `noStack: true`. A second occurrence of the same dedup key is ignored.
- `countedEntries(effect, count)` expands `parts` before the existing rules:
  - For each part at index `i`, emit `{ name: effect.name + '#' + i, mul: part, desc: effect.desc, sourceName: effect.name }`. Parts copy the parent's `noStack` when the parent has it.
  - If the parent has `variableCount` and does not have `additive` or `stepValues`: a part with `counted: true` is repeated `count` times (count 0 emits none of those); a part without `counted` is emitted once regardless of count.
  - Additive collapse happens before `parts` expansion is even considered (`additive` and `parts` are not combined in v1).
- `computeBuildTotals` expands any remaining `mul.parts` the same way at the start, so a direct call with an unexpanded compound effect still works. Dedup key for `noStack` is `effect.name`. Compound parts of one parent share `noStack` but have different names, so two copies of the parent drop the second copy of each part.
- Checkbox identity stays `effect.sourceName || effect.name`. `enabledSpecialNames.has(...)` uses that key, and the checkbox label uses `I18N.effectName` of that key with the `#N` suffix stripped from the visible name only if `sourceName` is set. Implement the label as: display `sourceName` when present, otherwise `name`.
- Count dropdown labels: when `mul.additive`, option text is `'+' + n + '%'`; otherwise the existing numeric label. Default selected value stays `1` for a fresh slot, matching current behavior.

- [ ] **Step 1: Write the failing tests in `tests/build.test.mjs`**

Add these cases after the Glass Necklace block. They call the duplicated `computeBuildTotals` / `countedEntries` the same way the existing tests do.

```js
{
  const dual = { tier: 'baseline', bucket: 'damage', categories: ['sorcery', 'incantation'], value: 1.06 };
  const r = computeBuildTotals([{ name: 'Improved Sorceries and Incantations', mul: dual }]);
  test('dual category multiplies sorcery', r.categoryBaseline.sorcery, 1.06);
  test('dual category multiplies incantation', r.categoryBaseline.incantation, 1.06);
  test('dual category does not touch a damage axis', r.damageBaseline.universal, 1);
}
{
  const objectives = { name: 'Objectives', desc: 'd', mul: { tier: 'baseline', bucket: 'damage', axes: ['universal'], value: 1, variableCount: true, maxCount: 44, additive: true, stepPct: 0.01, noStack: true } };
  test('objectives count 0 emits nothing', countedEntries(objectives, 0).length, 0);
  test('objectives count 44 is 1.44 not 1.01^44',
    computeBuildTotals(countedEntries(objectives, 44)).damageBaseline.universal, 1.44);
  const stacked = [...countedEntries(objectives, 10), ...countedEntries(objectives, 10)];
  test('objectives noStack ignores the second relic',
    computeBuildTotals(stacked).damageBaseline.universal, 1.10);
}
{
  const church = { name: 'Church', desc: 'd', mul: { tier: 'baseline', variableCount: true, maxCount: 10, noStack: true, parts: [
    { counted: true, tier: 'baseline', bucket: 'resource', stat: 'maxHP', value: 1.03 },
    { counted: true, tier: 'baseline', bucket: 'negation', axes: ['universal'], value: 0.03 },
  ] } };
  const r = computeBuildTotals(countedEntries(church, 2));
  test('church count 2 max HP', r.resourceBaseline.maxHP, 1.03 * 1.03);
  test('church count 2 negation universal', r.negationBaseline.universal, (1 - 0.03) * (1 - 0.03));
  const twice = computeBuildTotals([...countedEntries(church, 1), ...countedEntries(church, 1)]);
  test('church noStack drops the second relic', twice.resourceBaseline.maxHP, 1.03);
}
{
  const melee = { tier: 'baseline', bucket: 'damage', axes: ['universal'], value: 1.05, noStack: true };
  const r = computeBuildTotals([
    { name: 'Improved Melee Attack Power', mul: melee },
    { name: 'Improved Melee Attack Power', mul: melee },
  ]);
  test('noStack melee applies once', r.damageBaseline.universal, 1.05);
  const stacks = { tier: 'baseline', bucket: 'damage', axes: ['universal'], value: 1.05 };
  const r2 = computeBuildTotals([
    { name: 'Improved Melee Attack Power', mul: stacks },
    { name: 'Improved Melee Attack Power', mul: stacks },
  ]);
  test('without noStack melee still stacks', r2.damageBaseline.universal, 1.05 * 1.05);
}
{
  const wylder = { name: '[Wylder] Art', desc: 'd', mul: { noStack: true, parts: [
    { tier: 'conditional', special: true, bucket: 'damage', axes: ['universal'], group: 'status', value: 1.2, condition: '40s after using ult' },
    { tier: 'conditional', special: true, bucket: 'negation', axes: ['universal'], group: 'status', value: -0.2, condition: '40s after using ult' },
    { tier: 'conditional', bucket: 'resource', stat: 'maxStamina', value: 1.2, condition: '40s after using ult' },
  ] } };
  const off = computeBuildTotals(countedEntries(wylder, 1));
  test('wylder untoggled does not change damage totals physical', off.damageTotals.physical, 1);
  const on = computeBuildTotals(countedEntries(wylder, 1), new Set(['[Wylder] Art']));
  test('wylder toggled damage', on.damageTotals.physical, 1.2);
  test('wylder toggled negation (more damage taken)', on.negationTotals.physical, 1 - (-0.2));
}
```

Confirm the negation convention against an existing test before relying on the expected `1.2`. Vanilla negation stores `0.10` for a 10% damage reduction and combines as `(1 - v)`. A curse that removes negation stores a negative `v`, so `-0.2` becomes a `1.2` remaining-damage factor. If an existing test shows a different convention, match that convention and adjust the assertion.

- [ ] **Step 2: Run and confirm failure**

Run: `node tests/build.test.mjs`
Expected: FAIL on the new assertions (dual category, additive, parts, noStack).

- [ ] **Step 3: Implement the four shapes in both copies of the engine**

Apply the same edits to `computeBuildTotals` and `countedEntries` in `index.html` and in `tests/build.test.mjs`. Update the three count-dropdown builders (`updateCountRowVisibility`, `setPanelFixedRelic` via `countOptions`, and `applyRestoredBuildPanel`) so an additive mul labels options `+N%`. `countOptions(max, chosen)` needs an extra `additive` argument, or a sibling helper; keep the numeric path as the default so existing callers stay valid.

Checkbox rendering (around the `enabledSpecials.has(c.name)` line) and the special-toggle handler must key off `c.sourceName || c.name`, and the visible label must be `I18N.effectName(c.sourceName || c.name)`.

- [ ] **Step 4: Run tests**

Run: `node tests/build.test.mjs && node tests/effect_multipliers.test.mjs && node tests/calc.test.mjs`
Expected: all pass, 0 failed. Vanilla fixtures must be unchanged.

- [ ] **Step 5: Commit**

```bash
git add index.html tests/build.test.mjs
git commit -m "feat: teach build totals categories, additive counts, compound parts, and noStack"
```

---

### Task 2: Daybreak data pipeline

**Files:**
- Create: `daybreak_effects.mjs`
- Create: `prepare_daybreak_data.mjs`
- Create: `tests/daybreak.test.mjs`
- Generate: `data/daybreak_data.json`, `data/daybreak_data.js`

**Interfaces:**
- Consumes: `data/relic_data.json`, `data/don_relic_data.json`, `data/fixed_relics.json`, and the Task 1 `mul` fields.
- Produces: `data/daybreak_data.json` with shape `{ regular, don, fixed }` and `data/daybreak_data.js` assigning the same object to `window.__DAYBREAK_DATA__`. `regular` matches `relic_data.json` (`wTotals`, `groups` with `groupWs` and per-effect `ws`). `don` matches `don_relic_data.json` (`wTotal`, `wCurseTotal`, `groups` with `groupW`, `curses`). `fixed` matches `fixed_relics.json`. Daybreak datasets omit `wTotalsPreDLC` and `wTotalPreDLC`; accessors in Task 3 never read them while Daybreak is active. Effects keep `id` types of the source pool (numbers in regular, strings in DON).

`prepare_daybreak_data.mjs` deep-clones the three vanilla JSON files, then applies the tables below in order: removals, rewrites, group moves, additions, curse additions, fixed-relic rewrites, `noStack` tagging. After mutation it recomputes `groupWs` / `groupW`, `wTotals`, `wTotal`, and `wCurseTotal`. `wTotals[t]` equals the vanilla total minus the tier-`t` weight of every removed regular effect plus the tier-`t` weight of every added regular effect. Same rule for DON `wTotal` and `wCurseTotal`. Groups are sorted by `groupName`; DON effects follow the existing base-name then `+N` order; Character Ability effects follow `CHAR_ORDER` from `prepare_don_data.mjs`.

**Removals**
- Every effect whose group is `Spell School` (compat 800), both pools.
- DON effects `6611300`, `6611301`, `6611302` (Improved Incantations). Regular pool has no separate Improved Sorceries group; do not invent one.
- Regular `7060200` (Night Invader).
- Regular `7060100` is rewritten in place to the Rise/Temple Daybreak effect below, not deleted. Its group name becomes `Max FP, Runes & Discovery per Rise / Temple`.

**Rewrites** (name, desc, mul; weights unchanged unless noted)

| id | pools | name | desc | mul |
|---|---|---|---|---|
| 6060300 | DON, and Regular if present | `Max HP and damage negation increased for each great enemy defeated at a Great Church or Blacksmith Village` | `+3% max HP, +3% damage negation per stack (max 10)` | `noStack`, `variableCount`, `maxCount: 10`, parts: maxHP `1.03` counted, negation universal `0.03` counted |
| 6060400 (DON) and 7060100 (Regular fixed/pool) | as present | `Max FP, runes, and item discovery increased for each Sorcerer's Rise and Temple unlocked` | `+18% max FP, +5.5% rune gain, +16 item discovery per stack (max 10)` | `noStack`, counted max 10, parts: maxFP `1.18`, runeGain `1.055`, flat `+16` template `{v} Item Discovery`, all counted |
| 6060500 | both if present | `Max stamina and poise increased for each great enemy defeated at a Fort or Ruin` | `+7.5% max stamina, +10% poise per stack (max 10)` | counted max 10, parts: maxStamina `1.075`, poiseDamageTaken `1/1.1`, both counted. `+10% poise` is modeled as `1/1.1` poise damage taken per stack, matching the Poise stat already in the engine |
| 6060600 | both if present | `Arcane and all resistances increased for each great enemy defeated at a Great Encampment or Marsh` | `+4 Arcane, +30 all resistances per stack (max 10)` | counted max 10, parts: flat pool arcane `+4`, flat `+30` template `{v} all status resistances`, both counted |
| 7060000 | Regular | `Attack power permanently increased for objectives felled` | `Additive attack power for objectives felled (max +35% Limveld / +44% Great Hollows)` | `additive`, `stepPct: 0.01`, `maxCount: 44`, `value: 1`, `variableCount`, `noStack`, universal damage |
| 6611200/1/2 | DON | `Improved Sorceries and Incantations` and the `+1` / `+2` names | `1.06×` / `1.1×` / `1.12× sorcery and incantation damage` | baseline damage, `categories: ['sorcery','incantation']`, those values. `hasCurse` stays false / true / true |
| 7332400 | both | unchanged name | `1.09× bow attack power` | existing mul, value `1.09` |
| 7082400 | both | unchanged name | `1.2× attack power with 3+ bows` | existing mul, value `1.2`, `noStack: true` |
| 7000900/1/2 | Regular | unchanged names | existing multiplier text plus `from all sources` | existing mul values unchanged |
| 6500500 | DON | unchanged name | `max FP up to +50% at 30 Necromancy stacks` | `variableCount`, `maxCount: 30`, `additive`, `stepPct: 0.5/30`, resource maxFP, `noStack` |
| 7360600 | Regular | `Changes compatible armament's sorcery to Glintblade Phalanx at start of expedition` | short desc of that spell | none |
| 7361200 | Regular | `... Rock Sling ...` | | none |
| 7370300 | Regular | `Changes compatible armament's incantation to Discus of Light at start of expedition` | | none |
| 7370600 | Regular | `... Flame Sling ...` | | none |
| 7370900 | Regular | `... Aspect of the Crucible: Horns ...` | | none |
| 7371500 | Regular | `... Swarm of Flies ...` | | none |

Regular copies of the four POI effects do not exist in the vanilla regular pool except `7060100`. Add the other three POI effects (`6060300`, `6060500`, `6060600`) to the Regular pool with `ws: [46, 40, 35]`, and add `6060400` to the DON pool only if the rewrite target is `7060100` on regular and `6060400` on DON. DON already has `6060300/400/500/600`; rewrite those four in place.

**Group moves**
- Every starting spell currently inside `Starting Armament Skill` (ids `736xxxx` and `737xxxx`) moves to a new group `Starting Armament Spell`. Starting weapon skills stay in `Starting Armament Skill`.

**Additions and peer weights**

Regular `ws` / DON `w`:

| effect | regular ws | DON w | hasCurse | group |
|---|---|---|---|---|
| Poise +4 / +5 (`7001003`, `7001004`) | — | 269 / 130 | true | Poise |
| Skill Cooldown +4 / +5 (`7000803`, `7000804`) | — | 269 / 130 | true | Character Skill Cooldown Reduction |
| Ultimate Art Charge +4 / +5 (`7000903`, `7000904`) | — | 269 / 130 | true | Ultimate Art Auto Charge |
| Crit stamina +2 (`6035101`) | — | 130 | true | Critical Hit Boosts Stamina Recovery Speed |
| Thrusting counter +2 (`6160001`) | — | 130 | true | HP Restoration upon Thrusting Counterattack |
| Reduced FP +1 / +2 (`6610701`, `6610702`) | — | 269 / 130 | true | Reduced FP Consumption |
| Continuous FP Recovery rollable (`7006502`) | — | 69 | false | Continuous FP Recovery (new group) |
| Stance-Breaking Two-Handing +1/+2 (`7006002`, `7006003`) | — | 269 / 130 | true | Attack Power |
| Stance-Breaking Two Armaments +1/+2 (`7006102`, `7006103`) | — | 269 / 130 | true | Attack Power |
| Taking attacks +1/+2 (`7032201`, `7032202`) | — | 269 / 130 | true | Attack Power |
| Initial Standard Attack +1/+2 (`7040001`, `7040002`) | — | 269 / 130 | true | Attack Power |
| Damage Negation at Low HP +1/+2 (`7012301`, `7012302`) | — | 269 / 130 | true | Improved Damage Negation at Low HP |
| Improved Perfuming Arts +0 | `[46, 40, 35]` | 28 | false | Improved Perfuming Arts |
| 4 new weapon HP / FP / +9% attack / 3+ / Dormant Power ids from the spec | `[9,9,9]` except Dormant `[4,4,4]` | 10 except Dormant 31 | false | matching existing groups |
| 5 new starting spells | `[20,20,20]` | — | — | Starting Armament Spell |
| 24 new character abilities, ids in the spec table | — | 160 | false | Character Ability |

Display names are the spec's exact strings. Mul values:

- Poise +4/+5: baseline resource `poiseDamageTaken` `0.75` / `0.70`.
- Cooldown +4/+5: baseline resource `cooldown` `0.85` / `0.825`.
- Ultimate +4/+5: baseline resource `ultimateCharge` `1.15` / `1.175`.
- Reduced FP +1/+2: baseline resource `fpConsumption` `0.87` / `0.84`.
- Taking attacks +1/+2: conditional special, universal damage, `1.175` / `1.2`, same condition text as the vanilla effect, `noStack`.
- Initial Standard +1/+2: conditional, physical, hitType, `1.175` / `1.2`, condition `First light attack only`.
- Low HP negation +1/+2: conditional special, negation universal, `0.20` / `0.24`, condition `While HP is below 40%`.
- New weapon +9%: conditional, physical, group weapon, value `1.09`, condition `<Weapon> hits only` using `Light Greatsword`, `Great Katana`, `Backhand Blade`.
- New 3+ and vanilla `3+ [Weapon] Equipped`: keep the effect's existing value in vanilla data, set value `1.2` only on the four new ones and on `3+ Bows`, and set `noStack: true` on every `3+ ... Equipped` effect in the Daybreak regular and DON pools.
- Perfuming Arts +0/+1: conditional, `axes: ['universal']`, group weapon, value `1.05` / `1.1`, condition `Perfume bottle attacks only`. Apply this mul to DON `6043100` as well, and add the +0 effect to both pools. +0 has no vanilla id in the pools; use id `7043100` only if that id already exists in game XML as the +0 effect, otherwise use the text id from `AttachEffectName.fmg.xml` (`8400000` is a guaranteed-relic text id, not a pool id). The builder looks up the pool id in `data/AttachEffectParam.csv` / name XML before generating; if no pool id exists, stop and record the id actually used in the commit message. Do not invent an id that collides with an existing pool effect.
- Character abilities that the spec classifies: use the spec's values, conditions, `special`, `variableCount`, and `noStack`. Multi-stack character buffs whose CSV line does not say "additive" stack multiplicatively (`1.03` per stack), matching Night of Dregs. Duchess uses `stepValues` derived from the CSV totals `1.09 / 1.23 / 1.48`: `[1.09, 1.23/1.09, 1.48/1.23]`, `maxCount: 3`. Ironeye is a compound: cooldown `1.5` always, damage `1.03` counted max 10. Wylder Art is the three-part compound from Task 1's test, with the spec's full name. Executor ability is a compound: special universal damage `1.05`, plus flat `-80` all status resistances. Recluse cocktail is baseline `fpConsumption: 1.5`. Abilities the spec leaves in Other Effects have a desc and no mul.
- Stance-breaking, HP/FP restoration, Continuous FP, crit stamina, thrusting counter, Dormant Power, starting spells: desc only.

**Curses** — append these six to `don.curses`, weight `100` each, then `wCurseTotal = curses.length * 100`:

| id | name | desc | mul |
|---|---|---|---|
| 6850600 | Increased Stamina Consumption of Attacks | +13% stamina consumption of weapons | none |
| 6851500 | Max HP Reduces Attack Power | −8.5% attack power at max HP | special, damage universal, value `0.915`, condition `While at max HP` |
| 6851000 | Max HP Reduces Damage Negation | +10% damage taken at max HP | special, negation universal, value `-0.10`, condition `While at max HP` |
| 6851010 | Impaired Negation When Below Max HP | +10% damage taken when below 85% of max HP | special, negation universal, value `-0.10`, condition `While below 85% HP` |
| 6851701 | Near Death Reduces Attack Power | −30% attack power for 60s after being revived from near death | special, damage universal, value `0.70`, condition `60s after revival from near death` |
| 6851100 | Madness Buildup for Flask Usages | 6 madness buildup every 0.1s while drinking flask | none |

**Fixed relics**
- For each effect on each relic, if a Daybreak rewrite exists for that effect id, or for the same display name, copy the Daybreak name, desc, and mul.
- `7060100` on relics 2021, 1430, 1730 becomes the Rise/Temple rewrite.
- Relic 2070 effect `7006500` becomes name `Continuous FP Recovery +2`, desc `+1 FP every 1s`.
- On relics 2070 and 2071, muls for `Improved Melee Attack Power` and `Improved Skill Attack Power` get `noStack: true`.
- `Taking attacks improves attack power` (including relic id `100000`) gets `noStack: true` in the Daybreak fixed dataset only.

- [ ] **Step 1: Write `tests/daybreak.test.mjs` against the generated JSON**

The test reads `data/daybreak_data.json`. Until the generator exists this fails because the file is missing.

Assertions:
- No group named `Spell School` in `regular` or `don`.
- `regular` has group `Starting Armament Spell` and that group contains `7360700` and the six renamed spell ids. `Starting Armament Skill` contains no id starting with `736` or `737`.
- `don.groups` contains `Poise +5` and `Character Skill Cooldown Reduction +5`.
- `don.curses.length === 30` and `don.wCurseTotal === 3000`.
- Both pools contain the four Daybreak POI names from the rewrite table.
- DON contains `Improved Sorceries and Incantations +2` with `mul.categories` equal to `['sorcery','incantation']` and value `1.12`, and does not contain `Improved Incantations +2`.
- Regular `7060000` has `mul.additive === true` and `maxCount === 44`. Regular has no effect named `Attack power increased for each Night Invader defeated`.
- `fixed` relic 2070 and 2071 each have `noStack` on Melee and Skill attack power. Relic 2070's FP effect name is `Continuous FP Recovery +2`.
- Every group weight equals the sum of its effects' weights, and `wTotals` / `wTotal` / `wCurseTotal` equal the sums defined above.
- `data/daybreak_data.js` evaluates in a `vm` sandbox to an object deep-equal to the JSON.

- [ ] **Step 2: Run and confirm failure**

Run: `node tests/daybreak.test.mjs`
Expected: FAIL, file not found or assertions fail.

- [ ] **Step 3: Write `daybreak_effects.mjs` and `prepare_daybreak_data.mjs`, then generate**

Run: `node prepare_daybreak_data.mjs`
Expected: writes both output files and prints regular/DON effect counts.

- [ ] **Step 4: Run tests**

Run: `node tests/daybreak.test.mjs && node tests/locales.test.mjs && node tests/calc.test.mjs`
Expected: PASS. Locales and calc still read only vanilla files.

- [ ] **Step 5: Commit**

```bash
git add daybreak_effects.mjs prepare_daybreak_data.mjs tests/daybreak.test.mjs data/daybreak_data.json data/daybreak_data.js
git commit -m "feat: generate Daybreak relic pools from vanilla data"
```

---

### Task 3: Three-way toggle, lazy load, accessors, share links, locales

**Files:**
- Modify: `index.html` (toggle markup around line 175, `preDLC` state, every `DATA` / `DON_DATA` / `FIXED_RELICS` / `preDLC` read listed by grep, data note, methodology details, share encode/decode, startup IIFE)
- Modify: `locales/jp.js`, `locales/kr.js`
- Modify: `tests/daybreak.test.mjs` (UI contract checks that can run without a browser: the generated bundle, and string presence in `index.html` / locales)
- Modify: `README.md` (third toggle position, regenerate command, new test file)

**Interfaces:**
- Consumes: `window.__DAYBREAK_DATA__` from Task 2; engine shapes from Task 1.
- Produces: `dataVersion` is `'all' | 'pre' | 'daybreak'`. Accessors:
  - `currentRegularData()`, `currentDonData()`, `currentFixedRelics()` return the Daybreak object when `dataVersion === 'daybreak'`, else the vanilla constant.
  - `preDLC` is replaced by `dataVersion === 'pre'` at every current read. Daybreak never applies the Pre-DLC filter.
  - `ensureDaybreakData()` returns a Promise. Resolves when `window.__DAYBREAK_DATA__` exists. Injects `<script src="data/daybreak_data.js">` once. Rejects on script error.
  - `activeW()` / `activeWs()` read `wTotal` / `wTotals` from the current dataset. They do not look at Pre-DLC totals while Daybreak is active.

Markup: add `<button class="mode-btn" data-dlc="daybreak" data-i18n="dlc_daybreak">MMV/Daybreak</button>` beside the existing two.

Behavior:
- Clicking a version button sets `dataVersion`, updates the active class, and rebuilds the current tab the same way the Pre-DLC click handler does today, including carrying surviving guaranteed relics. Daybreak keeps all 84 relics.
- If the click is `daybreak` and the script fails, keep the previous `dataVersion`, restore the previous active button, and set `#data-note` to the translated `daybreak_load_error`.
- `updateDataNote()` in Daybreak mode appends the translated `data_note_daybreak`: ` MMV/Daybreak (v2.1.9): roll probabilities use approximate weights (WIP).`
- `buildShareURL()` sets `dlc=pre` or `dlc=daybreak`; `all` omits `dlc`.
- Startup: if `location.search` has `dlc=daybreak`, `await ensureDaybreakData()` before `restoreFromURL()`. If that load fails, fall back to `all` and show the load error.
- A `?dlc=daybreak` link whose pool ids exist only in Daybreak must restore after the load. Unknown ids are skipped, same as today.
- Methodology: add a short section with heading key `meth_h3_daybreak` and body key `meth_daybreak_p1` stating version 2.1.9, link `https://www.nexusmods.com/eldenringnightreign/mods/578`, approximate weights, Spell Schools removed, exact tables and new premades deferred.
- Locale strings (translate equivalently in jp and kr):
  - `dlc_daybreak`: `MMV/Daybreak`
  - `data_note_daybreak`: the English sentence above
  - `daybreak_load_error`: `Could not load MMV/Daybreak data.`
  - `meth_h3_daybreak`, `meth_daybreak_p1`

- [ ] **Step 1: Extend `tests/daybreak.test.mjs`**

```js
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
check('toggle has daybreak button', html.includes('data-dlc="daybreak"'));
check('share writes dlc=daybreak', html.includes("dlc', 'daybreak'") || html.includes('dlc=daybreak') || html.includes("set('dlc', 'daybreak')"));
check('loader uses script injection', html.includes('data/daybreak_data.js'));
for (const file of ['jp.js', 'kr.js']) {
  const loc = loadLocale(file); // same vm helper style as tests/locales.test.mjs
  for (const k of ['dlc_daybreak', 'data_note_daybreak', 'daybreak_load_error', 'meth_h3_daybreak', 'meth_daybreak_p1']) {
    check(`${file} ui.${k}`, !!loc.ui[k]);
  }
}
```

- [ ] **Step 2: Run and confirm failure**

Run: `node tests/daybreak.test.mjs`
Expected: FAIL on the new UI checks.

- [ ] **Step 3: Implement the toggle, accessors, loader, share links, note, methodology, and locales**

Replace direct dataset reads. Grep `index.html` for `DON_DATA`, `FIXED_RELICS`, `preDLC`, and `DATA` after the edit; remaining hits should be the three constant declarations, the accessor bodies, and nothing in probability, curse, or build code.

- [ ] **Step 4: Run the full suite and a manual file:// check**

Run: `node tests/daybreak.test.mjs && node tests/build.test.mjs && node tests/calc.test.mjs && node tests/effect_multipliers.test.mjs && node tests/fixed_relics.test.mjs && node tests/locales.test.mjs`
Expected: all pass.

Then open `index.html` via `file://`, switch to MMV/Daybreak, confirm Spell School is gone, `Poise +5` appears in Deep of Night, and the data note shows the WIP sentence. Switch back to All Effects and confirm Spell School returns.

- [ ] **Step 5: Update README and commit**

README: document the third toggle, `node prepare_daybreak_data.mjs`, and `node tests/daybreak.test.mjs`. Do not claim exact Daybreak weights.

```bash
git add index.html locales/jp.js locales/kr.js tests/daybreak.test.mjs README.md
git commit -m "feat: add MMV/Daybreak toggle across all calculator tabs"
```

---

## Self-review notes

- Spec coverage: toggle and all three tabs (Task 3), effect rewrites and additions (Task 2), Spell School removal (Task 2), starting-spell split (Task 2), guaranteed-relic updates and Balancer `noStack` (Task 2), engine extensions (Task 1), WIP note and methodology (Task 3), locales for UI only (Task 3), share links (Task 3). Deferred items stay out of the tasks.
- Perfuming Arts pool id is the one value the spec did not pin. Task 2 requires a lookup and forbids a colliding invented id.
- Duchess `stepValues` ratios are pinned here so the implementer does not re-derive them differently.
- Poise on the Fort/Ruin effect is pinned to `1/1.1` per stack.
