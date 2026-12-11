// #432's hindcast: BN4.3's time to the destroy at levelling's first choice and at the levelling install, from the store's
// snapshots then (./bn4-3-levelling-fixture.json, made by ./bn4-3-levelling-fixture.extract.ts from a read-only copy,
// pruned to the fields levelling reads), through the brain's own functions and its destroy estimate rule, the install's
// snapshots in the store's order. Recorded then: D 45 h 10 min at 08:34:45 (levelling's meanwhile candidate while money
// waited for (d)'s income: (c) at the money in hand, NeuroFlux Governor ×4) and 8 h 1 min at 09:18:21 (BN4.2's prior),
// against 2 h 31 min and 1 h 46 min left. Fixed: (d)'s 12,159 s, the first choice, and levelling's own estimate after
// the install, 7,813 s.
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  chooseLevelling,
  type LevellingEstimates,
  levellingEstimates,
  type MediumSnapshotData,
  type SlowSnapshotData,
  type StaticSnapshotData,
} from "@bitburner-agent/core";
import { afterEach, beforeEach, expect, test } from "vitest";
import { bitNodeHackingOf } from "../src/batcher.ts";
import { STORE_FILE_NAME } from "../src/config.ts";
import { type DestroyEstimateEvent, DestroyEstimateRule, levellingEstimateMs } from "../src/destroy-estimate.ts";
import { type LevellingView, levelAfterInstallMsOf, levellingFiguresOf, levellingInputsOf } from "../src/levelling.ts";
import { TelemetryStore } from "../src/telemetry-store.ts";

interface Snapshot<Data> {
  receivedAt: string;
  gameTimeMs: number;
  data: Data;
}
const fixture = JSON.parse(readFileSync(new URL("./bn4-3-levelling-fixture.json", import.meta.url), "utf8")) as {
  stored: {
    levellingMoment: { onlineMs: number; dMs: number; neuroFluxLevels: number };
    install: { dMs: number };
    prior: { bitNode: string; dMs: number; requiredLevel: number };
  };
  firstChoice: {
    money: { expPerSecond: number; atLevel: number };
    factor: number | null;
    neuroFluxLevels: number;
    installAugmentations: string[];
    batch: { incomePerSecond: number; ladder: number[]; augmentations: string[] };
    estimates: LevellingEstimates;
  };
  snapshots: {
    staticBefore: Snapshot<StaticSnapshotData>;
    staticAfter: Snapshot<StaticSnapshotData>;
    slowLook: Snapshot<SlowSnapshotData>;
    mediumLook: Snapshot<MediumSnapshotData>;
    slowChoice: Snapshot<SlowSnapshotData>;
    mediumChoice: Snapshot<MediumSnapshotData>;
    mediumInstallFirst: Snapshot<MediumSnapshotData>;
    slowInstall: Snapshot<SlowSnapshotData>;
    mediumInstall: Snapshot<MediumSnapshotData>;
  };
};
const { snapshots, firstChoice, stored } = fixture;
const HACKING = bitNodeHackingOf(4).multipliers;
const REQUIRED = 9000;

let directory: string;
let store: TelemetryStore;
beforeEach(() => {
  directory = mkdtempSync(path.join(os.tmpdir(), "bn4-3-levelling-"));
  store = TelemetryStore.open(path.join(directory, STORE_FILE_NAME));
});
afterEach(() => {
  store.close();
  rmSync(directory, { recursive: true, force: true });
});

/** The levelling view as the rule had it (its estimates, mode and wait), the brain's own functions on the snapshots. */
const view = (estimates: LevellingEstimates, more: Partial<LevellingView> = {}): LevellingView => ({
  applies: true,
  mode: "money",
  estimates,
  target: null,
  fit: null,
  lines: [],
  ...more,
});

test("BN4.3 (#432): D at levelling's first choice is (d)'s 12,159 s, and after the install levelling's own 7,813 s", () => {
  const events: DestroyEstimateEvent[] = [];
  const rule = new DestroyEstimateRule({
    store,
    emit: (event) => events.push(event),
    seedOf: () => ({
      prior: {
        bitNode: stored.prior.bitNode,
        currentNode: 4,
        aMs: null,
        bcMs: null,
        redPillCycleMs: null,
        dMs: stored.prior.dMs,
        requiredLevel: stored.prior.requiredLevel,
      },
      onlineMs: stored.levellingMoment.onlineMs,
      countMetOnlineMs: 0,
      seenBefore: true,
    }),
  });
  const update = (
    slow: Snapshot<SlowSnapshotData>,
    levelling: LevellingView,
    levelAfterInstall?: () => ReturnType<typeof levelAfterInstallMsOf>,
    nowMs = Date.parse(slow.receivedAt),
  ) =>
    rule.update({
      slowData: slow.data,
      slowGameTimeMs: slow.gameTimeMs,
      slowAtMs: Date.parse(slow.receivedAt),
      factionChoice: null,
      levelling,
      nowMs,
      // Levelling's install: it chose (c) at 09:15:26 (event 6015, from (d)) and left it as the Agent went at 09:18:18
      // (event 6040), so the levelling rule marks the cycle the install began as its own.
      ...(levelAfterInstall === undefined ? {} : { levelAfterInstall, levellingInstall: true }),
    });
  const dOf = (event: DestroyEstimateEvent | undefined) => event?.terms.find((term) => term.term === "D");
  const off: LevellingView = { applies: false, mode: "money", estimates: null, target: null, fit: null, lines: [] };

  // The brain's first look after its restart (08:32:38): first seen, levelling not yet looking.
  update(snapshots.slowLook, off);
  expect(events.map((each) => each.moment)).toEqual(["first seen"]);

  // 08:34:45: money waits for (d)'s income (none measured: the batcher preparing b-and-a). The meanwhile candidate,
  // (c) at the money in hand ($4.70e11: NeuroFlux Governor ×4 and A6's set), is exactly what was recorded, 45 h 10 min.
  const look = levellingFiguresOf(
    snapshots.staticBefore.data,
    snapshots.mediumLook.data,
    snapshots.slowLook.data,
    HACKING,
  );
  expect(look).not.toBeNull();
  // (a)'s rate as the first choice measured it three minutes on (the window's at 08:34:45 isn't stored): at ×7.32 any
  // rate batching earns puts (a) near 1e13 s, so the meanwhile candidate is (c) whatever it was.
  const lookEstimates = levellingEstimates(
    levellingInputsOf(
      look as NonNullable<typeof look>,
      REQUIRED,
      firstChoice.money,
      null,
      stored.levellingMoment.neuroFluxLevels,
      firstChoice.installAugmentations,
      null,
    ),
  );
  const meanwhile = chooseLevelling({ ...lookEstimates, batch: null }, "money");
  expect(meanwhile).toBe("install");
  expect((lookEstimates.install as number) * 1000).toBeCloseTo(stored.levellingMoment.dMs, 3);
  const waiting = view(lookEstimates, { waitingForIncome: true, meanwhile });
  // Fixed: no plan the brain would follow, so no estimate from it.
  expect(levellingEstimateMs(waiting)).toBeNull();
  update(snapshots.slowLook, waiting);
  expect(events.map((each) => each.moment)).toEqual(["first seen"]);

  // 08:37:45: the first choice with (d) weighed. Its estimates rebuilt from the snapshots equal the brain's event's.
  const first = levellingFiguresOf(
    snapshots.staticBefore.data,
    snapshots.mediumChoice.data,
    snapshots.slowChoice.data,
    HACKING,
  );
  const choiceEstimates = levellingEstimates(
    levellingInputsOf(
      first as NonNullable<typeof first>,
      REQUIRED,
      firstChoice.money,
      firstChoice.factor,
      firstChoice.neuroFluxLevels,
      firstChoice.installAugmentations,
      firstChoice.batch,
    ),
  );
  expect(choiceEstimates).toEqual(firstChoice.estimates);
  expect(chooseLevelling(choiceEstimates, "money")).toBe("batch");
  update(snapshots.slowChoice, view(choiceEstimates, { mode: "batch" }));
  expect(events.map((each) => each.moment)).toEqual(["first seen", "levelling"]);
  const atChoice = dOf(events.at(-1));
  expect(atChoice?.source).toBe("levelling's chosen candidate (#336)");
  expect(Math.round((atChoice?.ms as number) / 1000)).toBe(12_159);

  // 09:18:21: the levelling install, in the store's order. The new Agent's first medium snapshot (.570, only home
  // rooted), its static (.633), then the cycle's first slow (.664): the controller's snapshots then, and levelling's
  // figure not yet, as no levelling target is rooted (the prior's 8 h 1 min was recorded here).
  const afterInstall = (medium: Snapshot<MediumSnapshotData>) => () =>
    levelAfterInstallMsOf({
      staticData: snapshots.staticAfter.data,
      mediumData: medium.data,
      mediumGameTimeMs: medium.gameTimeMs,
      slowData: snapshots.slowInstall.data,
      hacking: HACKING,
    });
  expect(afterInstall(snapshots.mediumInstallFirst)()).toEqual({ notYet: "no levelling target rooted yet" });
  update(snapshots.slowInstall, off, afterInstall(snapshots.mediumInstallFirst));
  expect(events.map((each) => each.moment)).toEqual(["first seen", "levelling"]);
  // 09:18:31.593, the next medium snapshot, the network rooted: levelling's own estimate at the multipliers the install
  // left (×11.72), plus the re-root, 7,813 s.
  update(
    snapshots.slowInstall,
    off,
    afterInstall(snapshots.mediumInstall),
    Date.parse(snapshots.mediumInstall.receivedAt),
  );
  expect(events.map((each) => each.moment)).toEqual(["first seen", "levelling", "install"]);
  const atInstall = dOf(events.at(-1));
  expect(atInstall?.source).toMatch(/^levelling's estimate after the install \(#432\)/);
  expect(Math.round((atInstall?.ms as number) / 1000)).toBe(7_813);
  expect(atInstall?.ms).not.toBe(stored.install.dMs);
});
