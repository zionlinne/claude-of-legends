# Fiora and Camille mechanics notes

Frozen on 29 Nov 2026 from public files. These notes are a source crosswalk for a later spec. They are not game content, and the official ability names below are labels for that crosswalk only.

No number below was filled in from memory. If a value was not in the files that were fetched, it is marked UNKNOWN, with the place that was checked.

## Frozen versions

| Source | Version or date | Where it was read |
|---|---|---|
| Data Dragon version list | `16.23.1` is the first entry | https://ddragon.leagueoflegends.com/api/versions.json |
| NA realm | `v` `16.23.1`, `n.champion` `16.23.1`, `dd` `16.23.1` | https://ddragon.leagueoflegends.com/realms/na.json |
| PBE realm | Same strings as NA: `v` `16.23.1`, `n.champion` `16.23.1` | https://ddragon.leagueoflegends.com/realms/pbe.json |
| Champion JSON | `version` `16.23.1`. Response `Last-Modified: Tue, 17 Nov 2026 21:21:44 GMT` | https://ddragon.leagueoflegends.com/cdn/16.23.1/data/en_US/champion/Fiora.json and the Camille file at the same version |
| CommunityDragon content metadata | `"version": "16.23.8418428+branch.releases-16-23.content.release"`. Response `Last-Modified: Wed, 25 Nov 2026 06:16:31 GMT` | https://raw.communitydragon.org/latest/content-metadata.json |
| Fiora character bin | `Last-Modified: Wed, 25 Nov 2026 06:35:17 GMT`, etag `W/"6b0681a5-b806"`, file size 47110 bytes | https://raw.communitydragon.org/latest/game/data/characters/fiora/fiora.bin.json |
| Camille character bin | `Last-Modified: Wed, 25 Nov 2026 06:28:27 GMT`, etag `W/"6b06800b-10b6e"`, file size 68462 bytes | https://raw.communitydragon.org/latest/game/data/characters/camille/camille.bin.json |
| Client champion summaries | Fiora file `Last-Modified: Wed, 25 Nov 2026 08:16:04 GMT`. Camille file `Last-Modified: Wed, 25 Nov 2026 08:33:19 GMT` | https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/v1/champions/114.json and `.../164.json` |
| Wiki pages | HTTP 200 with a normal browser user agent. Fiora page `Last-Modified: Sun, 29 Nov 2026 08:55:04 GMT`. Camille page `Last-Modified: Sun, 29 Nov 2026 08:57:43 GMT`. Ability subpages also returned 200 | https://wiki.leagueoflegends.com/en-us/Fiora/LoL and https://wiki.leagueoflegends.com/en-us/Camille/LoL |

`realms/pbe.json` did not advertise a newer version than NA on this fetch, so `16.23.1` is the live Data Dragon build and not a distinguishable PBE-only build. CommunityDragon `latest` is the `releases-16-23` branch, with file dates eight days newer than the Data Dragon champion JSON (`25 Nov 2026` versus `17 Nov 2026`). Where the two agree, the number is stable across that gap. Where they disagree, both values are kept and labeled.

The character bins on CommunityDragon are the spell records, not a separate script dump. `game/data/characters/fiora/spells/` returned 404. There is no `DashSpeed` key anywhere in `fiora.bin.json`.

## What each source is

- **Bin** (`fiora.bin.json`, `camille.bin.json`): gameplay records. Cooldowns, data values, missile specs, cast times, and character attack timing live here. This is the source to preserve for speeds.
- **Data Dragon champion JSON**: tooltip text plus the arrays the client shows for cooldown, cost, and range. It does not carry missile speed. Riot's own docs call this static data, updated by hand after a patch: https://developer.riotgames.com/docs/lol section `data-dragon`.
- **CommunityDragon plugin JSON** (`114.json`, `164.json`): another client summary. `cooldownCoefficients`, `costCoefficients`, and `range` match Data Dragon's displayed ranks, plus one extra rank.
- **Wiki**: rules written in prose (vital facing, parry exceptions, dash speed formula, leap duration). It is not the bin. It is cited only for rules and numbers that the bin does not store, and for disagreements.

JSON numbers are IEEE floats. A stored `0.699999988079071` is the float32 of 0.7, and the tooltip prints 70%. The notes use the short decimal when the tooltip or a clean fraction matches, and they quote the raw token when the value is not a short decimal (`1.5520000457763672`, `0.32464998960494995`).

### How rank arrays are indexed

Checked against Data Dragon and the wiki for every ability below:

- `cooldownTime` and named `DataValues[].values` are length 7. The tooltip's rank 1 is **index 1**. Index 0 is a separate slot (sometimes a copy of rank 1, sometimes not). Index 6, and for ultimates indexes 4 to 6, are extra slots past the Summoner's Rift rank count.
- `mana` is length 6. Tooltip rank 1 is **index 0**. The last entry is an extra rank.
- The plugin's `cooldownCoefficients` and `range` are length 6 and match `cooldownTime[1:]` (or, for Camille W only, `Cooldown.values[1:]`).

The tables in this file give the full stored array and then the tooltip slice.

`mStat` is an integer with no enum in these files. Where a formula uses `mStat: 2` and `mStatFormula: 2`, the wiki calls that ratio bonus attack damage (Fiora Q, Camille W, Camille E). That pairing is cited per ability. It is not a general enum claim.

## What the public Riot API does not expose

https://developer.riotgames.com/docs/lol

Data Dragon serves static champion files (name, blurb, stats, spell tooltip, cooldown, cost, range, image). The page says it is updated manually and is not always current the moment a patch ships. The champion JSON fetched for this note has no missile speed field. `effectBurn` on every Fiora and Camille spell is a list of `"0"` placeholders. The live numbers are in the tooltip tokens (`{{ totaldamage }}`, `{{ parryduration }}`, and so on), which the file does not evaluate.

The Live Client Data API (`GET https://127.0.0.1:2999/liveclientdata/allgamedata` and `/activeplayerabilities`) returns, for an ability, `abilityLevel`, `displayName`, `id`, `rawDescription`, and `rawDisplayName`. `championStats` includes `attackSpeed`, `attackRange`, `moveSpeed`, and similar combat stats. The word "missile" does not appear on the docs page. Nothing documented there is a per-ability missile speed, dash speed, or cast windup.

## Attack timing formula

https://wiki.leagueoflegends.com/en-us/Attack_speed

The wiki states two windup-percent definitions. The updated one, which matches both champions' character records, is:

`windup percent = attackCastTime / attackTotalTime`

Current windup time, when base attack speed equals the attack speed ratio and there is no windup modifier:

`currentAttackTotalTime * windupPercent`

where `currentAttackTotalTime = 1 / totalAttackSpeed`.

Total attack speed, from the same page:

`y = m * x + b`

`b` base attack speed, `m` attack speed ratio, `x` sum of bonus attack speed bonuses in decimal form (100% bonus is `1.0`).

Neither character record has `attackDelayOffset`, `mAttackDelayOffset`, or a windup modifier field. Checked `Characters/Fiora/CharacterRecords/Root` and `Characters/Camille/CharacterRecords/Root`. The wiki's default modifier is 1, which drops out of the simplified formula above.

Basic-attack spell records also store `spellCastTime` and `missileSpeed`. Those are not `mAttackCastTime`. They are listed under each champion. Neither basic attack has a `mMissileSpec`, so the `missileSpeed` on those records is not a projectile.

## Fiora

Champion id 114. Bin root: `Characters/Fiora/CharacterRecords/Root`.

### Base stats

| Stat | Level 1 | Growth per level | Source |
|---|---|---|---|
| Health | 620 | 105 | bin `baseHPModifiable.baseValue`, `hpPerLevelModifiable.baseValue`. Data Dragon `stats.hp`, `stats.hpperlevel`. Wiki infobox matches |
| Mana | 300 | 60 | bin `primaryAbilityResource.{726ee5cd}` 300 and `{6216bf7b}` 60. The keys are hashes. The numbers match Data Dragon `mp` and `mpperlevel` |
| Health regen | 1.7 per second | 0.11 per second | bin `baseStaticHPRegenModifiable` `1.7000000476837158`, `hpRegenPerLevelModifiable` `0.10999999940395355`. Data Dragon stores per 5 seconds: `hpregen` 8.5, `hpregenperlevel` 0.55. 1.7 * 5 = 8.5 and 0.11 * 5 = 0.55 |
| Mana regen | 1.6 per second | 0.14 per second | bin hashes `{c4ab3550}` `1.600000023841858` and `{3a509002}` `0.14000000059604645`. Data Dragon per 5 seconds: 8 and 0.7. The hash names are not in the file; the match to Data Dragon is the reason they are labeled mana regen |
| Armor | 33 | 4.7 | bin `4.699999809265137` growth. Data Dragon `4.7` |
| Magic resist | 32 | 2.05 | bin `2.049999952316284` growth. Data Dragon `2.05` |
| Attack damage | 66 | 3.3 | bin `damagePerLevelModifiable.baseValue` `3.299999952316284`. Wiki infobox `66 + 3.3`. **Data Dragon `attackdamageperlevel` is 0.** The bin and the wiki agree. Data Dragon's 0 is the outlier |
| Move speed | 345 | none | bin `baseMoveSpeedModifiable.baseValue`. Data Dragon `movespeed` |
| Attack range | 150 | none | bin `attackRangeModifiable.baseValue`. Data Dragon `attackrange`. Wiki infobox 150 |
| Attack speed | 0.69 | 3.2% bonus | bin `attackSpeedModifiable` and `attackSpeedRatioModifiable` both `0.6899999976158142`. `attackSpeedPerLevelModifiable` `3.200000047683716`. Data Dragon `attackspeed` 0.69, `attackspeedperlevel` 3.2. Wiki prints base AS 0.69, bonus AS +3.2%, and **AS ratio N/A**. The bin ratio equals the base, which is the case the wiki formula treats as "ratio equals base" |
| Attack cast time | 0.20000000298023224 |  | `basicAttack.mAttackCastTime` |
| Attack total time | 1.4500000476837158 |  | `basicAttack.mAttackTotalTime` |
| Windup percent | 0.2 / 1.45 = 13.793103...% |  | derived from the two bin fields using the wiki's updated formula. Wiki infobox prints `13.793%` |
| Attack delay offset | absent |  | not on the character record |
| Acquisition range | 600 |  | `acquisitionRange` |
| Selection radius | 100 |  | `selectionRadius`. Wiki agrees |
| Pathing radius | 35 |  | `pathfindingCollisionRadius`. Wiki agrees |
| Gameplay radius | UNKNOWN in the bin |  | wiki infobox says 65. Not a field on the character record |
| Crit damage multiplier | 2.0 |  | bin. Wiki "200%" |
| Basic attack spell cast time | `0.32464998960494995` |  | `FioraBasicAttack`, `FioraBasicAttack2`, `FioraCritAttack`, `FioraEAttack`, `FioraEAttack2` all store this `spellCastTime` |
| Basic attack `missileSpeed` | 467 |  | same five records. No `mMissileSpec`. Not a missile |

`FioraBasicAttack.castRange` is 125 and `FioraBasicAttack2.castRange` is 100. The champion attack range used by Data Dragon and the wiki is the character record's 150, not those spell ranges.

### Passive

Official name: Duelist's Dance. Record `Characters/Fiora/Spells/FioraPassiveAbility/FioraPassive`.

| Field | Value | Path |
|---|---|---|
| Max-health damage base | 0.03 (3%) at every slot | `DataValues` name `PassiveDamageBase`, raw `0.029999999329447746` |
| Bonus AD ratio | 0.0004 per 1 bonus AD, which is 4% per 100 bonus AD, every slot | `PassiveDamageADRatio`, raw `0.00039999998989515007`. Combined in `mSpellCalculations.PassiveDamageTotal` as that named value plus `mStat: 2`, `mStatFormula: 2` times the ratio. Displayed as a percent |
| Heal | 35 at the start of `ByCharLevelInterpolationCalculationPart`, 100 at the end | `mSpellCalculations.PassiveHealAmount.mFormulaParts[0].mStartValue` / `mEndValue`. The part does not store the level endpoints. Wiki: "35 - 100 (based on level)" |
| Move speed duration | 2.0 seconds, every slot | `DataValues` name `MovementSpeedDuration` |
| Move speed amount | not a passive data value | the amount lives on the ultimate: `FioraR` `PercentMS`. See Grand Challenge |
| Cast range on the passive spell | 1100, all 7 slots | `castRange` |

Arena override inside the same spell, `DataValuesModeOverride.cherry`: base 0.02 and ratio 0.0002 (2% per 100 bonus AD). Wiki arena note says base 2% and **3% per 100 bonus AD**. The ratio disagrees. Default (non-cherry) values are the Summoner's Rift ones above.

Rules, from the wiki page (not in the bin):

- A vital is an arc fixed to the model in a north, east, south, or west direction. It does not follow facing. Wiki angle stat: **90 degrees**. No angle field exists on the passive spell. Searched the bin for an angle on this record: the only cone angle on Fiora is `FioraR.castConeAngle` 0.
- Wiki effect radius line: **1200, 1350, and 250**. The bin's only radius-like number is `castRange` 1100. Those three wiki numbers were not found in the bin.
- A new vital takes **1.75 seconds** to become targetable, then lingers **13.25 seconds** while Fiora stays near, otherwise it disappears. Not in `DataValues`.
- Spawn sides alternate northeast and southwest, then a 50% choice of north or east, or south or west. The wiki marks the first vital's side as pending a test.
- Any of Fiora's damage can trigger a vital except default damage and reactive damage. Dodged or blinded attacks do not trigger, except Lunge, which still triggers while blinded and cannot be blocked. Block does not stop a trigger. Spell shield does not block the vital.
- The move speed **decays over 1.85 seconds** on the wiki. The bin duration is **2.0**. Those two disagree.

Data Dragon's passive description only says a vital restores health and grants move speed. The R tooltip is the one that names the damage as max-health true damage: `spell.fiorapassive:rdamagetotal`.

`FioraPassiveSpeed`, `FioraPassiveLock`, and `FioraPassiveManager` have buff tooltips and no numeric data.

### Q, Lunge

Record `Characters/Fiora/Spells/FioraQAbility/FioraQ`. Script name `FioraQ`. Tags include `Trait_PlayerSelectedDashDirection`, `Trait_DamageAbility`, `Trait_Strike`. Targeting type `Direction`. `cantCastWhileRooted` true. `mProjectTargetToCastRange` true. There is **no `castRange` field and no `missileSpeed`**.

| | Stored array (index 0 first) | Tooltip ranks |
|---|---|---|
| Cooldown, seconds | 13, 13, 11.25, 9.5, 7.75, 6, 6 | 13 / 11.25 / 9.5 / 7.75 / 6 (indexes 1-5). Data Dragon and the plugin match |
| Mana | 20, 20, 20, 20, 20, 20 | 20 |
| Base physical damage `Damage` | 60, 70, 80, 90, 100, 110, 120 | 70 / 80 / 90 / 100 / 110. Wiki matches indexes 1-5 |
| Bonus AD ratio `bADRatio` | 0.85, 0.90, 0.95, 1.00, 1.05, 1.10, 1.15 | 90 / 95 / 100 / 105 / 110%. `TotalDamage` adds `mStat` 2, `mStatFormula` 2 times this ratio. Wiki calls it bonus AD |
| Cooldown refund `CDRefundPercent` | 0.5 on every slot | 50% if the stab hits. Data Dragon tooltip and wiki agree |

`mCoefficient` on the spell is `0.8999999761581421` (0.9) and `mCoefficient2` is 1.0. The per-rank ratio above is the one the calculation uses.

Cast timing on the spell record:

- `spellCastTime` **-0.375**
- `spellTotalTime` **-1.5**
- `castFrame` 7.5
- `mCantCancelWhileWindingUp` true

The wiki stat line says **cast time: none**. What a negative `spellCastTime` means was not found in the bin or on the attack-speed page. UNKNOWN.

Geometry:

- `castRadius` 360, all slots
- `castRadiusSecondary` 420, all slots
- Client targeter is a line of width **50** (`mClientData.mTargeterDefinitions[0].lineWidth.mPerLevelValues`) plus an area targeter. There is no missile spec
- Data Dragon `range` and the plugin `range` are **400** at every rank. That 400 is not in `fiora.bin.json` (searched the Q object and the whole file for a Q dash distance of 400)
- Wiki stat line: target range **50 to 400**, and a second range **420**. 420 matches `castRadiusSecondary`. 360 does not appear on the wiki page that was read

Dash speed, **wiki only**, not in the bin:

- Base 1100, plus 350% of bonus move speed, capped at 1600, when bonus move speed is positive
- Base 1100, plus 300% of bonus move speed, floored at 850, when bonus move speed is negative
- The passive spell's `castRange` of 1100 is a different field. Q itself has no 1100

The 1100 in that formula was not found on the Q record. Treat the wiki formula as the only public statement of dash speed, and the bin as not confirming it.

Stab rules from the wiki (not in the bin): the dash is clamped to max range; she can cast other abilities during the dash; Flash is disabled during the dash; no stab if the dash is interrupted; the stab applies on-hit effects, draws minion aggro, and is blocked by spell shield. Priority order on the wiki, first match wins: Grand Challenge target whose vital faces her, any champion whose vital faces her, any Grand Challenge champion, a champion under 20% health, a low-health unit inside 60% of the radius (wiki computes 252, and 0.6 * 420 = 252), nearest champion, a rectangle 160 wide and 450 long behind her facing, then minions, structures, visible wards. Plants are excluded. The 160 and 450 are wiki-only.

Arena override, `DataValuesModeOverride.cherry`: base damage 45, 55, 65, 75, 85, 95, 105 and ratios 0.65, 0.70, 0.75, 0.80, 0.85, 0.90, 0.95. Wiki arena text says 55/65/75/85/95 base and 70/75/80/85/90% bonus AD, which is indexes 1-5 of that override. The cherry calculation also adds an extra `mCoefficient` 0.25 stat part under hash `{66185ec4}`.

### W, Riposte

Record `Characters/Fiora/Spells/FioraWAbility/FioraW`. Tags include `Trait_Parry`, `Trait_Immune`, `Trait_ImmobilizingCCSpell`. Targeting type `Location`. `mDoesNotConsumeCooldown` true. `mDoNotNeedToFaceTarget` true.

| | Full array | Tooltip ranks (indexes 1-5, or mana indexes 0-4) |
|---|---|---|
| Cooldown | 26, 24, 22, 20, 18, 16, 14 | 24 / 22 / 20 / 18 / 16. Data Dragon, plugin, and wiki match. Index 0 is 26, which is not rank 1 |
| Mana | 50 on all 6 slots | 50 |
| `BaseDamage` | 70, 110, 150, 190, 230, 270, 310 | 110 / 150 / 190 / 230 / 270 magic damage. Wiki matches |
| `ParryDuration` | 0.75 every slot | 0.75 seconds. Wiki matches |
| `CCDuration` | 2.0 every slot | 2 seconds, used for both the slow and the stun |
| `MSSlowPercent` | -0.5 every slot | Data Dragon tooltip multiplies by -100, so **50% move slow** |
| `AttackSlowPercent` | -0.25 every slot | **25% attack speed slow** |
| `SmallBlockPercent` | 0.03 every slot | not referenced by the Data Dragon tooltip text |
| `BigBlockPercent` | 0.15 every slot | not referenced by the Data Dragon tooltip text |

`StabDamage` is `BaseDamage` plus a `StatByCoefficientCalculationPart` with `mCoefficient` 1.0 and **no `mStat` field**. The spell's own `mCoefficient` is 1.0. Data Dragon types the hit as magic damage. The wiki states **+100% ability power**. The stat id is UNKNOWN in the JSON; the wiki is the source for "AP".

Cast timing:

- `mCastTime` `0.009999999776482582` (0.01)
- `spellCastTime` 0.25
- `spellTotalTime` 1.0
- `castFrame` 7.5
- Wiki stat line says cast time none. The 0.25 and 0.01 stay in the bin regardless

Range and width, which disagree across sources:

| Number | Where |
|---|---|
| `castRange` 3000 | the W spell. This is not the displayed range |
| `castRangeDisplayOverride` 750 | the W spell. Data Dragon `range` is 750. Plugin `range` is 750 |
| Missile `castRange` 5000, `castRangeDisplayOverride` 900 | `FioraWMissile` and `FioraWMissile2` |
| Wiki target range 900 | matches the missile display override, not the 750 on the parent spell |
| Parent `mLineWidth` 95, and the line targeter width 95 | `FioraW.mSpell.mLineWidth` and `mClientData` line width |
| Missile `mMissileWidth` 70 and `mLineWidth` 70 | both missile records |
| Wiki width 140 | does not match 95 or 70 |

Missile, this one is a real missile. Both `FioraWMissile` (`mMissileEffectKey` `Fiora_W_Slow_Mis`) and `FioraWMissile2` (`Fiora_W_Stun_Mis`):

- `missileSpeed` **3200**
- `mMissileSpec.movementComponent.mSpeed` **3200**, type `FixedSpeedMovement`
- `mTracksTarget` false
- `mMissileWidth` 70
- `mCastType` 3
- behaviors `CastOnHit`, `DestroyOnMovementComplete`
- `castFrame` `7.53000020980835`

The wiki also prints speed 3200. The slow missile and the stun missile share speed and width. Which one fires depends on whether an immobilizing effect was parried (tooltip: stun instead of slow). The bin does not spell out that branch; the two missile names and the tooltip do.

Parry rules:

- Data Dragon tooltip: parry all incoming damage, disables, and negative effects for `parryduration` seconds, then stab. The first champion hit is slowed, or stunned if she parried an immobilizing effect. Duration of that crowd control is `ccduration` (2 seconds).
- Wiki, beyond the bin: the stance lasts 0.75 seconds and she cannot act; damage prevention is non-turret damage and is a 100% reduction late in the damage event, not invulnerability; shields are applied before the parry; life steal still counts; the missile is released after the first **0.5 seconds**, and during the last 0.25 seconds the stance and the missile overlap. If the immobilize arrives after the missile has already hit, the slow converts into a stun for the slow's remaining duration. The 0.5 split is not a data value. Searched `DataValues` names. UNKNOWN in the bin.
- `SmallBlockPercent` 0.03 and `BigBlockPercent` 0.15 have no tooltip reference. The wiki describes a 100% reduction. How those two fields are used is UNKNOWN.

Arena note on the wiki: cooldown becomes 28/26/24/22/20. The bin's cherry hash `{f9c2333e}` stores 30, 28, 26, 24, 22, 20, 18. Indexes 1-5 of that array are the wiki's arena cooldown.

### E, Bladework

Record `Characters/Fiora/Spells/FioraEAbility/FioraE`. Tags include `Trait_AttackReset`. Targeting type `Self`.

| | Full array | Tooltip ranks |
|---|---|---|
| Cooldown | 11, 11, 10, 9, 8, 7, 7 | 11 / 10 / 9 / 8 / 7 |
| Mana | 40 on all 6 slots | 40 |
| `BuffDuration` | 3.0 every slot | see disagreement below |
| `ASPercent` | 0.40, 0.50, 0.60, 0.70, 0.80, 0.90, 1.00 | 50 / 60 / 70 / 80 / 90%. Wiki matches indexes 1-5 |
| `SlowPercent` | -0.30 | 30% slow |
| `SlowDuration` | 1.0 | 1 second |
| `AttackOnePercentTAD` | 1.0 | the first hit's multiplier. Wiki says the first hit cannot critically strike |
| `AttackTwoPercentTAD` | 1.50, 1.60, 1.70, 1.80, 1.90, 2.00, 2.10 | wiki critical damage 160 / 170 / 180 / 190 / 200%, indexes 1-5 |

`spellCastTime` 0.25, `spellTotalTime` 1.0, `castFrame` 3.5. Wiki says cast time none.

`castRange` is 425 and Data Dragon's range is 425, but the targeting type is `Self`. The current tooltip is an attack buff, not a dash. `missileSpeed` on this spell is **1200** and `mLineWidth` is 40. There is no `mMissileSpec`. This is not a missile record. Whether 1200 is read by gameplay is UNKNOWN; the wiki does not mention a projectile.

`castRadius` 210, `castConeDistance` 100.

Disagreements and wiki-only rules:

- Bin buff duration **3** seconds. Wiki says the two attacks are empowered **within 4 seconds**. 4 was not found in `DataValues`.
- Wiki: **+25 bonus attack range** on those two attacks. No +25 data value on this spell.
- The spell tag `Trait_AttackReset` matches the wiki: the cast resets the attack timer.
- Wiki: the first attack slows even if dodged, blocked, or missed, but neither hit deals damage in those cases. Spell shield blocks only the slow. The second hit can critically strike structures. Not in the bin.
- `FioraEAttack.castRange` is 125 and `FioraEAttack2.castRange` is 100, both with `missileSpeed` 467 and basic-attack `spellCastTime`. They are attack overrides, not projectiles.

### R, Grand Challenge

Record `Characters/Fiora/Spells/FioraRAbility/FioraR`. Tags include `Trait_Ultimate`, `Trait_DamageAbility`, `Trait_ActiveHeal`. `mAffectsStatusFlags` 2. No `mTargetingTypeData` on the spell resource. Wiki calls it a unit target. `castRange` 500, which matches Data Dragon and the wiki target range.

| | Full array | Summoner's Rift ranks |
|---|---|---|
| Cooldown | 10, 110, 90, 70, 10, 10, 10 | 110 / 90 / 70 (indexes 1-3). Data Dragon and wiki match |
| Mana | 100, 100, 100, 0, 0, 0 | 100 |
| `MarkDuration` | 8 | 8 seconds |
| `PercentMS` | 0.20, 0.30, 0.40, 0.50, 0.60, 0.70, 0.80 | indexes 0-3 are 20 / 30 / 40 / 50%. The wiki prints the passive move speed as 20/30/40/50 based on Grand Challenge's rank, with rank 0 included. The same page also prints "additional" 10/20/30, which is the step above the 20% base |
| `PassiveAS` | the same 0.20 through 0.80 array | the Data Dragon tooltip does not mention attack speed. Whether this field is applied is UNKNOWN |
| `MSRingRadius` | 500 | "while near the target" |
| `HealDuration` | 5 | 5 seconds |
| `HealPerSecond` | 55, 80, 105, 130, 155, 180, 205 | 80 / 105 / 130 (indexes 1-3) |
| `Ratio` | 0.7 | `HealPerSecondCalc` is `HealPerSecond` plus `mStat` 2, `mStatFormula` 2, coefficient `0.699999988079071`. Wiki: +70% bonus AD |
| `HealRingRadius` | 600 | wiki lists 600 as one of the two effect radii |
| `HealDurationExtension` | 1.0 | no wiki sentence uses a 1 second extension. How it is applied is UNKNOWN |
| `MinHealDuration` | the data value exists and has **no `values` array** | UNKNOWN |

`spellCastTime` 0.25, `spellTotalTime` 1.0, `castFrame` `1.9800000190734863`, `castConeAngle` 0, `castConeDistance` 0, `mLineWidth` 50. Wiki says cast time none. The line width and cone are on a unit-targeted spell and are not described by the wiki.

Heal total over 5 seconds at the tooltip ranks is 5 times the per-second heal: 400 / 525 / 650 (+350% bonus AD). The wiki prints that. It is arithmetic on the bin fields, not a separate stored number.

The passive damage during the challenge is `RDamageTotal`, which is `PassiveDamageTotal` times 4 (`mMultiplier.mNumber` 4). Data Dragon calls that the max true damage if all four vitals are hit.

Rules that Data Dragon and the wiki share:

- All four vitals are revealed for `MarkDuration` (8 seconds).
- Hitting all four, **or** the target dying after at least one hit, starts the heal zone for `HealDuration` (5 seconds).

Wiki only:

- Vitals on the marked target appear after a **0.5 second** delay and do not expire from range. No new passive vitals are identified on that target while the mark lasts. The 0.5 is not a data value.
- The zone is created at the target's death location and heals every **0.25 seconds** (the per-tick numbers on the wiki are the per-second heal divided by 4). Tick rate UNKNOWN in the bin.
- The zone still triggers if Fiora herself is dead, as long as she hit at least one vital and the target dies before the vitals expire.
- Resurrection effects do not stop the zone. The mark cannot be placed on Sion's death form, and it drops if the target was a decoy.
- Wiki effect-radius line is **550 and 600**. Heal radius 600 matches the bin. **550 does not match `MSRingRadius` 500.**

`FioraRHeal`, `FioraRBuff`, and `FioraRMark` have no numeric buff fields.

## Camille

Champion id 164. Bin root `Characters/Camille/CharacterRecords/Root`.

### Base stats

| Stat | Level 1 | Growth | Source |
|---|---|---|---|
| Health | 650 | 99 | bin and Data Dragon |
| Mana | 375 | 52 | bin hashes `{726ee5cd}` 375, `{6216bf7b}` 52. Match Data Dragon |
| Health regen | 1.7 per second | 0.16 per second | bin `1.7000000476837158` and `0.1599999964237213`. Data Dragon per 5 seconds: 8.5 and 0.8 |
| Mana regen | 1.63 per second | 0.15 per second | bin `{c4ab3550}` `1.6299999952316284`, `{3a509002}` `0.15000000596046448`. Data Dragon per 5 seconds: 8.15 and 0.75 |
| Armor | 35 | 4.5 | bin and Data Dragon. Wiki matches |
| Magic resist | 32 | 2.05 | bin growth `2.049999952316284` |
| Attack damage | 68 | 3.8 | bin `3.799999952316284`. Wiki `68 + 3.8`. **Data Dragon `attackdamageperlevel` is 0** |
| Move speed | 340 |  | bin and Data Dragon |
| Attack range | 125 |  | bin `attackRangeModifiable`. Data Dragon and wiki 125 |
| Attack speed | 0.644 | 2.5% | bin `attackSpeedModifiable` and `attackSpeedRatioModifiable` both `0.6439999938011169`. Growth `2.5`. Data Dragon `attackspeed` 0.644. Wiki base AS 0.644, bonus AS +2.5%, AS ratio N/A |
| Attack cast time | `0.30000001192092896` |  | `basicAttack.mAttackCastTime` |
| Attack total time | `1.5520000457763672` |  | `basicAttack.mAttackTotalTime` |
| Windup percent | 0.3 / 1.552 = 19.3299...% |  | wiki infobox prints `19.33%` |
| Attack delay offset | absent |  | not on the character record |
| Acquisition range | 600 |  | |
| Selection radius / pathing radius | 100 / 35 |  | wiki agrees. Wiki gameplay radius 65 was not in the bin. `selectionHeight` is 280 |
| Basic attack `spellCastTime` | `0.32464998960494995` |  | `CamilleBasicAttack2`, `CamilleBasicAttack3`, `CamilleBasicAttack4`, `CamilleCritAttack` |
| `CamilleQAttack.spellCastTime` | `0.3244999945163727` |  | slightly different from the other attacks |
| `CamilleQAttackEmpowered.spellCastTime` | `0.32464998960494995` |  | |
| Basic attack `missileSpeed` | 467 |  | those attack records, plus both Q attacks. No missile spec |

Q attacks set `mUseAutoattackCastTimeData`, `mConsideredAsAutoAttack` true, and `mPreCastLockoutDeltaTime` `0.30000001192092896`.

### Passive, Adaptive Defenses

Record `Characters/Camille/Spells/CamillePassiveAbility/CamillePassive`.

`ShieldDuration`: **2.0** seconds, every slot. Wiki matches.

`PassiveCooldown` is a `ByCharLevelBreakpointsCalculationPart`:

- `mLevel1Value` 14
- breakpoint level 7, `mAdditionalBonusAtThisLevel` -3
- breakpoint level 13, additional -3

Reading the same part type the way the stored breakpoints are written: 14, then 11 from level 7, then 8 from level 13. The wiki stat line is "14 / 11 / 8 (based on level)" and does not print the levels. The levels are the bin breakpoints.

`ShieldAmount` multiplies `mStat` **12** by a `ByCharLevelBreakpointsCalculationPart`:

- level-1 value `0.10000000149011612` (0.10)
- +0.05 at level 7
- +0.05 at level 13
- +0.05 at level 19

That is 10%, 15%, 20%, and 25% at those breakpoints. The wiki prints **10% / 15% / 20%** and does not list 25%. `mStat` 12 is not named in the file. Data Dragon and the wiki call the shield a percent of **maximum health**.

Separate buff objects exist with no numbers: `CamillePassiveShieldPhysical`, `CamillePassiveShieldMagic`, `CamillePassiveReady`, `CamillePassiveCooldown`. The type choice is not a number in the bin.

Wiki rules (not in the bin):

- The shield is physical or magic, chosen from the damage mix that champion has dealt to champions, compared with Camille's current armor and magic resist. An icon under the target's health bar shows which shield the next hit will grant.
- The cooldown starts when the shield expires or breaks, not when the attack lands.
- The attack must hit. Dodge, block, and blind do not start the cooldown.
- The wiki's arena note says the cooldown keeps scaling at level 19. The shield formula's level-19 breakpoint is in the base calculation, not only in a cherry override.

### Q, Precision Protocol

Record `Characters/Camille/Spells/CamilleQAbility/CamilleQ`. `mCastTime` 0.25, `spellCastTime` 0.25, `spellTotalTime` 1.0, `castFrame` 10, `missileSpeed` **20**. No `mMissileSpec`. This is not a missile. `castRange` 325, which matches Data Dragon and the plugin. Wiki cast time: none.

| | Full array | Tooltip ranks (indexes 1-5) |
|---|---|---|
| Cooldown `cooldownTime` | 9, 9, 8, 7, 6, 5, 5 | 9 / 8 / 7 / 6 / 5. Data Dragon and wiki match. `Cooldown.values` is the same array |
| Mana | 25 on all 6 | 25 |
| `TADRatio` | 0.15, 0.20, 0.25, 0.30, 0.35, 0.40, 0.45 | 20 / 25 / 30 / 35 / 40%. `BonusDamage` uses `mStat` 2 and data value `tADRatio`, with **no `mStatFormula`**. The value's name is `TADRatio`. The wiki says "% AD", not bonus AD |
| `MSBonus` | 0.20, 0.25, 0.30, 0.35, 0.40, 0.45, 0.50 | 25 / 30 / 35 / 40 / 45% |
| `MSDuration` | 1.0 | 1 second |
| `BonusAARange` | 50 | wiki: +50 range |
| `QEmpoweredAmp` | 2.0 | `EmpoweredBonusDamage` multiplies `BonusDamage` by this. Wiki: bonus damage is doubled on the empowered recast |
| `QRampUpTime` | **1.5** | minimum delay before the recast converts damage. Wiki matches |
| `QTotalRecastTime` | **3.5** | recast window. Wiki matches |
| `Q2Duration` | **2.0** | not named on the wiki. 3.5 minus 1.5 is 2.0. That arithmetic is noted, not a documented rule |

True-damage conversion, `mSpellCalculations.DamageConversionPercentage`:

- `ByCharLevelBreakpointsCalculationPart`
- `mLevel1Value` `0.4000000059604645` (0.40)
- `mInitialBonusPerLevel` `0.03999999910593033` (0.04)
- one breakpoint, `mLevel` 17, and **no `mAdditionalBonusAtThisLevel`**
- displayed as a percent

The wiki prints **40% to 100% (based on level)**. It does not print the 4% step. Adding 0.04 per level after level 1 reaches 1.00 at level 16 (0.40 + 15 * 0.04), and the only breakpoint stored is level 17. That reading fits the wiki's 40 to 100 range. The bin does not store a sentence that says "stops at level 16", so the per-level stop is an inference from the breakpoint plus the wiki range.

`CamilleQ2` is a second spell record:

- tags `Trait_AttackReset` (the parent Q's attack records are what the wiki says reset the timer; the basic-attack wiki lists Precision Protocol as an attack reset)
- `cooldownTime` 9.75, 9, 8.25, 7.5, 6.75, 6, 6. This does **not** match the tooltip cooldown. The wiki says the recast has no extra cost
- `missileSpeed` 20, `mCastTime` 0.25, `castRange` 325
- `mCoefficient` 0.5, `mCoefficient2` `1.559999942779541`
- unnamed `mEffectAmount` slots, in order: 1.5, 50, the same ratio ladder as `TADRatio` twice, 1.0, **0.55**, **0.03**, **0.80**, then two empty amounts. The 0.55, 0.03, and 0.80 are not named. UNKNOWN what they scale

Wiki timing that is not a named data value, except where a bin field happens to equal it:

- The first empowered attack must be used **within 4 seconds**. 4 is not in `CamilleQ.DataValues`.
- Recast becomes available **0.25 seconds** after the empowered attack is used. The spell's `mCastTime` and `spellCastTime` are 0.25, and the wiki stat line still says cast time none. The notes do not treat those as proven to be the same 0.25.
- The wiki calls the 1.5 second delay "fuzzy" by up to another 0.25 seconds, and says the second attack empowers if it starts after 1.5 seconds even when the recast input was earlier.
- Both attacks cannot critically strike. On-hit effects other than a spellblade special case do not enter the true-damage conversion. The conversion does not apply to structures. Not in the bin.

### W, Tactical Sweep

Record `Characters/Camille/Spells/CamilleWAbility/CamilleW`. Tags include `Trait_Melee_SmallWindup`, `Trait_AoE`, `Trait_ActiveHeal`. Targeting type `Direction`. This is a cone. There is **no `mMissileSpec`**. The spell still stores `missileSpeed` **1750**. The wiki counters line says "Projectile: Not Blocked". 1750's role is UNKNOWN. It is not a missile spec.

Cast timing: `spellCastTime` 0.25, `spellTotalTime` 1.0, `castFrame` 10, `mLineWidth` 100. Wiki cast time: none.

`ChargeDuration` data value: **0.75** seconds, every slot. The wiki says she sweeps **over 1.1 seconds** and is ghosted and unable to declare attacks during that time. 0.75 and 1.1 disagree. 1.1 was not found as a data value.

| | Full array | Tooltip ranks |
|---|---|---|
| `cooldownTime` | 15, 15, 14, 13, 12, 11, 11 | this array does **not** match the tooltip |
| `Cooldown.values` | 12.5, 12, 11.5, 11, 10.5, 10, 9.5 | indexes 1-5 are **12 / 11.5 / 11 / 10.5 / 10**. Data Dragon, the plugin `cooldownCoefficients`, and the wiki all match `Cooldown.values`, not `cooldownTime`. This is the only spell in either bin where those two fields differ |
| Mana | 50, 55, 60, 65, 70, 75 | 50 / 55 / 60 / 65 / 70 (indexes 0-4). The 75 is an extra rank |
| `BaseDamage` | 35, 60, 85, 110, 135, 160, 185 | 60 / 85 / 110 / 135 / 160 physical |
| `BADRatio` | 0.60 every slot | +60% bonus AD. Calculation uses `mStat` 2, `mStatFormula` 2 |
| `SlowPercentage` | 80 (stored as 80, not -0.8) | 80% slow |
| `SlowDuration` | 2.0 | decays over 2 seconds. Wiki matches |
| `OuterConeMaxHPDamage` | 0.065, 0.070, 0.075, 0.080, 0.085, 0.090, 0.095 | indexes 1-5: 7 / 7.5 / 8 / 8.5 / 9% max health. Wiki matches |
| `ADRequiredTooltipOnly` | 0.00025 | `OuterEdgeTooltip` adds bonus AD (`mStat` 2, `mStatFormula` 2) times this, shown as a percent. 0.00025 per 1 AD is 2.5% per 100 bonus AD. Wiki matches |
| `ADRequiredFor1PercentDamage` | 40 | 40 AD per 1%, which is the same 2.5% per 100 AD |
| `OuterConeHealingRatio` | 100 | wiki: heal for 100% of the outer bonus damage dealt to champions, post-mitigation |
| `MonsterDamageReduction` | 50 | non-epic monsters take 50% damage. Wiki matches |
| Monster cap | 300 | `MonsterHealthDamageCap` is the number 300. Wiki: the bonus max-health damage is capped at 300 against monsters |
| `BlastLength` | 650 | |
| `ConeAngle` | **35** | wiki angle stat is **70 degrees**. 35 * 2 = 70. The bin does not say "half angle". Both numbers are recorded |

`castRange` on the spell is 25000, with `castRangeDisplayOverride` 610. Data Dragon range is 610. The wiki effect radii are **325 and 650**. 650 matches `BlastLength`. 325 is half of 650 and is not its own data value. The wiki says the outer half of the cone is the part that slows, deals the max-health bonus, and heals.

Inner versus outer, in one place: the base physical damage hits the whole cone. The slow, the percent max-health damage, and the heal apply to the outer half. That split is the wiki and the data-value names (`OuterCone...`). The bin does not store a second angle for the inner half.

### E, Hookshot and the second dash

Parent record `Characters/Camille/Spells/CamilleEAbility/CamilleE`. Tags include `Trait_RecastOrReplaceSpell`, `PositiveEffect_MoveBlock`, `Trait_ImmobilizingCCAbility`. Targeting type `Direction`. `mCastTime` **0.25**. `castRange` 25000 with `castRangeDisplayOverride` **800**. Data Dragon range is 800. Wiki cast time: none. Mana 70. Cooldown `cooldownTime` 16, 16, 15, 14, 13, 12, 12, so tooltip ranks are 16 / 15 / 14 / 13 / 12.

Named data values, constant across slots unless noted:

| Name | Value | Wiki |
|---|---|---|
| `DashSpeed` | **1050** | wiki speed line is **1050 + 100% of move speed**. The +100% move speed is not in this data value |
| `E2LongDashRange` | 800 | doubled dash toward a champion |
| `E2ShortDashRange` | 400 | dash otherwise |
| `ECollisionRange` | 130 | wiki effect radius 130 |
| `WallHangDuration` | 1.0 | perch for 1 second |
| `KnockupDuration` | 0.75 | stun 0.75 seconds |
| `ASDuration` | 5 | 5 seconds |
| `EMinionMonsterGhostDuration` | **3.0** | wiki says non-champions she passes through are ghosted for **4 seconds**. Disagree |
| `BaseDamage` | 30, 60, 90, 120, 150, 180, 210 | tooltip ranks 60 / 90 / 120 / 150 / 180 |
| `BADRatio` | 0.75 | +75% bonus AD (`mStat` 2, `mStatFormula` 2) |
| `ASBuff` | 0.35, 0.40, 0.45, 0.50, 0.55, 0.60, 0.65 | tooltip ranks 40 / 45 / 50 / 55 / 60% |

#### The hook is a missile

Three missile records, each with `mMissileSpec` type `MissileSpecification`, movement type `FixedSpeedMovement`, `mCastType` 3, behaviors `CastOnHit` and `DestroyOnMovementComplete`, `mTracksTarget` false:

| Record | Start bone | Speed | Width |
|---|---|---|---|
| `CamilleEMissile` | `C_Buffbone_Glb_Center_Loc` | **1400** (`missileSpeed` and `movementComponent.mSpeed`) | `mMissileWidth` 30, `mLineWidth` 30 |
| `CamilleELeftMissile` | `L_Buffbone_Thigh_Cylinder` | 1400 | 30 |
| `CamilleERightMissile` | `R_Buffbone_Thigh_Cylinder` | 1400 | 30 |

All three: `castRange` **1100**, `castRangeDisplayOverride` **925**, `castRadius` 210, `mTargetHeightAugment` -125, `luaOnMissileUpdateDistanceInterval` 51.

The wiki Hookshot speed is **1400**, which matches the missile. The wiki width is **100**, which matches neither 30 nor a field on the parent E spell (the parent has no `mLineWidth`). Width disagrees.

Classification: the grapple is a missile (three missiles, center plus two side missiles), not a line skillshot and not the dash. The dash is a separate record, `CamilleEDash2`, with no missile spec. `CamilleEDash1` and `CamilleEOnWall` have no spell numbers.

Wall detection range: there is no data value named wall range. The parent display range is 800. The missile travel cap stored on the missile is `castRange` 1100, with a display override of 925. Which of those is the distance scanned for terrain is UNKNOWN. The wiki only prints target range 800 for the hook.

Second dash, from `DashSpeed` and the range values, plus the wiki:

- Speed in the bin: 1050 flat. Wiki: 1050 plus 100% of current move speed. The modifier is wiki-only.
- Range 400, or 800 toward an enemy champion (`E2ShortDashRange`, `E2LongDashRange`). `CamilleEDash2.castRange` is 800 and `castRangeDisplayOverride` is 400, which matches the two lengths.
- Collision radius 130.
- On champion collision: stop, stun and knock back nearby champions for 0.75 seconds, then grant the attack speed buff for 5 seconds.
- Wiki: the long-range extension applies to enemy champions within **1400 units**, while the indicator only shows out to 800. A 1400 **distance** is not a data value. 1400 in the bin is the missile **speed**. Do not collapse those into one number without a source. The wiki is the source for the 1400-unit champion check.

Crowd control on the dashes, from the wiki (the bin tag `PositiveEffect_MoveBlock` is not, by itself, a description of immunity):

- The hookshot dash **can be knocked down** by immobilizing or polymorphing crowd control. It can be cast while rooted, but not while grounded. She still attaches if she is immobilized after the shot is out. Sleep not counting is called a bug on the wiki.
- Wall Dive **does not have crowd-control immunity**. It is disabled while immobilized, grounded, or rooted. Knockdown interrupts it. The wiki says displacement immunity will not stop the stun from landing.
- While she is attached to the wall, Precision Protocol and Tactical Sweep can be cast. The ultimate cannot. Flash and Recall interrupt the bind. Movement or an attack order starts the second dash.

### R, The Hextech Ultimatum

Record `Characters/Camille/Spells/CamilleRAbility/CamilleR`. Tags include `Trait_Ultimate`, `Trait_Untargetable`, `Trait_KnockBack`, `PositiveEffect_MoveBlock`, `Trait_ImmobilizingCCSpell`. `cantCastWhileRooted` true. `mCastTime` 0.25. `castRange` 475, matching Data Dragon and the wiki. Mana 100. `missileSpeed` **1200**. `CamilleRTether` also has `missileSpeed` 1200 and `mCoefficient` 1.5. Neither record has a `mMissileSpec` in the fields dumped. This is not stored as a missile.

| | Full array | Ranks (indexes 1-3) |
|---|---|---|
| Cooldown | 140, 140, 115, 90, 0, 0, 70 | 140 / 115 / 90. Data Dragon and wiki match |
| `RDuration` | 1.75, 2.5, 3.25, 4.0, 4.75, 5.5, 6.25 | **2.5 / 3.25 / 4** seconds. Wiki zone duration matches |
| `RPercentCurrentHPDamage` | 2, 4, 6, 8, 10, 12, 14 | **4 / 6 / 8**. Stored as whole numbers, not 0.04. Wiki: that percent of **current** health as bonus magic damage on attacks against the trapped champion. `ROnHitDamage` exists and has no values |
| `RCircleRadius` | 425 | wiki effect radius 425 |

Untargetable duration: **not a data value**. The tag `Trait_Untargetable` is present. The wiki says she is untargetable and has displacement immunity for a leap that **always lasts 0.5 seconds**, tracks the target, and lands even if the target moved, unless the leap is cancelled. Cancellation on the wiki: target becomes untargetable, dies, or moves 2000 or more units away. 0.5 and 2000 were not found as data values on `CamilleR`. The bin's 1200 speed and the wiki's fixed 0.5 second leap are different descriptions. Both are recorded. A tracked leap with a fixed duration would not be a constant 1200 speed. The file does not say the 1200 is unused.

Zone rules from the wiki, checked against the bin where a number exists:

- Radius 425 (bin). Duration 2.5 / 3.25 / 4 (bin indexes 1-3).
- Other enemies are knocked to the edge, not through terrain. Wiki knockaway speed **1000**. 1000 was not found on the R spell. The tether missile speed 1200 is a different field.
- The trapped champion cannot leave by dashing, blinking, or being displaced. If they are outside, they are pulled back to the center. The boundary is not terrain.
- If Camille leaves the area or dies, the zone ends **within 1 second** (wiki). There is no 1-second leave timer in `DataValues`.
- The zone ends immediately if the target is dragged by Urgot's ultimate (wiki wording: Fear Beyond Death). It ends if the target enters resurrection, and it does not end just because Camille does.
- The leap interrupts channels. Wiki: knockdown does not interrupt the leap, and grounded disables the cast. She cannot act during the leap.

## Disagreements, gathered

These are the places a tooltip and the bin do not say the same thing. The bin column is the gameplay record. The other column is a tooltip, the client plugin, or the wiki.

| Topic | Bin | Other source |
|---|---|---|
| Fiora and Camille AD growth | 3.3 and 3.8 | Data Dragon `attackdamageperlevel` 0. Wiki matches the bin |
| Fiora passive identify range | `castRange` 1100 | wiki radii 1200, 1350, 250 |
| Fiora passive move speed duration | 2.0 | wiki decay 1.85 |
| Fiora Q dash distance | no cast range on the spell | Data Dragon, plugin, and wiki: 400. Wiki stab range 420 matches `castRadiusSecondary` |
| Fiora Q dash speed | absent | wiki: 1100 + 350% bonus move speed, cap 1600, or +300% with floor 850 |
| Fiora Q cast time | `spellCastTime` -0.375, `spellTotalTime` -1.5 | wiki: none. Meaning of the negative values UNKNOWN |
| Fiora W displayed range | spell display override 750; missile display override 900; missile cast range 5000 | Data Dragon 750. Wiki 900 |
| Fiora W width | spell line 95; missile 70 | wiki 140 |
| Fiora W slow | move slow 50%, attack slow 25% | wiki prose says slowed and crippled by 25%. Data Dragon's tooltip template uses both percents, so it agrees with the bin |
| Fiora W block percents | 3% and 15% data values | tooltip and wiki describe a full parry. Role of the two percents UNKNOWN |
| Fiora E buff duration | 3 | wiki window 4. Bonus range +25 is wiki-only |
| Fiora E `missileSpeed` 1200 | stored, no missile spec, targeting Self | wiki describes no projectile |
| Fiora R near radius | 500 | wiki effect radii 550 and 600. Heal radius 600 matches |
| Fiora arena vital ratio | cherry ratio 0.0002 (2% per 100 AD) | wiki arena note says 3% per 100 AD |
| Camille W cooldown | `cooldownTime` 15, 15, 14, 13, 12, 11, 11 and `Cooldown.values` 12.5, 12, 11.5, 11, 10.5, 10, 9.5 | tooltip uses `Cooldown.values` indexes 1-5 |
| Camille W angle | `ConeAngle` 35 | wiki 70 degrees |
| Camille W charge | `ChargeDuration` 0.75 | wiki sweep 1.1 seconds |
| Camille W `missileSpeed` | 1750, no missile spec | wiki: not a projectile |
| Camille E hook width | missile width 30 | wiki width 100 |
| Camille E dash speed | `DashSpeed` 1050 flat | wiki adds 100% move speed |
| Camille E ghost duration | 3 | wiki 4 |
| Camille E wall scan distance | missile `castRange` 1100 and display override 925; parent display range 800 | no named wall-detection value. UNKNOWN which distance is the scan |
| Camille Q conversion | 0.40 + 0.04 per level, breakpoint level 17 | wiki displays 40% to 100% and does not print the step |
| Camille R leap | `missileSpeed` 1200, no missile spec, no duration field | wiki: untargetable tracked leap of 0.5 seconds, not a missile |
| Camille passive shield at level 19 | another +5% breakpoint (would be 25%) | wiki prints 10/15/20 only |
| Attack speed ratio | both champions store a ratio equal to base attack speed | wiki infobox says N/A |

## UNKNOWN, and where it was looked up

- Fiora Q dash speed in the gameplay bin. Looked through `FioraQ` and the whole `fiora.bin.json` for `DashSpeed`, `missileSpeed`, and a 400 cast range. The client range 400 is real (Data Dragon and plugin). The speed formula is wiki-only.
- Meaning of negative `spellCastTime` / `spellTotalTime` on Fiora Q. Not explained on https://wiki.leagueoflegends.com/en-us/Attack_speed in the cast-time section that was read.
- Fiora vital angle, side-selection RNG, 1.75 second arm time, and 13.25 second linger. Wiki only.
- Fiora W's 0.5 second delay before the missile fires. Wiki only. Bin has `ParryDuration` 0.75 and `mCastTime` 0.01.
- Fiora W `SmallBlockPercent` and `BigBlockPercent` gameplay use.
- Fiora E's +25 range and 4 second window, versus bin duration 3.
- Fiora R heal tick interval (wiki 0.25), `HealDurationExtension` 1, empty `MinHealDuration`, and `PassiveAS`.
- Camille shield `mStat` 12's name inside the file. Tooltip says maximum health.
- Camille Q first-attack window of 4 seconds, and the unnamed Q2 effect amounts 0.55, 0.03, and 0.80.
- Whether Camille Q `missileSpeed` 20 or W `missileSpeed` 1750 is read. No missile spec on either.
- Camille E wall-detection distance, as a single chosen number. Candidates in the file are 800, 925, and 1100, and they are not labeled as the scan.
- Camille E dash's +100% move speed term. Not in `DashSpeed`.
- Camille R untargetable duration and knockaway speed in the bin. Wiki says 0.5 seconds and knockaway 1000. Bin has missile speed 1200 and no duration.
- `attackDelayOffset` for both champions. The field is absent. Windup percent was computed from `mAttackCastTime / mAttackTotalTime` and matches the wiki infobox.
