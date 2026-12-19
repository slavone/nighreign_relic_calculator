# MMV / Daybreak Mode (v1) — Design Spec

## Intent

[Daybreak](https://www.nexusmods.com/eldenringnightreign/mods/578) (formerly More Map Variations / MMV, current version 2.1.9) significantly overhauls Elden Ring Nightreign's relic system: it adds ~55+ new rollable effects (new SOTE/DS3 weapon classes, starting spells, Deep `+4/+5` and `+1/+2` tiers, ~25 new Nightfarer character abilities), adds 6 new Deep curses, reworks and merges major vanilla effects (POI boss stacking, Evergaol/Invader, Sorceries/Incantations, Bows, Perfuming Arts, Ultimate Art Charge), removes Spell School effects from the rollable pool, and stops Balancer relics from stacking.

Today the calculator's version toggle only switches between **All Effects** (v1.03.2 + DLC) and **Pre-DLC** (a strict subset). Players running Daybreak cannot see the mod's new effects, updated numbers, or removed Spell Schools in any of the three tabs (**Exact Effects**, **Multiple Choice**, **Effect Multipliers**).

This v1 feature adds **MMV/Daybreak** as a third option on that toggle, working across all three tabs, focused on accurate effect lists, updated descriptions, and rich **Effect Multipliers** math — while deferring exact `regulation.bin` loot-table weight extraction and new Daybreak premade/shop relics to a clean v2 upgrade.

## Goals

- Replace the 2-way `All Effects` / `Pre-DLC` toggle with a 3-way toggle: **All Effects** / **Pre-DLC** / **MMV/Daybreak**.
- Support **MMV/Daybreak** across all three calculator tabs (`Exact Effects`, `Multiple Choice`, `Effect Multipliers`), share links (`?dlc=daybreak`), and locales (`en`, `jp`, `kr`).
- Update reworked/buffed vanilla effects and add all new rollable effects and 6 new Deep curses from the two Daybreak relic CSVs (`MMV Relics - Sheet1.csv` and `MMV Relics - Copy of Sheet1.csv`, Daybreak 2.1.9).
- Remove Spell School effects completely under `MMV/Daybreak` (from Regular pool, DON pool, and Effect Multipliers).
- Separate Starting Armament Spells from Starting Armament Skills into their own compatibility group under `MMV/Daybreak` (matching Daybreak 2.1.8 Hotfix-1+).
- Keep existing vanilla/DLC guaranteed relics under `MMV/Daybreak`, automatically updating any effects whose Daybreak behavior changed and preventing `The Will of the Balancers` + `The Will of Balance` from stacking with each other.
- Extend the `Effect Multipliers` engine (`computeBuildTotals` + UI) to support Daybreak's new mechanics:
  - Dual-category spell multipliers (`Improved Sorceries and Incantations`).
  - Additive percentage scaling (`Attack power permanently increased for objectives felled`, `+0%..+44%`).
  - Multi-stat compound effects (the 4 reworked POI effects and multi-stat character abilities).
  - Non-stacking deduplication (`noStack: true`, e.g. Balancer effects and `Stacking: No` Daybreak effects).
  - Combat-numeric character abilities as `special` checkboxes or counted buffs (utilitarian abilities stay in `Other Effects` with full descriptions).
- Show a clear, visible disclaimer when `MMV/Daybreak` is active that roll probabilities in v1 use approximate peer-based weights (WIP) until `regulation.bin` loot tables are extracted.

## Non-goals (v1 — deferred to v2)

- **Exact loot-table weights from `regulation.bin`**: unpacking Oodle Kraken (`KRAK`) param files (`AttachEffectTableParam`, `AttachEffectParam`) is deferred to v2.
- **Specialized Daybreak gamba lots** (Jar Merchant / Signboard Melee, Caster, Utility, Daybreak-Unique weighted lots): deferred to v2.
- **New Daybreak premade/shop relics** (`EquipParamAntique` — `Erdtree Amber`, `Virtuous Thief's Key`, `Hollows Crystal Shard`, `Grease-Laden Syrup`, `Smithscript Stone`, `Beast Tablet`, new Collector Signboard shop relics, and Deep guaranteed-relic dropdowns): deferred to v2. Premade-only effects from the CSV are not added to free-form dropdowns in v1.
- **Weapon passives & legendary weapon passives** listed at the bottom of `Sheet1.csv`: out of scope for a relic calculator.
- **Legacy MMV (2.1.8.4)**: only latest Daybreak 2.1.9 is modeled.
- **Translating new Daybreak-only effect names/descriptions to JP/KR**: Daybreak only ships `msg/engus/`. New Daybreak effect names and descriptions fall back to English in JP/KR locales in v1; only the new UI strings (toggle button label, WIP disclaimer, methodology note) are translated into JP/KR.

## Anti-goals

- Modifying vanilla `All Effects` or `Pre-DLC` data, probabilities, weights, or existing test assertions.
- Hand-editing generated JSON/JS data files instead of generating them through a reproducible `node` prepare script.
- Bloating `index.html` by duplicating the full dataset inline.
- Breaking `file://` local usage (all external JS loading must use `<script>` injection, never `fetch()`).

## Constraints

- `index.html` must continue to work both when served over HTTP (GitHub Pages) and when opened directly via `file://`.
- Existing unit tests (`tests/calc.test.mjs`, `tests/build.test.mjs`, `tests/effect_multipliers.test.mjs`, `tests/fixed_relics.test.mjs`, `tests/locales.test.mjs`) must keep passing.
- `index.html` keeps its pure `computeBuildTotals` engine in sync with `tests/build.test.mjs`.

## Approaches

We considered three ways to package and load Daybreak data:

1. **Separate pre-built bundle `data/daybreak_data.js` loaded lazily via `<script>` (Picked)**
   - A dedicated `daybreak_effects.mjs` + `prepare_daybreak_data.mjs` pipeline reads the already-generated vanilla `data/relic_data.json`, `data/don_relic_data.json`, and `data/fixed_relics.json`, applies all Daybreak transformations, and writes `data/daybreak_data.json` + `data/daybreak_data.js` (`window.__DAYBREAK_DATA__ = { regular, don, fixed }`).
   - `index.html` loads `data/daybreak_data.js` on demand via `<script>` injection (identical to `locales/jp.js` and `locales/kr.js`), caching it after first load.
   - *Trade-offs:* Zero size increase to `index.html` (already ~305 KB); complete isolation from vanilla data; works on both `http://` and `file://`; v2 swaps only `prepare_daybreak_data.mjs` to ingest real `regulation.bin` CSVs without changing `index.html`'s loading or data-access architecture. Minor downside: copying `index.html` alone without `data/daybreak_data.js` won't load Daybreak (same as `locales/*.js` today), and the first toggle click is async.

2. **Separate pre-built datasets embedded inline in `index.html`**
   - Same generator pipeline, but embeds `DAYBREAK_DATA`, `DAYBREAK_DON_DATA`, `DAYBREAK_FIXED_RELICS` directly inside `index.html`.
   - *Trade-offs:* Fully self-contained single HTML file and synchronous toggle, but nearly doubles `index.html` (~305 KB → ~550–600 KB) by duplicating all unchanged vanilla effects for every visitor.

3. **Compact runtime diff/patch embedded inline in `index.html`**
   - Embeds only a ~30 KB delta object and constructs the Daybreak datasets in memory on first switch.
   - *Trade-offs:* Keeps `index.html` self-contained and small, but adds runtime patching complexity and becomes awkward in v2 when real `regulation.bin` weights can differ across every vanilla effect and specialized gamba tables exist.

**Decision:** Picked **Approach 1** for consistency with the repo's existing `locales/*.js` `<script>` pattern, zero bloat to `index.html`, and a frictionless v2 migration path.

## Detailed Design

### 1. Version State, Toggle UI & Lazy Loading

- Replace `let preDLC = false` with `let dataVersion = 'all'` (`'all' | 'pre' | 'daybreak'`).
- Toggle buttons in `index.html`:
  - `data-dlc="all"` (`All Effects`)
  - `data-dlc="pre"` (`Pre-DLC`)
  - `data-dlc="daybreak"` (`MMV/Daybreak`)
- URL share parameter:
  - `'all'`: omit `dlc` param (existing behavior).
  - `'pre'`: `?dlc=pre` (existing behavior).
  - `'daybreak'`: `?dlc=daybreak`.
  - When restoring a share link containing `?dlc=daybreak`, `restoreFromURL()` awaits `ensureDaybreakData()` before restoring selections/slots/build panels so effect IDs and curse IDs resolve against Daybreak's dataset.
- Lazy loader `ensureDaybreakData()`:
  - If `window.__DAYBREAK_DATA__` is already loaded, resolves immediately.
  - Otherwise injects `<script src="data/daybreak_data.js">` (reusing an in-flight promise if clicked twice).
  - If loading fails (e.g., offline single-file copy missing `data/daybreak_data.js`), keeps the previous `dataVersion`, keeps the old toggle button active, and shows a brief inline error message in `#data-note`.
- Data accessors replace all direct `DATA` / `DON_DATA` / `FIXED_RELICS` reads:
  - `currentRegularData()` → `dataVersion === 'daybreak' ? DAYBREAK.regular : DATA`
  - `currentDonData()` → `dataVersion === 'daybreak' ? DAYBREAK.don : DON_DATA`
  - `currentFixedRelics()` → `dataVersion === 'daybreak' ? DAYBREAK.fixed : FIXED_RELICS`
  - `activeGroups()`, `activeW()`, `activeWs()`, `activeBuildGroups(pool)`, `activeFixedRelics()`, and all `curses` lookups (in `v1`, `v2`, `v3`, and share-link encode/decode) read through these accessors. Note that `nCurses = currentDonData().curses.length` already dynamically handles 24 (vanilla) vs 30 (Daybreak).
- Switching to/from `daybreak` rebuilds the active tab's UI just like toggling `Pre-DLC` does today (resetting `v1` slots, rebuilding `v2` pool + curse checkboxes, rebuilding `v3` panels while carrying over surviving guaranteed relics).
- **WIP Probability Notice & Methodology:**
  - When `dataVersion === 'daybreak'`, `#data-note` displays a clear Daybreak notice (with an external link to the Nexus Mods page if helpful, or plain text + link in Methodology): *"MMV/Daybreak (v2.1.9) mode: roll probabilities use approximate vanilla-peer weights (WIP) until mod loot tables are extracted."*
  - Add a short `MMV/Daybreak` subsection inside `<details id="methodology">` noting mod version (Daybreak 2.1.9, link to Nexus #578), that v1 weights are peer-approximated, Spell Schools are removed, and exact `regulation.bin` tables + new premades are planned for v2.

### 2. Data Pipeline (`daybreak_effects.mjs` + `prepare_daybreak_data.mjs`)

Vanilla scripts (`prepare_data.mjs`, `prepare_don_data.mjs`, `prepare_fixed_relics.mjs`) remain untouched.

New files:
- `daybreak_effects.mjs`: declarative definitions for Daybreak v1:
  - Removals, reworks/renames, pool additions (Regular / DON / Both), new curses, group moves/renames, peer-weight references, descriptions, and `mul` classifications.
- `prepare_daybreak_data.mjs`: reads `data/relic_data.json`, `data/don_relic_data.json`, `data/fixed_relics.json` + `daybreak_effects.mjs`, applies transformations deterministically, recomputes all group weights (`groupWs` / `groupW`) and pool totals (`wTotals` / `wTotal` / `wCurseTotal`), sorts groups alphabetically and effects within groups using the same conventions (`CHAR_ORDER` for `Character Ability`, base name + tier number for DON), and writes:
  - `data/daybreak_data.json` (pretty-printed, for tests and inspection)
  - `data/daybreak_data.js` (`window.__DAYBREAK_DATA__ = ...;` minified single-line JS bundle for `<script>` loading)

#### 2.1 Removals
- **Spell School group** (all 14 `Improved [spell school]` effects, compat `800`): removed completely from both Regular and DON pools (therefore unavailable in `v1`, `v2`, and `v3`).
- **Replaced/merged vanilla IDs:**
  - Regular `7060000` (Evergaol) & `7060200` (Night Invader) → merged into single Regular effect `7060000` (`Attack power permanently increased for objectives felled`).
  - DON `6611200/1/2` (`Improved Sorceries +0/+1/+2`) & `6611300/1/2` (`Improved Incantations +0/+1/+2`) → merged into 3 effects `6611200`, `6611201`, `6611202` (`Improved Sorceries and Incantations`, `+1`, `+2`; `+1/+2` cursed).
  - Regular `7060100` (Rise FP) and DON `6060300` / `6060400` / `6060500` / `6060600` (old POI effects) → replaced by the 4 reworked POI effects (`6060300`, `6060400`, `6060500`, `6060600`) present in **Both** Regular and DON (note: in Regular fixed relics, `7060100` maps to the reworked Rise/Temple effect).

#### 2.2 Reworked & Buffed Existing Effects
| ID(s) | Pool | Name / Change | Description / Numbers |
|---|---|---|---|
| `6060300` | Both | `Max HP and damage negation increased for each great enemy defeated at a Great Church or Blacksmith Village` | `+3% max HP, +3% damage negation per stack (max 10)` (`Stacking: No`) |
| `6060400` (also `7060100` on fixed relics) | Both | `Max FP, runes, and item discovery increased for each Sorcerer's Rise and Temple unlocked` | `+18% max FP, +5.5% rune gain, +16 item discovery per stack (max 10)` (`Stacking: No`) |
| `6060500` | Both | `Max stamina and poise increased for each great enemy defeated at a Fort or Ruin` | `+7.5% max stamina, +10% poise per stack (max 10)` (`Stacking: No`) |
| `6060600` | Both | `Arcane and all resistances increased for each great enemy defeated at a Great Encampment or Marsh` | `+4 Arcane, +30 all resistances per stack (max 10)` (`Stacking: No`) |
| `7060000` | Regular | `Attack power permanently increased for objectives felled` | `+2% Evergaol (max 3), +3% Invader (max 2), +4% Rise/Temple (max 2), +5% Mimic (max 1), +1%/2% POI boss (max 10/5 Limveld/GH), +5% Tower floor (max 3); additive up to +35%/+44%` (`Stacking: No`) |
| `6611200/1/2` | Deep | `Improved Sorceries and Incantations` / `+1` / `+2` | `1.06×` / `1.1×` / `1.12×` sorcery & incantation damage (`+1/+2` cursed, `Stacking: Yes`) |
| `7332400` | Both | `Improved Bow Attack Power` | Buffed `1.06×` → `1.09×` bow attack power |
| `7082400` | Both | `Improved Attack Power with 3+ Bows Equipped` | Buffed `1.1×` → `1.2×` attack power with 3+ bows (`Stacking: No`) |
| `8400000` / `6043100` | `+0` Both, `+1` Deep | `Improved Perfuming Arts` / `Improved Perfuming Arts +1` | Also gives `+5%` / `+10%` attack power for perfume bottle weapons (both non-cursed per Sheet1, `Stacking: Yes`) |
| `7000900/1/2` | Regular | `Ultimate Art Auto Charge +1/+2/+3` | Updated description: affects ult gain **from all sources** (`1.05× / 1.075× / 1.1×`) |
| `6500500` | Deep | `[Revenant] Increased Max FP upon Ability Activation` | Updated description: permanently increases max FP on Necromancy activation (max +50% at 30 stacks) |
| `7360600`, `7361200`, `7370300`, `7370600`, `7370900`, `7371500` | Regular | Renamed starting spells | Exact 1-to-1 replacements: `7360600` → `Changes compatible armament's sorcery to Glintblade Phalanx at start of expedition`, `7361200` → `... to Rock Sling ...`, `7370300` → `Changes compatible armament's incantation to Discus of Light at start of expedition`, `7370600` → `... to Flame Sling ...`, `7370900` → `... to Aspect of the Crucible: Horns ...`, `7371500` → `... to Swarm of Flies ...` |

#### 2.3 Group Structure Changes
- **Starting Armament Spells split out of `Starting Armament Skill`:**
  - All starting sorcery/incantation overrides (unchanged vanilla DLC ones: `7360900` Carian Greatsword, `7361300` Magma Shot, `7362100` Briars of Punishment, `7370400` Lightning Spear; renamed ones: `7360600`, `7361200`, `7370300`, `7370600`, `7370900`, `7371500`; and brand-new ones: `7360700` Scholar's Armament, `7360800` Carian Boon, `7370901` Lightning Stake, `7371600` Order's Blade, `7371700` Erdtree Boon) move into a new group **`Starting Armament Spell`**, separate from `Starting Armament Skill`.
- **Reworked POI groups:** each of the 4 reworked POI effects gets its own clean group name in both Regular and DON:
  - `Max HP & Negation per Great Church / Blacksmith Boss`
  - `Max FP, Runes & Discovery per Rise / Temple`
  - `Max Stamina & Poise per Fort / Ruin Boss`
  - `Arcane & Resistances per Encampment / Marsh Boss`

#### 2.4 New Rollable Effects & Curses Added
All sourced from `MMV Relics - Copy of Sheet1.csv` and `MMV Relics - Sheet1.csv`:
- **New Deep `+N` / Regen / Offensive / Defensive tiers (all Deep):**
  - `7001003/4`: `Poise +4` / `+5` (`−25%` / `−30%` poise damage taken, cursed, group `Poise`)
  - `7000803/4`: `Character Skill Cooldown Reduction +4` / `+5` (`0.85×` / `0.825×` skill cooldown, cursed, group `Character Skill Cooldown Reduction`)
  - `7000903/4`: `Ultimate Art Charge +4` / `+5` (`1.15×` / `1.175×` ult gain from all sources, cursed, group `Ultimate Art Auto Charge`)
  - `6035101`: `Critical Hit Boosts Stamina Recovery Speed +2` (`+20 stamina regen for 15s after crit`, cursed, `Different tiers only`, group `Critical Hit Boosts Stamina Recovery Speed`)
  - `6160001`: `HP Restoration upon Thrusting Counterattack +2` (`Heal 4% of max HP on thrusting counter`, cursed, `Different tiers only`, group `HP Restoration upon Thrusting Counterattack`)
  - `6610701/2`: `Reduced FP Consumption +1` / `+2` (`0.87×` / `0.84×` FP consumption, cursed, group `Reduced FP Consumption`)
  - `7006502`: `Continuous FP Recovery` (`+1 FP every 2.5s`, non-cursed, group `Continuous FP Recovery`)
  - `7006002/3`: `Improved Stance-Breaking when Two-Handing +1` / `+2` (`+15%` / `+17.5%` stance damage when two-handing, cursed, group `Attack Power`)
  - `7006102/3`: `Improved Stance-Breaking when Wielding Two Armaments +1` / `+2` (`+15%` / `+17.5%` stance damage when powerstancing, cursed, group `Attack Power`)
  - `7032201/2`: `Taking attacks improves attack power +1` / `+2` (`1.175×` / `1.2×` attack power for 10s after taking damage, cursed, `Different tiers only`, group `Attack Power`)
  - `7040001/2`: `Improved Initial Standard Attack +1` / `+2` (`1.175×` / `1.2×` attack power for initial standard attacks, cursed, group `Attack Power`)
  - `7012301/2`: `Improved Damage Negation at Low HP +1` / `+2` (`−20%` / `−24%` damage taken when below 40% HP, cursed, group `Improved Damage Negation at Low HP`)
- **4 New Weapon Classes (all `Both` Regular & Deep, non-cursed):**
  - `HP Restoration on Attack (by Weapon Type)`: `7342500` Light Greatsword, `7342600` Great Katana, `7342700` Backhand Blade, `7342800` Perfume Bottle (`Restore 15 HP on hit`, `Stacking: No`)
  - `FP Restoration on Attack (by Weapon Type)`: `7352500` Light Greatsword, `7352600` Great Katana, `7352700` Backhand Blade, `7352800` Perfume Bottle (`Restore 2 FP on hit`, `Stacking: No`)
  - `Attack Power` (weapon attack +9%, `Stacking: Yes`): `7332500` Light Greatsword, `7332600` Great Katana, `7332700` Backhand Blade (Perfume Bottle weapon attack is covered by `Improved Perfuming Arts +0/+1`)
  - `Attack Power` (3+ equipped +20%, `Stacking: No`): `7083000` Light Greatswords, `7083100` Great Katanas, `7083200` Backhand Blades, `7083300` Perfume Bottles
  - `Dormant Power - Weapon Discovery`: `6633300` Light Greatswords, `6633400` Great Katanas, `6633500` Backhand Blades, `6633600` Perfume Bottles
- **5 New Starting Spells (Regular, non-cursed, group `Starting Armament Spell`):**
  - `7360700`: `Changes compatible armament's sorcery to Scholar's Armament at start of expedition`
  - `7360800`: `Changes compatible armament's sorcery to Carian Boon at start of expedition`
  - `7370901`: `Changes compatible armament's incantation to Lightning Stake at start of expedition`
  - `7371600`: `Changes compatible armament's incantation to Order's Blade at start of expedition`
  - `7371700`: `Changes compatible armament's incantation to Erdtree Boon at start of expedition`
- **24 New Nightfarer Character Abilities (all Deep, non-cursed, `Stacking: No`, group `Character Ability`)** (plus 1 buffed existing Revenant ability `6500500` listed in §2.2, making 25 character entries total in the CSV):

| ID | Name | Description |
|---|---|---|
| `7033300` | `[Wylder] Impaired damage negation, improved attack power & stamina after Art activation` | `+20% attack power, +20% max stamina, +20% damage taken for 40s after using ult` |
| `7033500` | `[Wylder] Improved attack power when Character Skill is activated` | `+10% attack power for 10s (stacking) after using grapple` |
| `7032500` | `[Wylder] Improved attack power when ability is activated` | `+50% attack power for 20s after triggering Sixth Sense` |
| `7011400` | `[Guardian] Damage negation for allies improved when using Ultimate Art` | `-90% damage taken (1 hit) for 60s for nearby allies, -20% damage taken for 30s for self when using ult` |
| `7011100` | `[Guardian] Restores allies' HP when Character Skill is used` | `Heal nearby allies for 15% of max HP when using whirlwind` |
| `7011300` | `[Guardian] Become the target of enemy aggression when ability is activated` | `+600 targeting priority while holding Steel Guard` |
| `7280100` | `[Ironeye] Defeating enemies permanently ups item discovery for self and allies` | `+1 item discovery for self and allies per enemy killed (max 100)` |
| `7037200` | `[Ironeye] Increased Character Skill cooldown; melee attack power increases over time but resets on taking damage` | `+50% character skill cooldown, attack power increases by 3% every 10s (max 10 stacks) but resets on taking damage` |
| `7033000` | `[Duchess] Art duration extended but only affects self; successive attacks boost attack power during Art` | `Ult duration increased to 25s but only affects self, successive attacks increase attack power by 9%/23%/48% during ult` |
| `7033100` | `[Duchess] Character Skill increases enemies' vulnerability to stance breaking` | `Restage increases stance damage taken by affected enemies by 30% for 6s` |
| `7031500` | `[Raider] Character Skill damage up, damage negation impaired during use` | `+50%/+100% (regular/charged) Retaliate damage, +30% damage taken during Retaliate` |
| `7031400` | `[Raider] Permanently increase attack power when performing Character Skill's final attack` | `+3% attack power permanently when using charged Retaliate (max 10 stacks)` |
| `7220100` | `[Revenant] Summoning family imbues weapon with ghostflame` | `Summoning grants righthand weapon +50 magic damage, +40 frostbite buildup for 20s` |
| `7220200` | `[Revenant] Damage taken during Art improves attack power and restores FP` | `Taking damage during ult restores 25% of max FP and increases attack power by 10% for 30s (max 1 stack every 2s)` |
| `7220210` | `[Revenant] Art activation fully summons family` | `Ult summons all three spirits (and grants them immortality for ult duration)` |
| `7034300` | `[Recluse] Extends duration of blood sigils` | `Ult duration increased to 20s` |
| `7034200` | `[Recluse] Strengthens Magic Cocktails but increases spell FP consumption` | `+25% cocktail damage, +50% spell FP cost, and enhanced non-damaging cocktails (L/H/MH/FH/LH/MLH)` |
| `7034900` | `[Executor] Attack power up while Ultimate Art is active` | `+20% ult damage` |
| `7034800` | `[Executor] Improves effect of ability but lowers resistance to status ailments` | `Tenacity increases attack power by an additional 5%, -80 resistance to all status` |
| `7036600` | `[Scholar] Shockwave from Character Skill's shield greatly but briefly lowers enemy damage negation` | `Bubble parry causes hit enemies to take +50% damage for 5s` |
| `7036700` | `[Scholar] Ailments cause increased damage for targets threaded by Ultimate Art` | `+30% status damage taken by enemies threaded by ult` |
| `7036710` | `[Scholar] Precise feints with signature moveset parry enemy attacks` | `Grants parry frames (4 startup 4 active) to (heavy) thrusting sword feint attacks` |
| `7037400` | `[Undertaker] Activating enhanced Character Skill permanently increases maximum stamina` | `+4% max stamina permanently when using charged Trance (max 10 stacks)` |
| `7037500` | `[Undertaker] Landing charged spell improves damage negation and poise` | `-35% damage taken and infinite poise for 10s after landing charged spell` |

- **4 New Weapon Classes — Exact Display Names (`Both` Regular & Deep):**
  - HP Restoration: `HP Restoration upon Light Greatsword Attacks`, `HP Restoration upon Great Katana Attacks`, `HP Restoration upon Backhand Blade Attacks`, `HP Restoration upon Perfume Bottle Attacks`
  - FP Restoration: `FP Restoration upon Light Greatsword Attacks`, `FP Restoration upon Great Katana Attacks`, `FP Restoration upon Backhand Blade Attacks`, `FP Restoration upon Perfume Bottle Attacks`
  - Weapon Attack (+9%): `Improved Light Greatsword Attack Power`, `Improved Great Katana Attack Power`, `Improved Backhand Blade Attack Power`
  - 3+ Equipped (+20%): `Improved Attack Power with 3+ Light Greatswords Equipped`, `Improved Attack Power with 3+ Great Katanas Equipped`, `Improved Attack Power with 3+ Backhand Blades Equipped`, `Improved Attack Power with 3+ Perfume Bottles Equipped`
  - Dormant Power: `Dormant Power Helps Discover Light Greatswords`, `Dormant Power Helps Discover Great Katanas`, `Dormant Power Helps Discover Backhand Blades`, `Dormant Power Helps Discover Perfume Bottles`
- **6 New Deep Curses (added to `curses`, total 30, weight `100` each):**
  - `6850600`: `Increased Stamina Consumption of Attacks` (`+13% stamina consumption of weapons`)
  - `6851500`: `Max HP Reduces Attack Power` (`−8.5% attack power at max HP`)
  - `6851000`: `Max HP Reduces Damage Negation` (`+10% damage taken at max HP`)
  - `6851010`: `Impaired Negation When Below Max HP` (`+10% damage taken when below 85% of max HP`)
  - `6851701`: `Near Death Reduces Attack Power` (`−30% attack power for 60s after being revived from near death`)
  - `6851100`: `Madness Buildup for Flask Usages` (`6 madness buildup every 0.1s while drinking flask`)

#### 2.5 Approximate Peer Weights for v1
Because exact `regulation.bin` weights are deferred to v2, every new or moved effect receives the weight of its closest vanilla peer:
- **Regular pool (`ws: [w0, w1, w2]`):**
  - New weapon HP/FP/Atk/3+ effects → `[9, 9, 9]` (matches existing weapon-type effects like Bow `7332400` / `7082400`).
  - New Dormant Power weapon discovery → `[4, 4, 4]` (matches existing Dormant Power entries `6632300` etc.).
  - New Starting Spells → `[20, 20, 20]` (matches existing starting spells `7360600` etc.).
  - 4 reworked POI effects in Regular → `[46, 40, 35]` (matches vanilla Rise FP `7060100`).
  - `Improved Perfuming Arts` (+0) in Regular → `[46, 40, 35]`.
  - `Attack power permanently increased for objectives felled` (`7060000`) → keeps vanilla `[46, 40, 35]`.
- **DON pool (`w`):**
  - New weapon HP/FP/Atk/3+ effects → `10` (matches existing weapon-type DON entries).
  - New Dormant Power weapon discovery → `31` (matches existing DON Dormant Power entries).
  - New Character Abilities → `160` (matches existing DON skill-type character abilities).
  - New cursed `+1` / `+4` / lower cursed tiers → `269`; top cursed `+2` / `+5` tiers → `130` (matches vanilla `+3`/`+4` and `+1`/`+2` cursed tier pattern); single `+2` extensions (`6035101`, `6160001`) → `130`; uncursed `Continuous FP Recovery` (`7006502`) → `69`; `Improved Perfuming Arts` (+0) in DON → `28` (matches `+1`).
  - `Improved Sorceries and Incantations` (`6611200/1/2`) → keeps `69 / 269 / 130`.
  - 4 reworked POI effects in DON → keeps `55`.
- **Curses:** all 6 new curses get weight `100` (matching all 24 vanilla curses, `wCurseTotal = 3000`).
- **Pool totals:** `wTotals` (Regular) and `wTotal` (DON) are recomputed from vanilla totals by subtracting removed effects' weights and adding newly introduced effects' weights (preserving the unnamed-effect residual cleanly).

#### 2.6 Guaranteed Relics under Daybreak
- All 84 vanilla/DLC guaranteed relics remain selectable under `MMV/Daybreak`, with effect entries patched where Daybreak changed the underlying effect:
  - Effects whose ID matches a reworked/buffed Daybreak effect (`6060300`, `6060500`, `7060000`, `7060100`, `7332400`, `7000902`, `7032200`) automatically receive Daybreak's updated name, `desc`, and `mul`.
  - `2070 The Will of the Balancers` & `2071 The Will of Balance`: both `Improved Melee Attack Power` (`7006600`) and `Improved Skill Attack Power` (`7006700`) receive `noStack: true` so equipping both relics does not double-multiply. On `2070`, `Continuous FP Recovery` (`7006500`) becomes `Continuous FP Recovery +2` with description `+1 FP every 1s` (matching Sheet1's `+1/+2: +1 FP every 2s/1s; +2 on Will of the Balancers only`).

### 3. Effect Multipliers Engine Extensions (Option A)

All extensions are strictly backwards-compatible with vanilla `mul` objects (no changes to existing vanilla `effect_multipliers.mjs` behavior).

1. **Dual-category multipliers (`categories: ['sorcery', 'incantation']`)**
   - In `computeBuildTotals`: when a baseline damage `mul` has `categories` (array), multiply `categoryBaseline[cat] *= m.value` for each `cat` in `categories`.
   - Used by `Improved Sorceries and Incantations +0/+1/+2` (`1.06`, `1.1`, `1.12`).

2. **Additive percentage counted effects (`additive: true`, `stepPct`)**
   - Used by `Attack power permanently increased for objectives felled` (`variableCount: true, maxCount: 44, additive: true, stepPct: 0.01`, `noStack: true`).
   - In `countedEntries`: when `mul.additive` is true, collapse `count` (`0..44`) into a **single** entry with `value = 1 + count * mul.stepPct` (e.g. `count = 35` → `1.35×`, `count = 44` → `1.44×`) instead of repeating `count` entries. If `count === 0`, emit `[]`.
   - Count dropdown labels for additive percentage effects display `+0%`, `+1%`, …, `+44%` (with a compact hint in description noting Limveld max 35% / Great Hollows max 44%).

3. **Compound multi-stat effects (`parts: [...]`)**
   - A `mul` object may carry `parts: [subMul1, subMul2, ...]` (optionally alongside top-level `variableCount`, `maxCount`, `noStack`).
   - Before folding into `computeBuildTotals` (or at the top of its loop), each compound entry expands into its individual `parts` (inheriting the parent effect's `name`, `desc`, and `noStack` with a per-part dedup key `${effect.name}#${partIdx}` so each sub-stat deduplicates properly without colliding with sibling sub-stats).
   - When combined with `variableCount: true, maxCount: 10` (the 4 reworked POI effects), one `0..10` count dropdown on the slot feeds all sub-parts `count` times:
     - `Great Church / Blacksmith` (`maxCount: 10`, `noStack: true`): `maxHP` (`1.03`) + `negation` universal (`0.03`).
     - `Sorcerer's Rise / Temple` (`maxCount: 10`, `noStack: true`): `maxFP` (`1.18`) + `runeGain` (`1.055`) + `flat` (`+16` Item Discovery, `{ value: 16, template: '{v} Item Discovery' }`).
     - `Fort / Ruin` (`maxCount: 10`, `noStack: true`): `maxStamina` (`1.075`) + `poiseDamageTaken` (`1 / 1.1` or `0.9091` — note: see Builder notes on poise display consistency; vanilla poise uses `poiseDamageTaken` factor `0.95/0.9/0.85`). Let's check exact convention: CSV says `+10% poise per stack` while Poise `+1..+5` says `-5%..-30% poise damage taken`; for `Fort / Ruin`, `+10% poise` maps to `poiseDamageTaken` (`1 / 1.1 ≈ 0.9091`) OR a `flat`/resource note — we'll define exact `mul` entries in `daybreak_effects.mjs` and note this clearly below.
     - `Great Encampment / Marsh` (`maxCount: 10`, `noStack: true`): `flat` pool `{ pools: [{ pool: 'arcane', value: 4 }] }` + `flat` `{ value: 30, template: '{v} all status resistances' }`.
   - **Multi-bucket compound `special` behavior (agent call):** `Other Effects` (Resources) does **not** gain a new `resourceSpecials`/`resourceTotals` toggle system. Conditional resource sub-parts (such as `[Wylder]`'s `+20% max stamina for 40s after using ult`) render as standard conditional resource rows under `Other Effects > Actions` (identical to vanilla's `Near Death Reduces Max HP`). Meanwhile, multi-bucket Damage + Negation compound specials (`[Wylder] ... after Art activation`) share their parent `effect.name` as the `enabledSpecials` key, so toggling the checkbox in either Attack Power or Damage Negation automatically synchronizes both buckets with zero changes to `?special=` share-link encoding.

4. **Non-stacking deduplication (`noStack: true`)**
   - In `computeBuildTotals`: track seen effect names (or `name#partIdx` for compound parts) for entries with `m.noStack === true`; ignore duplicate occurrences of the same effect name across slots/relics.
   - **Scope under Daybreak (agent call):** applied uniformly to:
     - `Improved Melee Attack Power` (`7006600`) and `Improved Skill Attack Power` (`7006700`) on Daybreak Balancer relics (`2070`, `2071`).
     - **All** `Improved Attack Power with 3+ [Weapon] Equipped` effects (both vanilla 23 weapon types and the 4 new Daybreak types, so `3+ Bows` and `3+ Katanas` behave consistently).
     - The 4 reworked POI effects (`6060300`, `6060400`/`7060100`, `6060500`, `6060600`) and `Objectives felled` (`7060000`).
     - `Taking attacks improves attack power` / `+1` / `+2` (including fixed-relic internal ID `100000` by name match): since each tier has its own exact `effect.name`, setting `noStack: true` per tier naturally lets `+0`, `+1`, and `+2` stack across different tiers while preventing two copies of the *same* tier from stacking.
     - All 24 new character abilities (and `[Revenant] Increased Max FP upon Ability Activation`).
     - Unchanged vanilla effects outside those categories keep existing vanilla stacking behavior.

5. **Classification of New Daybreak Effects & Curses**
   - **Baseline resources:** `Poise +4/+5` (`poiseDamageTaken`: `0.75`/`0.7`), `Character Skill Cooldown Reduction +4/+5` (`cooldown`: `0.85`/`0.825`), `Ultimate Art Charge +4/+5` (`ultimateCharge`: `1.15`/`1.175`), `Reduced FP Consumption +1/+2` (`fpConsumption`: `0.87`/`0.84`).
   - **Baseline damage:** `Improved Sorceries and Incantations +0/+1/+2` (`categories: ['sorcery', 'incantation']`, `1.06`/`1.1`/`1.12`).
   - **Conditionals (weapon / hitType):**
     - `Improved Bow Attack Power` (`1.09`, `axes: ['physical']`, `Bow hits only`), `Improved Light Greatsword/Great Katana/Backhand Blade Attack Power` (`1.09`, `axes: ['physical']`, weapon hits only).
     - `Improved Perfuming Arts` / `+1` (`1.05` / `1.1`, `axes: ['universal']`, `group: 'weapon'`, `condition: 'Perfume bottle attacks only'` — agent call: `'universal'` because Perfume Bottles span physical and elemental affinities, matching `Improved Skill Attack Power`).
     - `Improved Initial Standard Attack +1/+2` (`1.175` / `1.2`, `axes: ['physical']`, `group: 'hitType'`, `First light attack only`).
   - **Conditionals (`special: true` checkboxes):**
     - `Taking attacks improves attack power +1/+2` (`1.175` / `1.2`, `universal`, `status`, `noStack: true`).
     - `Improved Damage Negation at Low HP +1/+2` (`negation`, `universal`, `status`, `0.2` / `0.24`).
     - `3+ Bows / Light Greatswords / Great Katanas / Backhand Blades / Perfume Bottles Equipped` (`1.2`, `universal`, `weapon`, `special: true`, `noStack: true`).
     - **Combat-numeric Character Abilities:**
       - `[Wylder] Impaired damage negation, improved attack power & stamina after Art activation`: compound (`damage` universal `1.2` `special: true`, `negation` universal `-0.2` `special: true`, `resource` `maxStamina` `1.2` conditional non-special row under `Other Effects > Actions`, `condition: '40s after using ult'`, `noStack: true`).
       - `[Wylder] Improved attack power when Character Skill is activated`: `special` (`damage` universal `1.1`, `condition: '10s after using grapple'`, `noStack: true`).
       - `[Wylder] Improved attack power when ability is activated`: `special` (`damage` universal `1.5`, `condition: '20s after triggering Sixth Sense'`, `noStack: true`).
       - `[Ironeye] Increased Character Skill cooldown; melee attack power increases over time but resets on taking damage`: compound (`baseline` `resource` `cooldown: 1.5` always-on, plus `variableCount: true, maxCount: 10` `damage` universal `1.03` per stack, `noStack: true`).
       - `[Duchess] Art duration extended but only affects self; successive attacks boost attack power during Art`: `variableCount: true, maxCount: 3, stepValues: [1.09, 1.23/1.09, 1.48/1.23]` (`baseline` or `special` `damage` universal, `noStack: true`).
       - `[Raider] Permanently increase attack power when performing Character Skill's final attack`: `baseline` counted (`variableCount: true, maxCount: 10`, `damage` universal `1.03`, `noStack: true`).
       - `[Revenant] Damage taken during Art improves attack power and restores FP`: `special` (`damage` universal `1.1`, `condition: '30s after taking damage during ult'`, `noStack: true`).
       - `[Executor] Attack power up while Ultimate Art is active`: `special` (`damage` universal `1.2`, `condition: 'While Ultimate Art is active'`, `noStack: true`).
       - `[Executor] Improves effect of ability but lowers resistance to status ailments`: compound (`damage` universal `1.05` `special: true`, `condition: 'While Tenacity is active'`, plus `flat` `-80` all status resistances, `noStack: true`).
       - `[Undertaker] Activating enhanced Character Skill permanently increases maximum stamina`: `baseline` counted (`variableCount: true, maxCount: 10`, `resource` `maxStamina` `1.04`, `noStack: true`).
       - `[Undertaker] Landing charged spell improves damage negation and poise`: `special` (`negation` universal `0.35`, `condition: '10s after landing charged spell'`, `noStack: true`).
       - `[Recluse] Strengthens Magic Cocktails but increases spell FP consumption`: `baseline` `resource` `fpConsumption: 1.5` (cocktail damage & non-damaging effects in `desc`, `noStack: true`).
       - `[Revenant] Increased Max FP upon Ability Activation`: `baseline` counted (`variableCount: true, maxCount: 30`, `resource` `maxFP`, additive `stepPct: 0.5 / 30` up to `+50%` at 30 stacks, `noStack: true`).
     - **Utilitarian / complex character abilities** (stay in `Other Effects` with full descriptions, matching vanilla convention): `[Guardian]` all 3, `[Ironeye]` item discovery, `[Duchess]` Restage stance vuln, `[Raider]` Retaliate damage/negation, `[Revenant]` ghostflame weapon & full family summon, `[Recluse]` blood sigils duration, `[Scholar]` all 3.
     - **Non-damage weapon / regen effects** (`HP/FP Restoration upon ... Attacks`, `Stance-Breaking +1/+2`, `Continuous FP Recovery`, `Critical Hit Stamina +2`, `HP Restoration Thrusting Counter +2`, `Dormant Power`, `Starting Armament Spell`): stay in `Other Effects` with descriptions, matching vanilla.
   - **6 New Deep Curses:**
     - `Max HP Reduces Attack Power` → `conditional`, `special: true`, `bucket: 'damage'`, `axes: ['universal']`, `group: 'status'`, `value: 0.915`, `condition: 'While at max HP'`
     - `Max HP Reduces Damage Negation` → `conditional`, `special: true`, `bucket: 'negation'`, `axes: ['universal']`, `group: 'status'`, `value: -0.10`, `condition: 'While at max HP'`
     - `Impaired Negation When Below Max HP` → `conditional`, `special: true`, `bucket: 'negation'`, `axes: ['universal']`, `group: 'status'`, `value: -0.10`, `condition: 'While below 85% HP'`
     - `Near Death Reduces Attack Power` → `conditional`, `special: true`, `bucket: 'damage'`, `axes: ['universal']`, `group: 'status'`, `value: 0.70`, `condition: '60s after revival from near death'`
     - `Increased Stamina Consumption of Attacks` → `Other Effects` (with description `+13% stamina consumption of weapons` — no `staminaConsumption` resource bucket exists in vanilla).
     - `Madness Buildup for Flask Usages` → `Other Effects` (with description `6 madness buildup every 0.1s while drinking flask`).

### 4. Locales & Share Links

- **Locales (`locales/jp.js`, `locales/kr.js`):**
  - Add translations for the new UI keys: `dlc_daybreak` (`MMV/Daybreak`), `data_note_daybreak` (WIP probability disclaimer), `meth_h3_daybreak`, `meth_daybreak_p1`, `daybreak_load_error`.
  - Keep `tests/locales.test.mjs` passing; new Daybreak-only effect names and descriptions fall back naturally to English through `I18N.effectName(en)` / `I18N.effectDesc(en, fb)`.
- **Share links:**
  - `buildShareURL()` emits `dlc=daybreak` when `dataVersion === 'daybreak'`.
  - `restoreFromURL()` handles `dlc=daybreak` asynchronously via `await ensureDaybreakData()`, then restores `v1` slots, `v2` desired pool + curse filter (now across 30 curses), or `v3` relic panels + guaranteed relics + counts + curses.

### 5. Verification & Tests

- `tests/daybreak.test.mjs` (new):
  - Verifies `data/daybreak_data.json` & `data/daybreak_data.js` structure, non-zero weights, exact `groupWs`/`wTotals`/`groupW`/`wTotal`/`wCurseTotal` consistency, 0 Spell School effects in Regular/DON, `Starting Armament Spell` separated from `Starting Armament Skill`, 30 curses, all 4 reworked POI effects in both pools, merged `Improved Sorceries and Incantations`, `Objectives felled`, and patched Balancer fixed relics with `noStack: true`.
- `tests/build.test.mjs` (extended):
  - Unit tests for `categories: ['sorcery', 'incantation']`, `additive: true` (`stepPct`), `parts: [...]` compound effects (both static and `variableCount`), and `noStack: true` deduplication (including Balancer relics and same-tier vs different-tier stacking).
- Run full existing suite (`calc.test.mjs`, `build.test.mjs`, `effect_multipliers.test.mjs`, `fixed_relics.test.mjs`, `locales.test.mjs`) to verify zero regressions in vanilla `All Effects` and `Pre-DLC`.

## What's Left to the Builder

- Exact internal helper layout in `daybreak_effects.mjs` and `prepare_daybreak_data.mjs`.
- Exact wording of the JP/KR translations for the ~5 new UI strings.
- Minor UI formatting of the `+0%..+44%` dropdown options and compound-effect breakdown rows inside the existing `#build-summary` markup.
- Whether `Fort / Ruin`'s `+10% poise` per stack is represented as `poiseDamageTaken: 1 / 1.1` (matching existing Poise `+1..+5` resource stat) or as a flat percentage row if clearer in the summary.
- Whether `[Ironeye]` / `[Duchess]` / `[Raider]` / `[Revenant]` stacking character buffs stack additively or multiplicatively when the CSV doesn't specify (CSV explicitly marks `Objectives felled` as additive; for unspecified multi-stack buffs, default to multiplicative matching vanilla `Night of Dregs`, or additive if simpler).
