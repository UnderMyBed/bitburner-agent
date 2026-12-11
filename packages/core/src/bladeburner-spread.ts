/**
 * Bladeburner (#434): the tail's rate after a plan's stretches, priced over the six cities' spread, not their mean.
 * Paths are `vendor/bitburner-src/src/`'s (v3.0.1), under `Bladeburner/` unless named.
 * - **Why:** B4 works the best of six cities, chosen at each reading by every city's true figure (#420), and the random
 *   events spread the six apart. The drift's mean path (./bladeburner-drift.ts) carries each city at its mean, so it
 *   can't price that choice (#421's term 1, the convexity): at check 3's walks' own states the mean path's tail is 17%
 *   under the walks', and the state the plan's stretches leave inverts the plans' tails (#424, `docs/architecture.md`
 *   §11).
 * - **The method** (#434's candidate 3, its ruling 1): the events drawn (`randomEvent`, `:601-699`, every U(240..600) s,
 *   `:1403-1409`; the decay, `:1395-1401`; core's `bladeburnerEventDraw`), the attempts' own effects at their mean
 *   (`bladeburnerAttemptDrift`, the mean path's), each in the city B4 picks in that draw by each city's true figure
 *   at its chance there (`driftedChance`), Diplomacy taking it to its ceiling at that draw's own chaos (its seconds
 *   resting's lost). Phase 1 measured the factorisation (the events ⟂ the attempts' effects) on check 3's 1,200 walks a
 *   plan: −0.0001 ± 0.0002 and −0.0003 ± 0.0002 rank a minute walk by walk, against the walks' 0.4971 ± 0.0018.
 * - **The tail at the walks' policy:** the tail's mix held (each part's attempts a second), each draw's rate rank a second
 *   by its accounting: the rest's rate, plus each attempt's mean rank less the rest's over its seconds and Diplomacy's.
 * - **The draws are common** to every plan priced (the same seeds): a plan's difference from another needs a few, the
 *   level more than a thousand (phase 1: a draw's sd 0.065–0.072 rank a minute against the difference's 0.002–0.005), so
 *   the rule reads the draws only as a ratio between two tails, the level its mean path's (#434's ruling 1).
 */
import { type BladeburnerLevelledAction, bladeburnerRaidHasCommunity } from "./bladeburner-actions.ts";
import {
  type BladeburnerDriftCity,
  type BladeburnerDriftState,
  bladeburnerAttemptDrift,
  bladeburnerDiplomacySecondsTo,
  cityChanceFactor,
  driftedChance,
} from "./bladeburner-drift.ts";
import { bladeburnerEventDraw, bladeburnerEventIntervalDraw, bladeburnerSeeded } from "./bladeburner-replays.ts";

/** A stretch of a plan's chain: an action, its chance at the reference (read), its attempts, evenly over `seconds`. */
export interface BladeburnerSpreadLeg {
  action: Pick<BladeburnerLevelledAction, "name">;
  chance: number;
  attempts: number;
  seconds: number;
}

/** A part of the tail's mix: an action at a level, its chance read, its attempts a second, seconds, gain and loss. */
export interface BladeburnerSpreadPart {
  action: Pick<BladeburnerLevelledAction, "name">;
  chance: number;
  perSecond: number;
  attemptSeconds: number;
  gain: number;
  loss: number;
}

/** The draws' seed series (#434): fixed, so the rule's solve is a pure function of its input. */
export const BLADEBURNER_SPREAD_SEED = 434;

/** The seed step between draws (as the replays', `bladeburnerReplayRoute`). */
const SEED_STEP = 7919;

/** What a tail's draws give: the mean rate rank a second, each draw's, and Diplomacy's seconds an attempt in the tail. */
export interface BladeburnerSpreadTail {
  rate: number;
  rates: number[];
  diplomacy: number;
}

/**
 * A tail's rate after `legs`, over `draws` draws of the events (see above): from `start`'s cities (the reading's), the
 * legs each its attempts evenly over its seconds, then the tail's `parts` at their attempts a second for `tailSeconds`.
 * Raid's legs an attempt at a time (its chaos ×1.03 an attempt moves B4's pick within a stretch); every other action's
 * attempts between two events at once, the city B4's at the stretch's start (B4's pick moves only on the events, the
 * other actions' own effects a part in 10⁴ of a city an event's time).
 */
export function bladeburnerSpreadTail(
  start: BladeburnerDriftState,
  reference: Pick<BladeburnerDriftCity, "population" | "chaos" | "chaosMix">,
  legs: readonly BladeburnerSpreadLeg[],
  parts: readonly BladeburnerSpreadPart[],
  tailSeconds: number,
  {
    charisma,
    restRank,
    draws,
    seed = BLADEBURNER_SPREAD_SEED,
  }: { charisma: number; restRank: number; draws: number; seed?: number },
): BladeburnerSpreadTail {
  const rates: number[] = [];
  let diplomacyAll = 0;
  let attemptsAll = 0;
  const { ceiling } = start;
  for (let k = 0; k < draws; k++) {
    const events = bladeburnerSeeded(seed + SEED_STEP * k);
    const cities: BladeburnerDriftCity[] = start.cities.map((city) => ({
      name: city.name,
      population: city.population,
      communities: city.communities,
      chaos: city.chaos,
    }));
    let decayed = 0;
    let next = bladeburnerEventIntervalDraw(events);
    // The events up to `t`, each at its time, and the decay between, at least 0.
    const pass = (t: number) => {
      while (next <= t) {
        for (const city of cities) city.chaos = Math.max(0, city.chaos - 0.0001 * (next - decayed));
        decayed = next;
        bladeburnerEventDraw(cities, events);
        next += bladeburnerEventIntervalDraw(events);
      }
      for (const city of cities) city.chaos = Math.max(0, city.chaos - 0.0001 * (t - decayed));
      decayed = t;
    };
    // `attempts` of an action at once, in B4's city: their successes and Diplomacy's seconds after (none: Raid with no
    // community anywhere, `data/Operations.ts:147-150`).
    const work = (action: Pick<BladeburnerLevelledAction, "name">, chance: number, attempts: number) => {
      const raid = action.name === "Raid";
      // B4's pick by each city's true figure as it is (#420; check 3's walks'): the most factor, Raid's of those with a
      // community, the first on a tie. Not the mean path's (`bladeburnerMostFactorCity` credits the city worked at its
      // ceiling, so a chunked path doesn't hang on a riot's jump): a draw's riot is a city's own, and B4 moves off it.
      let at = -1;
      let most = Number.NEGATIVE_INFINITY;
      for (const [i, each] of cities.entries()) {
        if (raid && !bladeburnerRaidHasCommunity(each.communities)) continue;
        const factor = cityChanceFactor(each);
        if (factor > most) {
          most = factor;
          at = i;
        }
      }
      if (at < 0) return { made: 0, successes: 0, diplomacy: 0 };
      const city = cities[at] as BladeburnerDriftCity;
      // Its chance at the city's chaos as it is (Diplomacy after the attempts, below).
      const p = driftedChance({ action, chance }, reference, city);
      const drift = bladeburnerAttemptDrift(action, p, city.communities);
      const scaled = drift.chaosScale ** attempts;
      city.chaos =
        city.chaos * scaled +
        (drift.chaosScale === 1 ? drift.chaosAdd * attempts : (drift.chaosAdd * (scaled - 1)) / (drift.chaosScale - 1));
      const kept = drift.populationScale ** attempts;
      const leaving = city.population * kept * (1 - (1 - drift.migrated) ** attempts);
      city.population = Math.max(0, city.population * kept - leaving);
      const moved = drift.communities * attempts;
      city.communities = Math.max(0, city.communities + moved);
      const others = cities.length - 1;
      if (others > 0) {
        for (const [i, other] of cities.entries()) {
          if (i === at) continue;
          if (leaving > 0) other.population += leaving / others;
          if (drift.migrated > 0 && moved < 0) other.communities += -moved / others;
        }
      }
      const diplomacy = bladeburnerDiplomacySecondsTo(city.chaos, ceiling, charisma);
      if (diplomacy > 0) city.chaos = ceiling;
      return { made: attempts, successes: p * attempts, diplomacy };
    };
    // Each stretch from `from` for `seconds`: `each(dt)` the attempts in each piece between two events.
    const over = (from: number, seconds: number, each: (dt: number) => void) => {
      let t = from;
      const end = from + seconds;
      while (t < end) {
        const to = Math.min(end, next);
        if (to > t) each(to - t);
        pass(to);
        t = to;
      }
    };
    let clock = 0;
    for (const leg of legs) {
      if (!(leg.attempts > 0) || !(leg.seconds > 0)) {
        clock += Math.max(0, leg.seconds);
        pass(clock);
        continue;
      }
      if (leg.action.name === "Raid") {
        const whole = Math.ceil(leg.attempts);
        const weight = leg.attempts / whole;
        for (let j = 1; j <= whole; j++) {
          pass(clock + (j * leg.seconds) / whole);
          work(leg.action, leg.chance, weight);
        }
      } else over(clock, leg.seconds, (dt) => work(leg.action, leg.chance, (leg.attempts * dt) / leg.seconds));
      clock += leg.seconds;
      pass(clock);
    }
    // The tail at its mix: each part's successes and attempts made, Diplomacy's seconds.
    let rank = 0;
    let busy = 0;
    let diplomacy = 0;
    let made = 0;
    over(clock, Math.max(0, tailSeconds), (dt) => {
      for (const part of parts) {
        const done = work(part.action, part.chance, part.perSecond * dt);
        rank += done.successes * part.gain - (done.made - done.successes) * part.loss;
        busy += done.made * part.attemptSeconds;
        diplomacy += done.diplomacy;
        made += done.made;
      }
    });
    const seconds = Math.max(0, tailSeconds);
    rates.push(seconds > 0 ? restRank + (rank - restRank * (busy + diplomacy)) / seconds : restRank);
    diplomacyAll += diplomacy;
    attemptsAll += made;
  }
  const rate = rates.length > 0 ? rates.reduce((sum, each) => sum + each, 0) / rates.length : restRank;
  return { rate, rates, diplomacy: attemptsAll > 0 ? diplomacyAll / attemptsAll : 0 };
}
