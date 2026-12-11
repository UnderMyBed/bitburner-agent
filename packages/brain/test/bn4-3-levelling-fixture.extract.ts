// #432: how ./bn4-3-levelling-fixture.json was made, from a copy of the store opened read-only (never the live one):
//   node packages/brain/test/bn4-3-levelling-fixture.extract.ts <copy>/telemetry.sqlite <out.json>
// BN4.3's snapshots at levelling's moment (08:34:45Z), its first choice (08:37:45Z) and the install in the store's order
// (the new Agent's first medium snapshot 09:18:21.570, static .633, slow .664, the next medium 09:18:31.593), pruned to
// the fields the brain's levelling functions read; it fails unless the pruned snapshots score as the whole ones do.
// The brain's levellingChosen at 08:37:45 (event 6008) and the estimates it recorded (events 6006, 6046) beside them.
import "../src/augmentations.ts";
import { writeFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import {
  levellingEstimates,
  type MediumSnapshotData,
  type SlowSnapshotData,
  type StaticSnapshotData,
} from "@bitburner-agent/core";
import { bitNodeHackingOf } from "../src/batcher.ts";
import { levelAfterInstallMsOf, levellingFiguresOf, levellingInputsOf } from "../src/levelling.ts";

interface Snapshot<Data> {
  receivedAt: string;
  gameTimeMs: number;
  data: Data;
}

const [dbPath, outFile] = process.argv.slice(2);
if (dbPath === undefined || outFile === undefined) throw new Error("usage: <copy>/telemetry.sqlite <out.json>");
const db = new DatabaseSync(dbPath, { readOnly: true });

function snapshotAt<Data>(tier: "static" | "medium" | "slow", iso: string): Snapshot<Data> {
  const row = db
    .prepare(
      "SELECT received_at_ms, game_time_ms, data FROM snapshots INDEXED BY snapshots_by_tier_and_time " +
        "WHERE environment = 'E0' AND tier = ? AND received_at_ms = ?",
    )
    .get(tier, Date.parse(iso)) as { received_at_ms: number; game_time_ms: number; data: string } | undefined;
  if (row === undefined) throw new Error(`no ${tier} snapshot at ${iso}`);
  return {
    receivedAt: new Date(row.received_at_ms).toISOString(),
    gameTimeMs: row.game_time_ms,
    data: JSON.parse(row.data) as Data,
  };
}
const detailOf = (id: number) =>
  JSON.parse((db.prepare("SELECT detail FROM events WHERE id = ?").get(id) as { detail: string }).detail);

const pick = (object: object, keys: readonly string[]) =>
  Object.fromEntries(keys.filter((key) => key in object).map((key) => [key, (object as Record<string, unknown>)[key]]));
const pruneStatic = (s: Snapshot<StaticSnapshotData>): Snapshot<StaticSnapshotData> => ({
  ...s,
  data: {
    servers: s.data.servers.map((server) =>
      pick(server, [
        "hostname",
        "purchasedByPlayer",
        "moneyMax",
        "minDifficulty",
        "requiredHackingSkill",
        "serverGrowth",
        "baseDifficulty",
      ]),
    ),
  } as unknown as StaticSnapshotData,
});
const pruneMedium = (s: Snapshot<MediumSnapshotData>): Snapshot<MediumSnapshotData> => ({
  ...s,
  data: {
    player: pick(s.data.player, ["skills", "exp", "mults", "money"]),
    servers: s.data.servers.map((server) => pick(server, ["hostname", "hasAdminRights", "maxRam", "hackDifficulty"])),
  } as unknown as MediumSnapshotData,
});
const pruneSlow = (s: Snapshot<SlowSnapshotData>): Snapshot<SlowSnapshotData> => ({
  ...s,
  data: { resetInfo: s.data.resetInfo } as SlowSnapshotData,
});

type Snapshots = ReturnType<typeof read>;
function read() {
  return {
    staticBefore: snapshotAt<StaticSnapshotData>("static", "2026-11-15T08:32:44.768Z"),
    staticAfter: snapshotAt<StaticSnapshotData>("static", "2026-11-15T09:18:21.633Z"),
    slowLook: snapshotAt<SlowSnapshotData>("slow", "2026-11-15T08:33:44.982Z"),
    mediumLook: snapshotAt<MediumSnapshotData>("medium", "2026-11-15T08:34:45.179Z"),
    slowChoice: snapshotAt<SlowSnapshotData>("slow", "2026-11-15T08:36:45.619Z"),
    mediumChoice: snapshotAt<MediumSnapshotData>("medium", "2026-11-15T08:37:45.666Z"),
    mediumInstallFirst: snapshotAt<MediumSnapshotData>("medium", "2026-11-15T09:18:21.570Z"),
    slowInstall: snapshotAt<SlowSnapshotData>("slow", "2026-11-15T09:18:21.664Z"),
    mediumInstall: snapshotAt<MediumSnapshotData>("medium", "2026-11-15T09:18:31.593Z"),
  };
}
const full = read();
const pruned: Snapshots = {
  staticBefore: pruneStatic(full.staticBefore),
  staticAfter: pruneStatic(full.staticAfter),
  slowLook: pruneSlow(full.slowLook),
  mediumLook: pruneMedium(full.mediumLook),
  slowChoice: pruneSlow(full.slowChoice),
  mediumChoice: pruneMedium(full.mediumChoice),
  mediumInstallFirst: pruneMedium(full.mediumInstallFirst),
  slowInstall: pruneSlow(full.slowInstall),
  mediumInstall: pruneMedium(full.mediumInstall),
};

// The same figures from the whole snapshots and the pruned ones, through the brain's functions.
const hacking = bitNodeHackingOf(4).multipliers;
const choice = detailOf(6008);
const batch = {
  incomePerSecond: choice.batch.incomePerSecond,
  ladder: choice.batch.ladder,
  augmentations: choice.batch.augmentations,
};
function scored(s: Snapshots) {
  const look = levellingFiguresOf(s.staticBefore.data, s.mediumLook.data, s.slowLook.data, hacking);
  const first = levellingFiguresOf(s.staticBefore.data, s.mediumChoice.data, s.slowChoice.data, hacking);
  if (look === null || first === null) throw new Error("no levelling figures");
  const afterInstall = (medium: Snapshot<MediumSnapshotData>) =>
    levelAfterInstallMsOf({
      staticData: s.staticAfter.data,
      mediumData: medium.data,
      mediumGameTimeMs: medium.gameTimeMs,
      slowData: s.slowInstall.data,
      hacking,
    });
  return {
    look: levellingEstimates(levellingInputsOf(look, 9000, choice.money, null, 4, choice.installAugmentations)).install,
    choice: levellingEstimates(
      levellingInputsOf(
        first,
        9000,
        choice.money,
        choice.factor,
        choice.neuroFluxLevels,
        choice.installAugmentations,
        batch,
      ),
    ),
    installFirst: afterInstall(s.mediumInstallFirst),
    install: afterInstall(s.mediumInstall),
  };
}
const whole = JSON.stringify(scored(full));
console.log(`whole : ${whole}`);
console.log(`pruned: ${JSON.stringify(scored(pruned))}`);
if (JSON.stringify(scored(pruned)) !== whole) throw new Error("the pruned snapshots score differently");

const fixture = {
  about:
    "BN4.3 (2026-11-15), #432's hindcast: the snapshots at levelling's moment (08:34:45Z), its first choice (08:37:45Z) " +
    "and the install in the store's order (the new Agent's first medium snapshot 09:18:21.570Z, its static .633, slow " +
    ".664, the next medium 09:18:31.593Z), from a read-only copy of the store taken 2026-12-10, pruned to the fields " +
    "the brain's levelling functions read (./bn4-3-levelling-fixture.extract.ts, checked to score as the whole " +
    "snapshots); the brain's levellingChosen at 08:37:45 (event 6008) and the estimates it recorded (events 6006, 6046).",
  stored: {
    levellingMoment: {
      atMs: Date.parse("2026-11-15T08:34:45.179Z"),
      onlineMs: 99041377,
      dMs: 162646506.2266659,
      neuroFluxLevels: 4,
    },
    install: { atMs: Date.parse("2026-11-15T09:18:21.664Z"), onlineMs: 101718007, dMs: 28881459 },
    prior: { bitNode: "BN4.2", dMs: 28881459, requiredLevel: 9000 },
  },
  firstChoice: {
    atMs: Date.parse("2026-11-15T08:37:45.666Z"),
    money: choice.money,
    factor: choice.factor,
    neuroFluxLevels: choice.neuroFluxLevels,
    installAugmentations: choice.installAugmentations,
    batch,
    estimates: choice.estimates,
  },
  snapshots: pruned,
};
writeFileSync(outFile, `${JSON.stringify(fixture, null, 2)}\n`);
console.log(`wrote ${outFile}`);
db.close();
