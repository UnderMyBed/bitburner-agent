// Levelling (#336, planner v0's first decision, owner decision 67): once The Red Pill is installed and w0r1d_d43m0n
// rooted, with only its hacking level missing (A8's path, ./world-daemon.ts: `worldDaemonPath`'s `daemon`), the
// planner chooses among the rules' three candidates by their estimated time to the level (core's levelling.ts): (a)
// batching for money as now, (b) levelling mode, grow or weaken loops on the server, and with the operation, earning the
// most experience a thread-second (the hack loop's hosts and home's RAM beyond what it keeps), (c) NeuroFlux Governor's
// levels the money buys (A6's count) and (#355) A6's set that adds to levelling, an install,
// w0r1d_d43m0n rooted again, then levelling mode, and (#380) (d) batching for the money A6's ladder prices the set and
// more levels at (core's `neuroFluxLadder`), then (c) with them. The least wins, with hysteresis (core's
// `chooseLevelling`).
// - The rates are fitted online (decision 67's "adapt on the fly"): (a) is the experience a second measured while
//   batching; (b) the formula's prediction for the RAM sent times the factor fitted from the rate measured in
//   levelling mode while its loop runs, 1 until measured (optimistic); (c) at (b)'s factor. Each measurement starts once
//   a mode has settled (the brain's first update too): the operations of the one before landed, and the first weaken
//   at the target's security. An install resets them all. (d)'s income (#380) is measured with (a)'s rate, over the
//   same window while the batcher runs (money or (d)): the money's rises in the medium snapshots (as the hack loop's
//   income, `HackLoopIncome`, ./cloud-servers.ts), kept through levelling mode, which earns none.
// - The choice goes to the controller (./desired-state.ts): money, the hack loop and the batcher as before; levelling,
//   the hack loop's `levelling` on the batcher's hosts, no batcher; the install, levelling meanwhile, and A6 commits the
//   install ("the hacking level", ./augmentations.ts), its irreversible gate as always; (d), the batcher as money's, and
//   once (c) is no longer than (d), the money in hand reaches M: the install. After the install the choice
//   starts again from money: w0r1d_d43m0n needs rooting again, so the money comes first, and the next install must pay
//   by the same score.
// - Each choice is a `levellingChosen` event and a log line, with the candidates' estimates: the run report's path
//   section shows them, and fails a brain that isn't on the shortest, or a chosen estimate past a computed bound
//   (./world-daemon-report.ts); with the World Daemon's switch off, warnings.
import {
  addsToLevelling,
  type BitNodeHackingMultipliers,
  batchThenInstallPlan,
  chooseLevelling,
  chooseLevellingTarget,
  type HackingPlayer,
  type HackingTarget,
  hackingLevelOfExp,
  LEVEL_LOOP_RAM_GB,
  LEVELLING_CANDIDATES,
  LEVELLING_REROOT_MS,
  type LevellingBatchPlan,
  type LevellingCandidate,
  type LevellingEstimates,
  type LevellingInputs,
  type LevellingOperation,
  type LevellingRate,
  levelLoopThreads,
  levellingEstimates,
  levellingInstallMultipliers,
  levellingPreparationMs,
  type MediumSnapshotData,
  operationTimeMs,
  type SlowSnapshotData,
  type StaticSnapshotData,
  shortestLevellingCandidate,
  threadsThatFit,
  worldDaemonRequiredLevel,
} from "@bitburner-agent/core";
import type { RedPillLevellingFigures } from "./augmentations.ts";
import { batcherMultsOf, hackingPlayerOf } from "./batcher.ts";
import { describeEta } from "./factions.ts";
import { formatDuration } from "./gap-report.ts";
import { hackLoopHosts } from "./hack-loop.ts";
import { homeKeptGbOf, singularityRamMultiplierOf } from "./share.ts";
import { HACKING_EXP_GAP_MS, HACKING_EXP_WINDOW_MS, type WorldDaemonPath } from "./world-daemon.ts";

/** Stored as the choice changes (#336), for the run report. */
export const LEVELLING_CHOSEN_EVENT_KIND = "levellingChosen";

export type LevellingEvent = {
  type: typeof LEVELLING_CHOSEN_EVENT_KIND;
  atMs: number;
  mode: LevellingCandidate;
  from: LevellingCandidate;
  /** Each candidate's estimate, seconds, or null where it had none. */
  estimates: LevellingEstimates;
  target: string | null;
  /** (a)'s measured rate, at the level it was measured at, or null unmeasured. */
  money: LevellingRate | null;
  /** (b)'s fitted factor, or null unmeasured (1 taken). */
  factor: number | null;
  /** (c)'s NeuroFlux Governor levels, A6's count, or null with none offered. */
  neuroFluxLevels: number | null;
  /** (c)'s set (#355), A6's, or none: absent from a brain before #355. */
  installAugmentations?: string[];
  /**
   * (d) (#380): the measured income and A6's ladder and set, for the report to score it as the brain did, and its best
   * plan then (the levels after the set and M), null with none. Absent from a brain before #380, or with no offer.
   */
  batch?: {
    incomePerSecond: number | null;
    ladder: number[];
    augmentations: string[];
    levels: number | null;
    money: number | null;
  };
  detail: string;
};

/**
 * Stored as money begins waiting for (d)'s income (#432): levelling's look, with no estimate, since none is made while
 * money waits (`levellingEstimateMs`). A prior's D is levelling's where it looked within `LEVELLING_PROMPT_MS` of its
 * Red Pill (#382's review, `levellingLookTimesOf`), and the choice may come up to `LEVELLING_INCOME_WAIT_MS` after.
 */
export const LEVELLING_INCOME_AWAITED_EVENT_KIND = "levellingIncomeAwaited";

/** Money's wait for (d)'s income in words: the dashboard's line, and the look's detail (#432). */
const INCOME_AWAITED_LINE = "money waits for (d)'s income: none measured yet (5 min at most, #382)";

export type LevellingIncomeAwaitedEvent = {
  type: typeof LEVELLING_INCOME_AWAITED_EVENT_KIND;
  atMs: number;
  detail: string;
};

/**
 * How long a mode settles before its rate is measured, beyond the weakens still landing (`settleMsOf`): 60 s, the
 * Agent's hack loop converging at once on a change and again every 30 s (ingame's agent/hack-loop.ts), twice.
 */
export const LEVELLING_SETTLE_MS = 60_000;

/**
 * How long money waits for (d)'s income once batching's rate is measured, while A6's ladder is on offer and the
 * income measured is none (#382's review): 5 minutes. After an install the batcher may still be preparing its target,
 * earning nothing for minutes (BN4.2's moves left it idle 0.4 to 7.5 min), and a choice made then would leave (d) out
 * for good, as levelling mode earns nothing to measure. Bounded so the wait, with the settle and money's minute, stays
 * inside the 10 minutes the run report allows off the shortest (`LEVELLING_OFF_SHORTEST_FAILS_AFTER_MS`).
 */
export const LEVELLING_INCOME_WAIT_MS = 5 * 60_000;

/** The candidates in the dashboard's and the report's words. */
export const LEVELLING_CANDIDATE_WORDS: Record<LevellingCandidate, string> = {
  money: "batching for money",
  level: "levelling mode",
  install: "augmentations, then an install",
  batch: "batching for the money, then an install",
};

const isFiniteNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

/**
 * Whether the hacking level is all that's between the brain and the destroy (#336): The Red Pill installed (A8's
 * `daemon`, null before it), w0r1d_d43m0n reachable and rooted, its requirement read, and the level short of it. In
 * BN1 the requirement is 3,000, in BN4 9,000 (3000 × `WorldDaemonDifficulty`, `Server/ServerHelpers.ts:383-385`).
 */
export function levelAllThatsLeft(path: WorldDaemonPath | null): boolean {
  const daemon = path?.daemon ?? null;
  return (
    daemon?.reachable === true &&
    daemon.rooted &&
    daemon.requiredHackingLevel !== null &&
    daemon.hackingLevel < daemon.requiredHackingLevel
  );
}

/** What levelling mode would run, from the snapshots: the target, the RAM, and the player's figures. */
export interface LevellingFigures {
  /**
   * The target, its operation's experience a thread-second at its minimum security, and the operation: the one sent, a
   * grow where the medium snapshot shows the target at its minimum security, whatever its money (core's
   * `chooseLevellingTarget`: one round fills it, the security rises once, a weaken round takes it back, then grow for
   * good).
   */
  target: {
    hostname: string;
    figures: HackingTarget;
    expPerThreadSecond: number;
    operation: LevellingOperation;
  } | null;
  /** (c)'s target, the best grow at its minimum security, as after the install's preparation; null with none. */
  afterInstall: { figures: HackingTarget; expPerThreadSecond: number } | null;
  /** The player's hacking figures now, for (c)'s preparation at the levels' speed. */
  player: HackingPlayer;
  /** The batcher's hosts (`hackLoopHosts`), their RAM, and home's RAM and what it keeps, GB. */
  hosts: string[];
  hostsGb: number;
  homeGb: number;
  homeKeptGb: number;
  /** Home's level loop threads, and all of them. */
  homeThreads: number;
  threads: number;
  level: number;
  exp: number;
  levelMult: number;
  /** The money now (#380, (d)'s start), or null unread. */
  money: number | null;
}

/**
 * Levelling mode's figures from the snapshots (#336), or null where they don't say (the player's hacking figures):
 * the target, the game's rooted servers' best by experience a thread-second at its minimum security (core's
 * `chooseLevellingTarget`: a weaken needs root only); the RAM it runs on, the hack loop's hosts (`hackLoopHosts`, the
 * batcher's), and home's beyond what it keeps (`homeKeptGbOf`, as the batcher's share threads leave it: the Agent's
 * reservation stays), and `homeAlsoKeptGb` more (#375: Bladeburner's reading worker while it runs).
 */
export function levellingFiguresOf(
  staticData: StaticSnapshotData | null,
  mediumData: MediumSnapshotData | null,
  slowData: SlowSnapshotData | null,
  hacking: BitNodeHackingMultipliers,
  homeAlsoKeptGb = 0,
): LevellingFigures | null {
  if (staticData === null || mediumData === null) return null;
  const player = hackingPlayerOf(mediumData.player, hacking);
  const mults = batcherMultsOf(mediumData.player, hacking);
  const exp = (mediumData.player as { exp?: { hacking?: unknown } } | undefined)?.exp?.hacking;
  const money = (mediumData.player as { money?: unknown } | undefined)?.money;
  const levelMult = mults?.hacking;
  const hackingExp = mults?.hacking_exp;
  if (player === null || !isFiniteNumber(levelMult) || !isFiniteNumber(hackingExp) || !isFiniteNumber(exp)) return null;
  if (!Array.isArray(staticData.servers)) return null;
  const rooted = new Set(
    (Array.isArray(mediumData.servers) ? mediumData.servers : [])
      .filter((server) => server?.hasAdminRights === true)
      .map((server) => server.hostname),
  );
  const targets: { hostname: string; figures: HackingTarget }[] = [];
  for (const server of staticData.servers) {
    const { hostname, minDifficulty, requiredHackingSkill, baseDifficulty } = server ?? {};
    if (typeof hostname !== "string" || server.purchasedByPlayer !== false || !rooted.has(hostname)) continue;
    if (![minDifficulty, requiredHackingSkill, baseDifficulty].every(isFiniteNumber)) continue;
    targets.push({
      hostname,
      figures: {
        moneyMax: isFiniteNumber(server.moneyMax) ? server.moneyMax : 0,
        minDifficulty: minDifficulty as number,
        requiredHackingSkill: requiredHackingSkill as number,
        serverGrowth: isFiniteNumber(server.serverGrowth) ? server.serverGrowth : 0,
        baseDifficulty: baseDifficulty as number,
      },
    });
  }
  const hosts = hackLoopHosts(staticData, mediumData);
  const homeGb = mediumData.servers.find((server) => server?.hostname === "home")?.maxRam;
  const homeKeptGb = homeKeptGbOf(singularityRamMultiplierOf(slowData)) + homeAlsoKeptGb;
  const homeThreads = isFiniteNumber(homeGb) ? threadsThatFit(Math.max(0, homeGb - homeKeptGb), LEVEL_LOOP_RAM_GB) : 0;
  // The grow at the target's minimum security, whatever its money (#339's third pass): the weaken first, then a flip or
  // two at most (core's `chooseLevellingTarget`).
  const now = new Map(mediumData.servers.map((server) => [server?.hostname, server]));
  const mayGrow = ({ hostname, figures }: { hostname: string; figures: HackingTarget }) => {
    const server = now.get(hostname);
    return (
      figures.moneyMax > 0 && isFiniteNumber(server?.hackDifficulty) && server.hackDifficulty <= figures.minDifficulty
    );
  };
  const afterInstall = chooseLevellingTarget(
    targets.filter((target) => target.figures.moneyMax > 0),
    player,
    hackingExp,
  );
  return {
    target: chooseLevellingTarget(targets, player, hackingExp, mayGrow),
    afterInstall:
      afterInstall === null
        ? null
        : { figures: afterInstall.figures, expPerThreadSecond: afterInstall.expPerThreadSecond },
    player,
    hosts: hosts.map(({ hostname }) => hostname),
    hostsGb: hosts.reduce((total, { ram }) => total + ram, 0),
    homeGb: isFiniteNumber(homeGb) ? homeGb : 0,
    homeKeptGb,
    homeThreads,
    threads: levelLoopThreads(hosts.map(({ ram }) => ram)) + homeThreads,
    level: player.skills.hacking,
    exp,
    levelMult,
    money: isFiniteNumber(money) ? money : null,
  };
}

/**
 * The candidates' inputs (core's `LevellingInputs`) from levelling mode's figures, w0r1d_d43m0n's requirement, (a)'s
 * measured rate, (b)'s fitted factor, and (c)'s levels (A6's count, null with none offered) and (#355) its set
 * (A6's, none absent). (c) is offered with a level, or a set that adds to levelling (core's
 * `addsToLevelling`). (d) (#380) with `batch`, A6's ladder and its set, and the measured income; absent or null, none.
 */
export function levellingInputsOf(
  figures: LevellingFigures,
  required: number,
  money: LevellingRate | null,
  factor: number | null,
  neuroFluxLevels: number | null,
  augmentations: readonly string[] = [],
  batch: LevellingBatchFigures | null = null,
): LevellingInputs {
  const { target, level } = figures;
  const perThread = target === null ? null : { expPerSecond: target.expPerThreadSecond, atLevel: level };
  const after = figures.afterInstall;
  const afterInstall = after === null ? null : { expPerSecond: after.expPerThreadSecond, atLevel: level };
  // The preparation at the level and speed the levels and the set give from 0 experience (core's
  // `levellingPreparationMs`).
  const preparationMs = (levels: number, set: readonly string[] = augmentations) => {
    if (after === null) return 0;
    const gain = levellingInstallMultipliers(levels, set);
    const player = figures.player;
    const afterPlayer = {
      skills: { ...player.skills, hacking: hackingLevelOfExp(0, figures.levelMult * gain.hacking) },
      mults: { ...player.mults, hacking_speed: player.mults.hacking_speed * gain.hackingSpeed },
    };
    return levellingPreparationMs(after.figures, afterPlayer, figures.homeThreads);
  };
  const levels = neuroFluxLevels !== null && neuroFluxLevels > 0 ? neuroFluxLevels : 0;
  const offered = levels > 0 || (neuroFluxLevels !== null && addsToLevelling(augmentations));
  return {
    exp: figures.exp,
    level,
    required,
    levelMult: figures.levelMult,
    money,
    levelling:
      perThread === null
        ? null
        : { predicted: { expPerSecond: perThread.expPerSecond * figures.threads, atLevel: level }, factor },
    install:
      afterInstall === null || !offered
        ? null
        : {
            levels,
            ...(augmentations.length === 0 ? {} : { augmentations }),
            homeThreads: figures.homeThreads,
            perThread: afterInstall,
            preparationMs: preparationMs(levels),
          },
    batch:
      afterInstall === null || batch === null || figures.money === null
        ? null
        : {
            money: figures.money,
            incomePerSecond: batch.incomePerSecond,
            ladder: batch.ladder,
            ...(batch.augmentations.length === 0 ? {} : { augmentations: batch.augmentations }),
            homeThreads: figures.homeThreads,
            perThread: afterInstall,
            // At the set alone's level and speed: more levels only shorten it (core's `LevellingBatchOffer`).
            preparationMs: preparationMs(0, batch.augmentations),
            batchingBoundSeconds: batch.batchingBoundSeconds ?? null,
          },
  };
}

/** `levelAfterInstallMsOf`'s answer while the cycle's figure isn't to hand yet (#432), and why: the estimate waits. */
export interface LevelAfterInstallNotYet {
  notYet: string;
}

/** Whether `levelAfterInstallMsOf`'s answer is not yet (#432). */
export function levelAfterInstallNotYet(
  answer: number | null | LevelAfterInstallNotYet,
): answer is LevelAfterInstallNotYet {
  return typeof answer === "object" && answer !== null;
}

/** What `levelAfterInstallMsOf` reads: the controller's snapshots now, and the BitNode's hacking multipliers. */
export interface LevelAfterInstallInputs {
  staticData: StaticSnapshotData | null;
  mediumData: MediumSnapshotData | null;
  mediumGameTimeMs: number | null;
  slowData: SlowSnapshotData | null;
  hacking: BitNodeHackingMultipliers;
  /** More home keeps beside the Agent's reservation (#375), GB; absent, 0. */
  homeAlsoKeptGb?: number;
}

/**
 * D after a levelling install (#432), ms, for the time to the destroy (#360): levelling's own least estimate (core's
 * `levellingEstimates` on `levellingFiguresOf`'s figures, as the rule scores) from the experience and the multipliers
 * the install left, to w0r1d_d43m0n's level (`worldDaemonRequiredLevel`), plus its re-root (`LEVELLING_REROOT_MS`):
 * the rule's own estimate a couple of minutes on, once w0r1d_d43m0n is rooted again, which until then doesn't apply.
 * After an install the money's reset and A6 offers nothing yet, so (c) and (d) are none, (a)'s rate is measured afresh
 * (none yet) and (b)'s factor too (1, optimistic).
 *
 * Not yet, with why, while the cycle's figure isn't to hand: a snapshot missing (the controller's are cleared with the
 * Agent), the medium snapshot the old cycle's, or no levelling target rooted yet. The new Agent's first medium snapshot
 * has only home rooted, and it roots the network in its first seconds: of the store's six installs with The Red Pill
 * installed, the two of levelling's choice (2026-11-11 15:07:06, 2026-11-15 09:18:21) and three of The Red Pill's own
 * had it at the next medium snapshot, 10 s on; BN1.4's own (2026-11-08 22:31:08) had none within the minute. Null
 * where the cycle's snapshots can't make it: the player's hacking figures unread, the BitNode or its Source-Files
 * unread, or no candidate with a target rooted (no RAM). BN4.3's 09:18 install: not yet at the slow
 * snapshot (.664, only home rooted), 7,813 s at 09:18:31, against 1 h 46 min left; the prior's 8 h 1 min was recorded.
 */
export function levelAfterInstallMsOf(inputs: LevelAfterInstallInputs): number | null | LevelAfterInstallNotYet {
  const { staticData, mediumData, mediumGameTimeMs, slowData } = inputs;
  const info = slowData?.resetInfo;
  const lastAugReset = info?.lastAugReset;
  if (staticData === null || mediumData === null || !isFiniteNumber(mediumGameTimeMs) || !isFiniteNumber(lastAugReset))
    return { notYet: "no snapshot of the cycle yet" };
  if (mediumGameTimeMs < lastAugReset) return { notYet: "the medium snapshot is the cycle's before" };
  if (!isFiniteNumber(info?.currentNode) || typeof info.ownedSF !== "object" || info.ownedSF === null) return null;
  const figures = levellingFiguresOf(staticData, mediumData, slowData, inputs.hacking, inputs.homeAlsoKeptGb);
  if (figures === null) return null;
  if (figures.target === null && figures.afterInstall === null) return { notYet: "no levelling target rooted yet" };
  const required = worldDaemonRequiredLevel(info.currentNode, info.ownedSF);
  const estimates = levellingEstimates(levellingInputsOf(figures, required, null, null, 0));
  const candidate = shortestLevellingCandidate(estimates);
  const seconds = candidate === null ? null : estimates[candidate];
  return seconds === null || Number.isNaN(seconds) ? null : LEVELLING_REROOT_MS + seconds * 1000;
}

/**
 * What The Red Pill's install timing reads (#410, A6's `redPillLevelling`): levelling mode after an install, as (c)'s
 * from the snapshots now (home's threads, the grow's rate a thread on the best target at the level and speed now, its
 * preparation at the levels' and the set's), and the level's multiplier now; null with no target with money to grow.
 */
export function redPillLevellingFiguresOf(figures: LevellingFigures | null): RedPillLevellingFigures | null {
  const after = figures?.afterInstall ?? null;
  if (figures === null || after === null || figures.homeThreads <= 0) return null;
  return {
    homeThreads: figures.homeThreads,
    perThread: { expPerSecond: after.expPerThreadSecond, atLevel: figures.level },
    levelMult: figures.levelMult,
    preparationMs: (levels, augmentations) => {
      const gain = levellingInstallMultipliers(levels, augmentations);
      const player = figures.player;
      return levellingPreparationMs(
        after.figures,
        {
          skills: { ...player.skills, hacking: hackingLevelOfExp(0, figures.levelMult * gain.hacking) },
          mults: { ...player.mults, hacking_speed: player.mults.hacking_speed * gain.hackingSpeed },
        },
        figures.homeThreads,
      );
    },
  };
}

/**
 * How long a choice is given before the run report judges it (#336): off the shortest, or past the BitNode's time so
 * far, for longer than this fails: the rates' window, 10 minutes (`HACKING_EXP_WINDOW_MS`). The run report's and, since
 * #410, the brain's alert's (`levellingHopelessFailure`).
 */
export const LEVELLING_OFF_SHORTEST_FAILS_AFTER_MS = HACKING_EXP_WINDOW_MS;

/**
 * The time the hacking level has been all that's left in a BitNode (#355's review), added up across its levelling
 * installs (each breaks it while w0r1d_d43m0n is rooted again): each interval between two medium snapshots that both
 * show it, up to `HACKING_EXP_GAP_MS` (a longer one, the brain down, counts none); another BitNode starts it at 0. The
 * run report's (./world-daemon-report.ts) and the levelling rule's (#410), so the alert fires where the report fails:
 * exactly within one brain process (the brain's clock starts again with it, the report's reads the store), and the
 * brain's level-only also asks w0r1d_d43m0n reachable (`levelAllThatsLeft`), which a rooted server always is.
 */
export class LevelOnlyClock {
  #ms = 0;
  #lastMs: number | null = null;
  #bitNode: number | null = null;

  add(atMs: number, bitNode: number | null, levelOnly: boolean): void {
    if (this.#bitNode !== bitNode) {
      this.#ms = 0;
      this.#lastMs = null;
    }
    this.#bitNode = bitNode;
    const last = this.#lastMs;
    if (levelOnly && last !== null && atMs - last <= HACKING_EXP_GAP_MS) this.#ms += Math.max(0, atMs - last);
    this.#lastMs = levelOnly ? atMs : null;
  }

  ms(): number {
    return this.#ms;
  }
}

/**
 * The run report's hopeless check on levelling's choice (#336, decision 67's point 8), the brain's alert's too (#410):
 * the chosen candidate's estimate, `seconds`, past the time the BitNode has taken so far (`soFarMs`), once the level has
 * been all that's left `LEVELLING_OFF_SHORTEST_FAILS_AFTER_MS` in the BitNode (`levelOnlyMs`, `LevelOnlyClock`). The
 * failure in words, or null.
 */
export function levellingHopelessFailure(
  mode: LevellingCandidate,
  seconds: number | null,
  soFarMs: number | null,
  levelOnlyMs: number,
): string | null {
  if (seconds === null || soFarMs === null || !(seconds * 1000 > soFarMs)) return null;
  if (!(levelOnlyMs > LEVELLING_OFF_SHORTEST_FAILS_AFTER_MS)) return null;
  return (
    `levelling: the brain's choice, ${LEVELLING_CANDIDATE_WORDS[mode]}, ${describeEstimate(seconds)} to w0r1d_d43m0n's ` +
    `level, past the ${formatDuration(soFarMs)} the BitNode has taken so far: a hopeless estimate`
  );
}

/**
 * (d)'s figures (#380): A6's ladder and its set (`batchOffer`), the measured income, $/s, or null unmeasured, and
 * (#382's review) the BitNode's time so far, seconds, the batching's bound (core's `batchingBoundSeconds`), or null.
 */
export interface LevellingBatchFigures {
  incomePerSecond: number | null;
  ladder: readonly number[];
  augmentations: readonly string[];
  batchingBoundSeconds?: number | null;
}

/** "about 2,873.4 h", "about 41 min", "about 1.28e+193 h" (3 figures past a million hours), "none". */
export function describeEstimate(seconds: number | null): string {
  if (seconds === null) return "none";
  if (!Number.isFinite(seconds)) return "never";
  if (seconds / 3600 >= 1e6) return `about ${(seconds / 3600).toPrecision(3)} h`;
  return `about ${describeEta(seconds)}`;
}

/**
 * (d)'s plan in words (#380): "(d)'s plan: batch to $4.74e+14 at $1.83e+12/s (about 4 min), then NeuroFlux Governor
 * ×14 and an install (about 40 min in all)".
 */
export function describeBatchPlan(
  plan: LevellingBatchPlan,
  incomePerSecond: number | null,
  augmentations: readonly string[],
): string {
  const dollars = (amount: number) => `$${amount.toExponential(2)}`;
  return (
    `(d)'s plan: batch to ${dollars(plan.money)} at ` +
    `${incomePerSecond === null ? "an unmeasured income" : `${dollars(incomePerSecond)}/s`} ` +
    `(${describeEstimate(plan.batchingSeconds)}), then NeuroFlux Governor ×${plan.levels}` +
    (augmentations.length === 0 ? "" : ` and the set's ${augmentations.join(", ")}`) +
    ` and an install (${describeEstimate(plan.seconds)} in all)`
  );
}

/** "batching for money about 2,500.0 h, levelling mode about 1.2 h, augmentations, then an install none". */
export function describeEstimates(estimates: LevellingEstimates): string {
  return LEVELLING_CANDIDATES.map(
    (candidate) => `${LEVELLING_CANDIDATE_WORDS[candidate]} ${describeEstimate(estimates[candidate])}`,
  ).join(", ");
}

/** The BitNode's game time so far, seconds (from the slow snapshot's `lastNodeReset`), or null unread. */
export function soFarSeconds(slowData: SlowSnapshotData | null, gameTimeMs: number | null): number | null {
  const reset = slowData?.resetInfo?.lastNodeReset;
  return isFiniteNumber(reset) && isFiniteNumber(gameTimeMs) ? Math.max(0, gameTimeMs - reset) / 1000 : null;
}

/** Medium snapshots' experience and level, for a measured rate: a gap, an install or the clock set back restart it. */
export class LevellingRateWindow {
  #samples: { atMs: number; exp: number; level: number; money: number | null }[] = [];

  add(atMs: number, exp: number, level: number, money: number | null = null): void {
    const last = this.#samples.at(-1);
    if (last !== undefined && (atMs <= last.atMs || atMs - last.atMs > HACKING_EXP_GAP_MS || exp < last.exp)) {
      this.#samples = [];
    }
    this.#samples.push({ atMs, exp, level, money });
    const old = this.#samples.findLastIndex((sample) => atMs - sample.atMs >= HACKING_EXP_WINDOW_MS);
    if (old > 0) this.#samples = this.#samples.slice(old);
  }

  clear(): void {
    this.#samples = [];
  }

  /**
   * The rate over the samples once they span a minute, at the level its rate scales from (core's `level + 50`): the
   * mean of each interval's, weighted by its length; null before.
   */
  measured(): LevellingRate | null {
    const first = this.#samples[0];
    const last = this.#samples.at(-1);
    if (first === undefined || last === undefined || last.atMs - first.atMs < 60_000) return null;
    let weighted = 0;
    for (let index = 1; index < this.#samples.length; index++) {
      const before = this.#samples[index - 1] as { atMs: number; level: number };
      const after = this.#samples[index] as { atMs: number; level: number };
      weighted += ((before.level + after.level) / 2) * (after.atMs - before.atMs);
    }
    return {
      expPerSecond: ((last.exp - first.exp) / (last.atMs - first.atMs)) * 1000,
      atLevel: weighted / (last.atMs - first.atMs),
    };
  }

  /**
   * (d)'s income over the same samples (#380), $/s: the money's rises added up over the span, as the hack loop's
   * income (`HackLoopIncome`, ./cloud-servers.ts): a purchase lowers the money, which isn't income, so its interval
   * counts only what it rose (cautious). Null before the samples span a minute, or with a sample's money unread.
   */
  income(): number | null {
    const first = this.#samples[0];
    const last = this.#samples.at(-1);
    if (first === undefined || last === undefined || last.atMs - first.atMs < 60_000) return null;
    let earned = 0;
    for (let index = 1; index < this.#samples.length; index++) {
      const before = (this.#samples[index - 1] as { money: number | null }).money;
      const after = (this.#samples[index] as { money: number | null }).money;
      if (before === null || after === null) return null;
      earned += Math.max(0, after - before);
    }
    return (earned / (last.atMs - first.atMs)) * 1000;
  }
}

/**
 * The time a mode takes to settle before its rate is measured (#336): `LEVELLING_SETTLE_MS`, and the longest of the
 * weakens still landing: the levelling target's at its security now (the first lands at it, `Hacking.ts:89-94`), and
 * the batcher's last target's at its security now (its waves out land within one).
 */
export function settleMsOf(
  mediumData: MediumSnapshotData,
  hacking: BitNodeHackingMultipliers,
  targets: { hostname: string; figures: HackingTarget }[],
): number {
  const player = hackingPlayerOf(mediumData.player, hacking);
  if (player === null) return LEVELLING_SETTLE_MS;
  const weakens = targets.map(({ hostname, figures }) => {
    const security = mediumData.servers.find((server) => server?.hostname === hostname)?.hackDifficulty;
    return operationTimeMs("weaken1", figures, player, isFiniteNumber(security) ? security : figures.minDifficulty);
  });
  return LEVELLING_SETTLE_MS + Math.max(0, ...weakens.filter(isFiniteNumber));
}

/** What the controller hands the rule each update. */
export interface LevellingRuleInputs {
  /** A8's path, as its last update read it, or null. */
  path: WorldDaemonPath | null;
  /** The World Daemon's switch: off, no destroy is wanted, so the level isn't between the brain and it. */
  enabled: boolean;
  staticData: StaticSnapshotData | null;
  mediumData: MediumSnapshotData | null;
  mediumGameTimeMs: number | null;
  slowData: SlowSnapshotData | null;
  hacking: BitNodeHackingMultipliers;
  /** A6's offer (#336): NeuroFlux Governor's levels the money buys, donations included; null with none. */
  neuroFluxLevels: number | null;
  /**
   * A6's offer's set (#355): what it would buy first that adds to levelling, while every install is held for the
   * destroy. Absent, none.
   */
  installAugmentations?: readonly string[];
  /** A6 committed to an install (the levelling one, once chosen). */
  installCommitted: boolean;
  /**
   * Whether the level loop runs (#336's review): the state last sent has the hack loop on and levelling, and the fast
   * snapshot's home processes show levelling mode's loop's threads (`homeThreads`), where home has room for them. Only
   * then is levelling's rate measured: a fit of a loop that isn't running would be about 0, and lock the choice on money.
   */
  levelLoop: { sent: boolean; homeThreads: number };
  /** The batcher's last target and figures, whose waves land as a mode settles; null with none sent. */
  batcherTarget: { hostname: string; figures: HackingTarget } | null;
  nowMs: number | null;
  /** More home keeps beside the Agent's reservation (#375: Bladeburner's reading worker while it runs), GB; absent, 0. */
  homeAlsoKeptGb?: number;
  /**
   * A6's ladder and its set (#380, `batchOffer`) while every install is held for the destroy, for (d); absent or null,
   * none (A6 off, or (d) off for a test's A/B).
   */
  batchOffer?: { ladder: readonly number[]; augmentations: readonly string[] } | null;
}

/** The rule's plan: the mode, and levelling mode's target and home's kept RAM while it levels. */
export interface LevellingPlan {
  mode: LevellingCandidate;
  levelling: { target: string; hosts: string[]; homeKeptGb: number; operation: LevellingOperation } | null;
}

/** What the dashboard shows (#336): whether the choice is on, the candidates, the choice and the fitted factor. */
export interface LevellingView {
  applies: boolean;
  mode: LevellingCandidate;
  estimates: LevellingEstimates | null;
  target: string | null;
  /** (b)'s factor: its measured rate against the formula's, or null unmeasured. */
  fit: { measured: number; predicted: number; factor: number } | null;
  /** The view in words, for the dashboard. */
  lines: string[];
  /**
   * Money waiting for (d)'s income (#382's review, `LEVELLING_INCOME_WAIT_MS`), and the candidate the choice would
   * take meanwhile with (d) left out (core's `chooseLevelling` from money), for the dashboard. The time to the destroy
   * (#360) takes no estimate meanwhile (#432): the meanwhile candidate is never acted on (money is held), so it's no
   * plan's (BN4.3's 08:34:45: (c) at the money in hand, 45 h, where the choice three minutes on was (d)'s 3.4 h).
   * Absent, not waiting.
   */
  waitingForIncome?: boolean;
  meanwhile?: LevellingCandidate;
  /**
   * The run report's hopeless check on the choice (#410, `levellingHopelessFailure`: its estimate past the BitNode's time
   * so far, the level all that's left 10 min), its failure in words, or null: the World Daemon's alert (step "levelling").
   */
  hopeless?: string | null;
}

/** The levelling rule (#336), as the controller runs it. */
export class LevellingRule {
  readonly #log: (line: string) => void;
  readonly #emit: (event: LevellingEvent | LevellingIncomeAwaitedEvent) => void;
  #mode: LevellingCandidate = "money";
  /** The mode's rate, measured once it has settled (the game's time it may start from). */
  readonly #window = new LevellingRateWindow();
  #settledAtGameMs: number | null = null;
  /** (a)'s last measured rate, and (b)'s last fit. */
  #money: LevellingRate | null = null;
  /** (d)'s income (#380): measured with (a)'s rate while the batcher runs, kept while it doesn't; null at 0 or less. */
  #income: number | null = null;
  /** The game's time money began waiting for (d)'s income (#382's review), or null. */
  #incomeAwaitedSinceGameMs: number | null = null;
  /**
   * The game's time a batching mode began after one that doesn't batch (#382's re-review), or null: for
   * `LEVELLING_INCOME_WAIT_MS` from it the window is fresh, and an income of 0 or less reads as unread, the income
   * carried in kept (the batcher may be preparing its target, earning nothing yet).
   */
  #batchingSinceGameMs: number | null = null;
  #fit: { measured: number; predicted: number; factor: number } | null = null;
  #lastAugReset: number | null = null;
  /**
   * The cycle (its `lastAugReset`) in which levelling last chose the install (#432): kept through any switch that isn't
   * a choice (the Agent gone with the install, so the level no longer reads as all that's left, among them), cleared by
   * a choice of another candidate. And the cycle an install of its choice began, or null (the last install not
   * levelling's: The Red Pill's own, or A6's). A brain restarted across the install, before the cycle's first slow
   * snapshot, doesn't know it: the time to the destroy takes the prior's D then (one restarted mid-wait keeps the
   * wait, the destroy rule's note).
   */
  #installChosenIn: number | null = null;
  #levellingInstallCycle: number | null = null;
  /** The first update with a medium snapshot is past (it settles too: a restarted brain's loops still land). */
  #started = false;
  /** The level loop ran at the last update. */
  #levelLoopRan = false;
  /** The level-only time in the BitNode (#410), the run report's `LevelOnlyClock`, and the medium snapshot last added. */
  readonly #levelOnly = new LevelOnlyClock();
  #levelOnlyAtMs: number | null = null;
  #view: LevellingView = {
    applies: false,
    mode: "money",
    estimates: null,
    target: null,
    fit: null,
    lines: [],
    hopeless: null,
  };

  constructor({
    log = () => {},
    emit = () => {},
  }: { log?: (line: string) => void; emit?: (event: LevellingEvent | LevellingIncomeAwaitedEvent) => void }) {
    this.#log = log;
    this.#emit = emit;
  }

  view(): LevellingView {
    return this.#view;
  }

  /** The mode now: what the controller sends, and whether A6 is to commit the install. */
  mode(): LevellingCandidate {
    return this.#mode;
  }

  /**
   * The cycle an install of levelling's choice began (#432), its `lastAugReset`, or null: the last install not its (or
   * none seen by this brain). The time to the destroy takes levelling's own estimate after such an install.
   */
  levellingInstallCycle(): number | null {
    return this.#levellingInstallCycle;
  }

  update(inputs: LevellingRuleInputs): LevellingPlan {
    const { mediumData, mediumGameTimeMs, slowData } = inputs;
    const lastAugReset = slowData?.resetInfo?.lastAugReset;
    const figures = levellingFiguresOf(inputs.staticData, mediumData, slowData, inputs.hacking, inputs.homeAlsoKeptGb);
    // An install (or a destroy): a new game, back to money (w0r1d_d43m0n to root again), each rate and fit afresh.
    if (isFiniteNumber(lastAugReset)) {
      if (this.#lastAugReset !== null && lastAugReset !== this.#lastAugReset) {
        // Levelling's install (#432) where it chose the install in the cycle just ended.
        this.#levellingInstallCycle = this.#installChosenIn === this.#lastAugReset ? lastAugReset : null;
        this.#installChosenIn = null;
        if (this.#mode !== "money") this.#switch("money", inputs, null, figures, "an install reset the game");
        this.#money = null;
        this.#fit = null;
        this.#income = null;
        this.#incomeAwaitedSinceGameMs = null;
        this.#window.clear();
        this.#settledAtGameMs = null;
      }
      this.#lastAugReset = lastAugReset;
    }
    // The first update settles as a switch does: a restarted brain's level loops, or the batcher's waves, still land.
    if (!this.#started && mediumData !== null && isFiniteNumber(mediumGameTimeMs)) {
      this.#started = true;
      this.#settledAtGameMs = mediumGameTimeMs + this.#settleMs(inputs, figures);
    }
    // Levelling's rate only while the level loop runs (#336's review): no sample otherwise, and its start settles again.
    const levelLoopRuns =
      inputs.levelLoop.sent && (figures === null || figures.homeThreads === 0 || inputs.levelLoop.homeThreads > 0);
    const batching = this.#mode === "money" || this.#mode === "batch";
    if (!batching && levelLoopRuns && !this.#levelLoopRan && isFiniteNumber(mediumGameTimeMs)) {
      this.#window.clear();
      this.#settledAtGameMs = mediumGameTimeMs + this.#settleMs(inputs, figures);
    }
    this.#levelLoopRan = levelLoopRuns;
    const measuring = batching || levelLoopRuns;
    if (
      measuring &&
      figures !== null &&
      isFiniteNumber(mediumGameTimeMs) &&
      mediumGameTimeMs >= (this.#settledAtGameMs ?? 0)
    ) {
      this.#window.add(mediumGameTimeMs, figures.exp, figures.level, figures.money);
    }
    const applies = inputs.enabled && levelAllThatsLeft(inputs.path);
    // The level-only time (#410), as the run report adds it up: each medium snapshot once, in its BitNode.
    if (isFiniteNumber(mediumGameTimeMs) && mediumGameTimeMs !== this.#levelOnlyAtMs) {
      this.#levelOnlyAtMs = mediumGameTimeMs;
      const bitNode = slowData?.resetInfo?.currentNode;
      this.#levelOnly.add(mediumGameTimeMs, isFiniteNumber(bitNode) ? bitNode : null, levelAllThatsLeft(inputs.path));
    }
    const required = inputs.path?.daemon?.requiredHackingLevel ?? null;
    if (!applies || figures === null || required === null) {
      if (this.#mode !== "money") {
        this.#switch("money", inputs, null, figures, `the hacking level is no longer all that's left`);
      }
      this.#view = {
        applies: false,
        mode: "money",
        estimates: null,
        target: null,
        fit: this.#fit,
        lines: [],
        hopeless: null,
      };
      return { mode: "money", levelling: null };
    }
    // The rate measured in the mode, fitted: (a)'s, or (b)'s against the formula's for the RAM sent.
    const measured = this.#window.measured();
    const target = figures.target;
    if (measured !== null && batching) {
      this.#money = measured;
      // None or less is unmeasured (#382's review): the batcher earning nothing yet, or no longer (then (d) is weighed
      // no more, its M out of reach). Unread, the last measured.
      const income = this.#window.income();
      // In a fresh window after a mode that doesn't batch (#382's re-review), none or less is unread, for
      // `LEVELLING_INCOME_WAIT_MS` at most: levelling mode measures no income, so one lost now is lost to the install.
      const since = this.#batchingSinceGameMs;
      if (since !== null && isFiniteNumber(mediumGameTimeMs) && mediumGameTimeMs < since) {
        this.#batchingSinceGameMs = mediumGameTimeMs;
      }
      const fresh =
        this.#batchingSinceGameMs !== null &&
        isFiniteNumber(mediumGameTimeMs) &&
        mediumGameTimeMs - this.#batchingSinceGameMs < LEVELLING_INCOME_WAIT_MS;
      if (income !== null && (income > 0 || !fresh)) this.#income = income > 0 ? income : null;
    }
    if (measured !== null && this.#mode === "level" && target !== null) {
      // For the threads running (#339's re-review): the hosts' as sent, home's as the fast snapshot shows them.
      const running = figures.threads - figures.homeThreads + inputs.levelLoop.homeThreads;
      const predicted = target.expPerThreadSecond * running * ((measured.atLevel + 50) / (figures.level + 50));
      if (predicted > 0)
        this.#fit = { measured: measured.expPerSecond, predicted, factor: measured.expPerSecond / predicted };
    }
    const augmentations = inputs.installAugmentations ?? [];
    const batchOffer = inputs.batchOffer ?? null;
    const batch =
      batchOffer === null
        ? null
        : {
            incomePerSecond: this.#income,
            ladder: batchOffer.ladder,
            augmentations: batchOffer.augmentations,
            // The BitNode's game time so far (#382's review): the run report's hopeless bar (#336), from the same reset.
            batchingBoundSeconds: soFarSeconds(slowData, mediumGameTimeMs),
          };
    const levellingInputs = levellingInputsOf(
      figures,
      required,
      this.#money,
      this.#fit?.factor ?? null,
      inputs.neuroFluxLevels,
      augmentations,
      batch,
    );
    const estimates = levellingEstimates(levellingInputs);
    const plan = batchThenInstallPlan(levellingInputs);
    const soFar = soFarSeconds(slowData, mediumGameTimeMs);
    // The install chosen stays chosen while A6 commits it; a choice that A6 can no longer commit (no levels to buy, no
    // set that adds to levelling, and not committed) is chosen afresh.
    const onOffer =
      (inputs.neuroFluxLevels ?? 0) > 0 || (inputs.neuroFluxLevels !== null && addsToLevelling(augmentations));
    const installHeld = this.#mode === "install" && (inputs.installCommitted || onOffer);
    // Money waits for (d)'s income (#382's review), `LEVELLING_INCOME_WAIT_MS` at most from batching's rate measured.
    const gameMs = isFiniteNumber(mediumGameTimeMs) ? mediumGameTimeMs : null;
    const awaiting = this.#mode === "money" && batchOffer !== null && this.#money !== null && this.#income === null;
    const awaitedBefore = this.#incomeAwaitedSinceGameMs !== null;
    if (!awaiting) this.#incomeAwaitedSinceGameMs = null;
    else if (gameMs !== null) {
      // The game's clock set back (#382's re-review): the wait starts again from it, so it can't stretch.
      if (this.#incomeAwaitedSinceGameMs === null || gameMs < this.#incomeAwaitedSinceGameMs) {
        this.#incomeAwaitedSinceGameMs = gameMs;
      }
    }
    const waitsForIncome =
      awaiting && gameMs !== null && gameMs - (this.#incomeAwaitedSinceGameMs ?? gameMs) < LEVELLING_INCOME_WAIT_MS;
    // The wait begun: stored as levelling's look (#432), with no estimate, as none is made while money waits.
    if (waitsForIncome && !awaitedBefore) {
      this.#emit({ type: LEVELLING_INCOME_AWAITED_EVENT_KIND, atMs: inputs.nowMs ?? 0, detail: INCOME_AWAITED_LINE });
    }
    const choice = installHeld ? "install" : waitsForIncome ? "money" : chooseLevelling(estimates, this.#mode);
    if (choice !== this.#mode) {
      this.#switch(choice, inputs, estimates, figures, null, plan, batch);
      // A choice (#432): the install's cycle marked, or the mark cleared.
      this.#installChosenIn = choice === "install" ? this.#lastAugReset : null;
    }
    // The run report's hopeless check (#410), the same function and level-only time: the World Daemon's alert.
    const hopeless = levellingHopelessFailure(
      this.#mode,
      estimates[this.#mode],
      soFar === null ? null : soFar * 1000,
      this.#levelOnly.ms(),
    );
    this.#view = {
      applies: true,
      mode: this.#mode,
      estimates,
      target: target?.hostname ?? null,
      fit: this.#fit,
      lines: [
        ...this.#lines(estimates, target?.hostname ?? null, figures, inputs, plan),
        ...(waitsForIncome ? [`  ${INCOME_AWAITED_LINE}`] : []),
      ],
      hopeless,
      ...(waitsForIncome
        ? { waitingForIncome: true, meanwhile: chooseLevelling({ ...estimates, batch: null }, "money") }
        : {}),
    };
    return {
      mode: this.#mode,
      levelling:
        this.#mode === "money" || this.#mode === "batch" || target === null
          ? null
          : {
              target: target.hostname,
              hosts: figures.hosts,
              homeKeptGb: figures.homeKeptGb,
              operation: target.operation,
            },
    };
  }

  /** How long a mode settles from now (`settleMsOf`): the levelling target's and the batcher's weakens still landing. */
  #settleMs(inputs: LevellingRuleInputs, figures: LevellingFigures | null): number {
    if (inputs.mediumData === null) return LEVELLING_SETTLE_MS;
    const settling = [
      ...(figures?.target ? [figures.target] : []),
      ...(inputs.batcherTarget === null ? [] : [inputs.batcherTarget]),
    ];
    return settleMsOf(inputs.mediumData, inputs.hacking, settling);
  }

  #lines(
    estimates: LevellingEstimates,
    target: string | null,
    figures: LevellingFigures,
    inputs: LevellingRuleInputs,
    plan: LevellingBatchPlan | null,
  ): string[] {
    const fit = this.#fit;
    const augmentations = inputs.installAugmentations ?? [];
    return [
      `levelling (the hacking level all that's left, #336): ${describeEstimates(estimates)}`,
      `  chosen: ${LEVELLING_CANDIDATE_WORDS[this.#mode]}` +
        (this.#mode === "money" || this.#mode === "batch" || target === null
          ? ""
          : ` on ${target}, ${figures.target?.operation === "grow" ? "growing" : "weakening"} it (the operation sent) ` +
            `(${Math.floor(figures.threads).toLocaleString("en-US")} threads, home's beyond ` +
            `${Math.round(figures.homeKeptGb).toLocaleString("en-US")} GB among them)`) +
        "; levelling's fitted factor " +
        (fit === null
          ? "not measured yet (1 taken, optimistic)"
          : `${fit.factor.toFixed(2)} (measured ${fit.measured.toExponential(2)}/s, the formula ` +
            `${fit.predicted.toExponential(2)}/s)`),
      ...(estimates.install === null
        ? []
        : [
            `  the install's augmentations: NeuroFlux Governor ×${inputs.neuroFluxLevels ?? 0}` +
              (augmentations.length === 0 ? "" : `; the set's ${augmentations.join(", ")}`),
          ]),
      ...(plan === null ? [] : [`  ${describeBatchPlan(plan, this.#income, inputs.batchOffer?.augmentations ?? [])}`]),
    ];
  }

  #switch(
    mode: LevellingCandidate,
    inputs: LevellingRuleInputs,
    estimates: LevellingEstimates | null,
    figures: LevellingFigures | null,
    why: string | null,
    plan: LevellingBatchPlan | null = null,
    batch: LevellingBatchFigures | null = null,
  ): void {
    const from = this.#mode;
    this.#mode = mode;
    const batchingMode = (each: LevellingCandidate) => each === "money" || each === "batch";
    // Money and (d) both batch (#380): between them the batcher goes on, its rate and income measured as before.
    if (!(batchingMode(from) && batchingMode(mode))) {
      this.#window.clear();
      const { mediumGameTimeMs } = inputs;
      this.#settledAtGameMs = !isFiniteNumber(mediumGameTimeMs)
        ? null
        : mediumGameTimeMs + this.#settleMs(inputs, figures);
      this.#batchingSinceGameMs = batchingMode(mode) && isFiniteNumber(mediumGameTimeMs) ? mediumGameTimeMs : null;
    }
    const detail =
      `${LEVELLING_CANDIDATE_WORDS[from]} to ${LEVELLING_CANDIDATE_WORDS[mode]}` +
      (why !== null ? `: ${why}` : estimates === null ? "" : `: ${describeEstimates(estimates)}`);
    this.#log(`levelling: ${detail}`);
    this.#emit({
      type: LEVELLING_CHOSEN_EVENT_KIND,
      atMs: inputs.nowMs ?? 0,
      mode,
      from,
      estimates: estimates ?? { money: null, level: null, install: null, batch: null },
      target: figures?.target?.hostname ?? null,
      money: this.#money,
      factor: this.#fit?.factor ?? null,
      neuroFluxLevels: inputs.neuroFluxLevels,
      installAugmentations: [...(inputs.installAugmentations ?? [])],
      ...(batch === null
        ? {}
        : {
            batch: {
              incomePerSecond: batch.incomePerSecond,
              ladder: [...batch.ladder],
              augmentations: [...batch.augmentations],
              levels: plan?.levels ?? null,
              money: plan?.money ?? null,
            },
          }),
      detail,
    });
  }
}
