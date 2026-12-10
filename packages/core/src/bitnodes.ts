/**
 * Destroying a BitNode (#175, M3's eleventh slice): w0r1d_d43m0n's backdoor, then the next BitNode. Shared by the
 * in-game code and the brain. The constants are plain literals, as in deploy-layout.ts.
 */
import { WORLD_DAEMON } from "./cloud-servers.ts";

/** Home worker: destroys the BitNode through the game's page. */
export const DESTROY_BITNODE_WORKER_NAME = "destroy-bitnode.js";

/** The BitNodes a destroy can enter: 1 to this (`BitNode/Constants.ts:1`, `validBitNodes`). */
export const BITNODE_COUNT = 15;

/** Whether `value` is a BitNode a destroy can enter: a whole number from 1 to 15. */
export function isBitNodeNumber(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) >= 1 && (value as number) <= BITNODE_COUNT;
}

/** The augmentation whose install links w0r1d_d43m0n to The-Cave (`Prestige.ts:174-182`). */
export const THE_RED_PILL = "The Red Pill";

/** w0r1d_d43m0n as a destroy needs it, once it's reachable. */
export interface WorldDaemonStanding {
  rooted: boolean;
  hackingLevel: number;
  /** Its `requiredHackingSkill`: 3000 × the BitNode's `WorldDaemonDifficulty` (`Server/ServerHelpers.ts:383-385`). */
  requiredHackingLevel: number;
}

/**
 * The Black Ops a destroy can go by (#398): all of them done (`numberOfBlackOperations`,
 * `Bladeburner/data/BlackOperations.ts:735`, the 21 of core's `BLADEBURNER_BLACK_OPS`).
 */
export const BLACK_OPS_COUNT = 21;

/**
 * Why w0r1d_d43m0n can't be destroyed now, or null: worded once, for the brain's guard and every backend (§5.6).
 * `standing` is null while it isn't reachable: with no network links before The Red Pill is installed, no NS call
 * sees it (`NetscriptFunctions.ts:1051-1055`). Then root and the hacking level, as the terminal's `backdoor` checks
 * them (`Terminal/commands/backdoor.ts:23-32`) and Singularity's `destroyW0r1dD43m0n` (`Singularity.ts:1170-1175`).
 * Or (#398) the Black Ops: Singularity's destroy takes either, all 21 done in place of the hacking level and root
 * (`Singularity.ts:1176-1183`), as the Black Ops page's button does (`Bladeburner/ui/BlackOpPage.tsx:39-52`).
 * `blackOpsDone`, the count done, or null where it isn't read (no Bladeburner): with it, a problem says both routes.
 */
export function worldDaemonProblem(
  standing: WorldDaemonStanding | null,
  blackOpsDone: number | null = null,
): string | null {
  if (blackOpsDone !== null && blackOpsDone >= BLACK_OPS_COUNT) return null;
  const hacking = redPillRouteProblem(standing);
  if (hacking === null || blackOpsDone === null) return hacking;
  return `${hacking}; and ${blackOpsDone} of the ${BLACK_OPS_COUNT} Black Ops done`;
}

/** The Red Pill's route's part of `worldDaemonProblem`: reachable, rooted, the hacking level. */
function redPillRouteProblem(standing: WorldDaemonStanding | null): string | null {
  if (standing === null) return `${WORLD_DAEMON} isn't reachable: ${THE_RED_PILL} isn't installed`;
  if (!standing.rooted) return `no root access on ${WORLD_DAEMON} (NUKE.exe first)`;
  if (standing.hackingLevel < standing.requiredHackingLevel) {
    return `hacking level ${standing.hackingLevel}: ${WORLD_DAEMON} needs ${standing.requiredHackingLevel}`;
  }
  return null;
}

/**
 * A BitNode's win route (#398): The Red Pill's (w0r1d_d43m0n's hacking level) or the Black Ops'. In BN6 and BN7 the
 * rules offer the Black Ops alone (#359): The Red Pill's is hopeless there by the formulas (w0r1d_d43m0n at hacking
 * 6,000 at a level multiplier of 0.35, `NO_WIN_ROUTE`'s note), and the planner's estimates of both say so
 * (`chooseWinRoute`, ./bladeburner-route.ts). On this route the Red Pill's holds, levelling and A8's Red Pill path are
 * off. Elsewhere The Red Pill's.
 */
export type WinRoute = "redPill" | "blackOps";

/** The BitNodes whose win route is the Black Ops (#398, #411): BN6 and BN7, each skipped while past the bar. */
export const BLACK_OPS_ROUTE_BITNODES: readonly number[] = [6, 7];

/** `bitNode`'s win route (#398). */
export function winRouteOf(bitNode: number): WinRoute {
  return BLACK_OPS_ROUTE_BITNODES.includes(bitNode) ? "blackOps" : "redPill";
}

/**
 * The BitNode multipliers on the prices the brain pays (#321), by the game's names: home RAM's
 * (`PlayerObjectServerMethods.ts:38`) and cloud servers' (`Server/ServerPurchases.ts:23-42`, `:96-98`).
 */
export interface BitNodePriceMultipliers {
  HomeComputerRamCost: number;
  CloudServerCost: number;
  CloudServerSoftcap: number;
  CloudServerLimit: number;
  CloudServerMaxRam: number;
}

/** The defaults (`BitNode/BitNodeMultipliers.ts:115-140`): BN1's (`BitNode/BitNode.tsx:572-574`). */
const DEFAULT_PRICE_MULTIPLIERS: BitNodePriceMultipliers = {
  HomeComputerRamCost: 1,
  CloudServerCost: 1,
  CloudServerSoftcap: 1,
  CloudServerLimit: 1,
  CloudServerMaxRam: 1,
};

/**
 * The BitNodes core has the prices of (#321, #323: the campaign's order; BN2 since #334; BN6 and BN7 since #367): BN2,
 * BN4, BN5, BN6 and BN7 set only the softcap among the prices (`BitNode.tsx:575-597`: 1.3; `:633-661`, `:663-693`:
 * 1.2; `:694-727`, `:728-769`: 2).
 */
const BITNODE_PRICE_MULTIPLIERS: Readonly<Record<number, BitNodePriceMultipliers>> = {
  1: DEFAULT_PRICE_MULTIPLIERS,
  2: { ...DEFAULT_PRICE_MULTIPLIERS, CloudServerSoftcap: 1.3 },
  4: { ...DEFAULT_PRICE_MULTIPLIERS, CloudServerSoftcap: 1.2 },
  5: { ...DEFAULT_PRICE_MULTIPLIERS, CloudServerSoftcap: 1.2 },
  6: { ...DEFAULT_PRICE_MULTIPLIERS, CloudServerSoftcap: 2 },
  7: { ...DEFAULT_PRICE_MULTIPLIERS, CloudServerSoftcap: 2 },
};

/** `bitNode`'s price multipliers, or null for a BitNode the brain doesn't know them in yet: it buys neither there. */
export function bitNodePriceMultipliers(bitNode: number): BitNodePriceMultipliers | null {
  const multipliers = BITNODE_PRICE_MULTIPLIERS[bitNode];
  return multipliers === undefined ? null : { ...multipliers };
}

/**
 * The BitNode multipliers on hacking the brain's formulas need (#321) that the snapshots don't carry, nor Singularity
 * read without SF5 (`getBitNodeMultipliers`): the share of money a hack thread takes, `hacking_money` ×
 * `ScriptHackMoney` (`Hacking.ts:53-54`); a thread's exp, `hacking_exp` × `HackExpGain` (`Hacking.ts:37`); since #334, a
 * grow's growth, `hacking_grow` × `ServerGrowthRate` (`Server/formulas/grow.ts:22-28`), and the level, `mults.hacking` ×
 * `HackingLevelMultiplier` (`PersonObjects/Person.ts:60-63`). The brain folds them into the player's `hacking_money`,
 * `hacking_exp`, `hacking_grow` and `hacking` where it reads the player, so every formula on those (the hack loop's
 * threads, the batcher's plan and level forecast, the ceilings) is the game's.
 */
export interface BitNodeHackingMultipliers {
  ScriptHackMoney: number;
  HackExpGain: number;
  ServerGrowthRate: number;
  HackingLevelMultiplier: number;
}

/** The defaults (`BitNode/BitNodeMultipliers.ts`): BN1's, 1 each. */
const DEFAULT_HACKING_MULTIPLIERS: BitNodeHackingMultipliers = {
  ScriptHackMoney: 1,
  HackExpGain: 1,
  ServerGrowthRate: 1,
  HackingLevelMultiplier: 1,
};

/**
 * The BitNodes core has the hacking multipliers of (#321, #323, #334, #367): BN1's the defaults, BN2's, BN4's, BN5's,
 * BN6's and BN7's their own (`BitNode/BitNode.tsx:575-597`: `ServerGrowthRate` and `HackingLevelMultiplier` 0.8;
 * `:633-661`: `ScriptHackMoney` 0.2, `HackExpGain` 0.4; `:663-693`: 0.15 and 0.5; `:694-727`: `ScriptHackMoney`
 * 0.75, `HackExpGain` 0.25, `HackingLevelMultiplier` 0.35; `:728-769`: the same, but `ScriptHackMoney` 0.5). Their
 * other multipliers on hacking (`ServerWeakenRate`, `HackingSpeedMultiplier`, `ScriptHackMoneyGain`) are 1 in all six.
 * What they set on the servers (`ServerMaxMoney`, `ServerStartingMoney` and `ServerStartingSecurity`) the snapshots
 * read.
 */
const BITNODE_HACKING_MULTIPLIERS: Readonly<Record<number, BitNodeHackingMultipliers>> = {
  1: DEFAULT_HACKING_MULTIPLIERS,
  2: { ...DEFAULT_HACKING_MULTIPLIERS, ServerGrowthRate: 0.8, HackingLevelMultiplier: 0.8 },
  4: { ...DEFAULT_HACKING_MULTIPLIERS, ScriptHackMoney: 0.2, HackExpGain: 0.4 },
  5: { ...DEFAULT_HACKING_MULTIPLIERS, ScriptHackMoney: 0.15, HackExpGain: 0.5 },
  6: { ...DEFAULT_HACKING_MULTIPLIERS, ScriptHackMoney: 0.75, HackExpGain: 0.25, HackingLevelMultiplier: 0.35 },
  7: { ...DEFAULT_HACKING_MULTIPLIERS, ScriptHackMoney: 0.5, HackExpGain: 0.25, HackingLevelMultiplier: 0.35 },
};

/**
 * `bitNode`'s hacking multipliers, or null for a BitNode the brain doesn't know them in yet: there it takes BN1's, said
 * by `bitNodeAssumptions` (the brain's log line and the run report), never silently.
 */
export function bitNodeHackingMultipliers(bitNode: number): BitNodeHackingMultipliers | null {
  const multipliers = BITNODE_HACKING_MULTIPLIERS[bitNode];
  return multipliers === undefined ? null : { ...multipliers };
}

/** "BN1", "BN1 and BN4", "BN1, BN2, BN4 and BN5": BitNodes in words. */
export function listedBitNodes(bitNodes: readonly number[]): string {
  const names = bitNodes.map((bitNode) => `BN${bitNode}`);
  return names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

/** The BitNodes core knows (#367): those it has both the hacking multipliers and the prices of, in order. */
export function knownBitNodes(): number[] {
  return Object.keys(BITNODE_PRICE_MULTIPLIERS)
    .map(Number)
    .filter((bitNode) => bitNodeHackingMultipliers(bitNode) !== null)
    .sort((a, b) => a - b);
}

/**
 * The BitNodes core knows that the brain has no win route in yet (#367): a BitNode is playable only with one. BN6's and
 * BN7's is the 21 Black Ops (Bladeburner's epic, #359). The Red Pill's is hopeless there: w0r1d_d43m0n at hacking
 * 6,000 (3,000, `Server/data/servers.ts:1536`, × `WorldDaemonDifficulty` 2, `Server/ServerHelpers.ts:383-385`) at a
 * level multiplier of 0.35 (`BitNode.tsx:694-769`), 17,143 at ×1, against BN4's 9,000. BN6's is built (B6, #398), and
 * its installs (B7, #404), but BN6 is played only once the route's estimate with installs is within the campaign's bar:
 * ×2 the slowest destroy measured so far (BN4.1's 27 h 5 min online, the campaign report of 2026-11-12), 54 h 10 min.
 * The estimate counts the competence's growth along the route since #408 (./bladeburner-growth.ts: the skills from the
 * rank, the stats from the actions, the levels from the successes). At B7's BN6.1 states (rank 0, no skills) it is
 * 98.2 h at combat 100 and 78.6 h at 300; with the Bladeburners faction's whole shop installed, 67.7 h at combat 100
 * (its rebuild half an hour) and 104.8 h at 300 (its rebuild 42 h, so keeping's 78.6 h is the better); with every
 * augmentation in the game that moves the route's multipliers, an upper bound (BigD's Big ... Brain among them, sold by
 * no faction in BN6, and none of their prices counted), 31.0 h (core's bladeburner-growth.test.ts). The shop is priced
 * at rank 0 with neither its reputation (the Bladeburners faction's, earned by the rank) nor its money counted, so
 * installed at once: optimistic, which only strengthens "past the bar". So 67.7 h at best, ×1.25 the bar: still past
 * it. What's left, each a later slice's: the other factions' augmentations that move the route (the upper bound's
 * 31 h) and the money for them; more than one install; the Black Ops' own chances (B3's rule buys the skills for the
 * actions' rank a second, so the last Black Ops run at 5% and their attempts are a large part of the route); teams.
 *
 * BN7's (B8, #411) is the same route at BN7's multipliers (`BitNode.tsx:728-769`). Those the route reads: the rank
 * gained, `BladeburnerRank` 0.6 (`:756`; `Bladeburner/Formulas.ts:13`, `:22`, `:25`, the losses unscaled, so the
 * Bladeburners' reputation, 2 × the rank gained, `:46-49`, comes slower by time, not by rank); the skills' cost,
 * `BladeburnerSkillCost` 2 (`:757`; `Bladeburner/Skill.ts:76-80`, `:122`); the augmentations' money, ×3
 * (`AugmentationMoneyCost`, `:745`; `Augmentation/AugmentationHelpers.ts:136`, `:157`), their reputation ×1. Core has
 * each (`bladeburnerRankMultiplierOf`, `bladeburnerSkillCostMultiplierOf`, `augmentationBitNodeMultipliers`), and the
 * brain's route, its grown estimate, B3's skills and B7's installs take them by the BitNode; the rest of the row is
 * BN6's but for `ScriptHackMoney` 0.5, the 4S data's ×2 and Stanek's, none read by the route (brain's
 * bladeburner-bn7-parity.test.ts checks every multiplier of both against the engine, and says why for each the route
 * doesn't read). At a BN7.1 start (rank 0, combat 100 and 300 at SF1.3's ×1.28: the campaign enters BN7.1 without SF6
 * while BN6 is skipped) the grown estimate is 183.7 h at combat 100 and 143.5 h at 300 as is (BN6's 98.2 h and
 * 78.6 h: the rank ×0.6 and the skills ×2 only lengthen it); with the Bladeburners' shop installed, B7's choice with
 * #406's margin, 108.9 h at combat 100 (its rebuild half an hour) and 139.6 h at 300 (its rebuild 42 h); with every
 * augmentation that moves the route, the upper bound (BigD's Big ... Brain among them, sold by no faction in BN7, and
 * none of their prices, ×3 here, counted), 40.5 h (core's bladeburner-growth.test.ts). The shop priced as BN6's (at
 * rank 0, neither its reputation nor its money ×3 counted): optimistic, which only strengthens "past the bar". So
 * 108.9 h at best, ×2.0 the bar: unplayable. What's left is BN6's list, with the money ×3 and the rank ×0.6 on each.
 *
 * Both read through a range (#411's ruling 4): the grown estimate prices each contract's and operation's chance at the
 * true population, recovered from the next Black Op's range read (core's `bladeburnerPricedInput`), so the figures
 * above, at the true population, are the reasons'. Since #415 B3's rule spends the points at those chances too, as the
 * brain runs it, so read through an undercount (the estimate 0.6× the truth) or seed 1's overcount (1.42×) the figures
 * are the truth's to 1e-4 (core's bladeburner-growth.test.ts; under #411's low-end spending they moved, BN7's 183.7 h to
 * 370.5 h at the overcount). So BN6 67.7 h at best and BN7 108.9 h, both past the bar (54.2 h): unplayable.
 *
 * Since #418 the grown estimate carries the six cities (./bladeburner-drift.ts): the actions' chaos and population, the
 * random events' mean, Diplomacy's time holding the chaos worked at 50, B4's city chosen again. At the same states,
 * the six cities each at the tests' 1e9, 50 communities and no chaos: BN6 155.5 h at combat 100 and 134.8 h at 300 as
 * is, the shop 113.6 h at 100 (installed) and keeping's 134.8 h at 300; BN7 218.6 h and 210.6 h as is, the shop 182.6 h
 * at 100 (installed) and keeping's 210.6 h at 300 (#418's review: the chaos from 0, the riots' way out of the clamp,
 * and Raid's communities near 0 priced; its round 4, moved Raid an attempt at a time in the rule and the estimate,
 * re-stated by #420: #418 stated 152.4 h, 115.6 h, 218.8 h and 179.8 h from before it). The rise is the riots' (the
 * chaos's mean outruns the decay over 1.08 in every city not worked, so the brain stays in the one its Diplomacy
 * holds) and the city's population drained there. So BN6 113.6 h at best (×2.10 the bar) and BN7 182.6 h (×3.37):
 * unplayable.
 *
 * Since #423 the grown estimate's route is replayed 200 times under the game's draws and re-priced, first-order (core's
 * ./bladeburner-replays.ts): the mean path carries each city's chaos at its mean, which rules out cities the draws
 * leave workable (the chance convex in the chaos). Where the replays pass the gate (at most 1% at the rate's fallback,
 * the error within 3.9%, no climb step outside the ratios measured, ×0.08342624096023106 to ×6.600987476314665; a
 * Black Op's rebuilds at the mean path's rate, #423's ruling 11), on all 10 seed series of #423's ruling 8: BN6 76.8 h
 * at best (the shop, combat 100: ×1.42 the bar; keeping's 118.5 h, both passing on all 10). BN7's shop route's
 * replays decline on Linux CI on all 10 series and pass 9 of 10 on Windows (#423's ruling 12a: one step's ratio sits on
 * the most bound, 5e-8 past it on Linux, ruling 9's `**` drift): unstable across seed series and machines, so it is
 * stated by its mean path, 182.6 h (×3.37); keeping's replays decline on all 10, so B7 compares the two by the mean path's 218.6 h
 * and 182.6 h. Both past the bar: unplayable, BN6 nearer.
 *
 * Since #428 the mean path works a mix's Raid in its own city, the best with a community, and the rest in theirs, as the
 * brain does over its readings (B4 moves the whole plan, one action, each reading: Raid where it can run) and as the
 * rule's pricing and the replays already did: until then it moved the whole mix to the most-factor city, where 61% of
 * the Raid-mixed time had no community, Raid's share earning nothing there (pooled over the pilot's BN6 solves, about
 * 1,067 h, not one route's). Since #428's ruling 3 the mix's Raid city is chosen before a step and carried to the next;
 * since its ruling 4 Raid's attempts go where B4 and the game send them: those where its city has a community there,
 * the rest down B4's order to the cities that have one, each share's effects in its own city, none with none anywhere
 * (as the game and the replays have it); since its ruling 5 every city a share fell into is held at Diplomacy's
 * ceiling at the chunk's end, as Raid's own city is, and since its ruling 6 before B4's move. The mean paths: BN6
 * 105.2 h as is and 73.5 h installing now (were 155.5 h and 113.6 h before #428), BN7 225.0 h and 126.4 h. The gate on
 * the 10 seed series, the same verdicts on Windows and Linux CI: BN6's best case passes on all 10, 68.8 h at best
 * first-order on its replays with the install's rebuild (68.81 ± 0.89 h on the first series; ×1.27 the bar);
 * keeping's replays decline on 9 of 10, so it is stated by its mean path, 105.2 h; BN7's two decline on all 10, so
 * stated by their mean paths, 126.4 h at best (×2.33). BN6's two have series within one fallback of the bound, so their
 * counts are printed, not asserted (#428's ruling 5). B7 installs in both, on all 10 series: by the mean paths (BN6
 * 73.5 h installing now against 105.2 h; BN7 126.4 h against 225.0 h), by the replays on BN6's tenth (69.9 h against
 * 107.0 h). Both past the bar: unplayable, BN6 nearer.
 */
const NO_WIN_ROUTE: ReadonlyMap<number, string> = new Map([
  [
    6,
    "no win route yet: the Black Ops' grown estimate is past the campaign's bar even with the Bladeburners' shop installed (#428: 68.8 h at best, first-order, the bar 54.2 h)",
  ],
  [
    7,
    "no win route yet: the Black Ops' grown estimate at BN7's multipliers is past the campaign's bar even with the Bladeburners' shop installed (#428: 126.4 h at best by its mean path; its route's replays declined on all 10 series on both machines; the bar 54.2 h)",
  ],
]);
/** Why BN7 is skipped (#367, #398, #411): the Black Ops' grown estimate at its multipliers past the bar, the shop in. */
export const BITNODE_NO_WIN_ROUTE_REASON = NO_WIN_ROUTE.get(7) as string;
/** Why BN6 is skipped (#398, #404, #408): the Black Ops' grown estimate past the campaign's bar, the shop installed. */
export const BITNODE_BLACK_OPS_ESTIMATE_REASON = NO_WIN_ROUTE.get(6) as string;

/** The BitNodes the brain plays (#323): those core knows (`knownBitNodes`) with a win route (#367), in order. */
export function playableBitNodes(): number[] {
  return knownBitNodes().filter((bitNode) => !NO_WIN_ROUTE.has(bitNode));
}

/**
 * Why the brain can't play `bitNode` yet (#323), short, from what core lacks of it, or null where it can: the
 * campaign's order skips it, and says so. Core's tables first, then (#367) the win route.
 */
export function bitNodeUnplayableReason(bitNode: number): string | null {
  const missing = [
    ...(bitNodeHackingMultipliers(bitNode) === null ? ["hacking multipliers"] : []),
    ...(bitNodePriceMultipliers(bitNode) === null ? ["prices"] : []),
  ];
  if (missing.length > 0) return `no ${missing.join(" or ")} yet`;
  return NO_WIN_ROUTE.get(bitNode) ?? null;
}

/**
 * What the brain takes as BN1's in `bitNode` though the game may have it otherwise (#321): worded, for the brain's log
 * line and the run report, a known risk each until a slice models it. None in the BitNodes core knows (BN1, BN2, BN4,
 * BN5, BN6 and BN7, `knownBitNodes`), whose prices and hacking multipliers it has.
 */
export function bitNodeAssumptions(bitNode: number): string[] {
  if (knownBitNodes().includes(bitNode)) return [];
  return [
    `BitNode ${bitNode}'s multipliers: the brain knows those of ${listedBitNodes(knownBitNodes())} only, so it ` +
      "buys no home RAM or cloud servers here, and its hacking takes BN1's (each multiplier on it 1)",
  ];
}
