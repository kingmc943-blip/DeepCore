import { world, system, BlockPermutation } from "@minecraft/server";
import { STAFF_TAG } from "./config.js";
import { tempBlocks } from "./shared.js";
import { isOreBlockEventActive } from "./events.js";

/* =====================  SETTINGS  ===================== */

// --- Void rescue ---
const VOID_TARGET = { x: 0.5, y: 0, z: 0.5 };
const VOID_Y = {
  "minecraft:overworld": -64,
  "minecraft:nether": 0,
  "minecraft:the_end": 0,
};
const DEFAULT_VOID_Y = -64;

// --- Regenerating mine (overworld only) ---
export const MINE_DIMENSION = "minecraft:overworld";
const MINE_MIN = { x: -304, y: -60, z: -17 };
const MINE_MAX = { x: -237, y: 72, z: 49 };

const REGEN_MS = 3000;       // bedrock lasts this long
const CHECK_TICKS = 5;       // how often the restore queue is checked
const MAX_RESTORES_PER_PASS = 150; // cap per check so it can never lag
const RETRY_MS = 2000;       // retry delay if the chunk isn't loaded

// Chance (0-1) that a regenerated stone/deepslate comes back as an ore.
// Everything not listed here comes back as plain stone/deepslate.
const STONE_ORES = [
  ["minecraft:coal_ore", 0.030],
  ["minecraft:copper_ore", 0.020],
  ["minecraft:iron_ore", 0.015],
  ["minecraft:lapis_ore", 0.007],
  ["minecraft:gold_ore", 0.004],
  ["minecraft:raw_iron_block", 0.00035],
  ["minecraft:raw_gold_block", 0.00015],
];
const DEEPSLATE_ORES = [
  // Deepslate is the higher-tier mine: more total ore, with better-value
  // ores available more often than in the stone mine.
  ["minecraft:deepslate_coal_ore", 0.035],
  ["minecraft:deepslate_copper_ore", 0.020],
  ["minecraft:deepslate_iron_ore", 0.018],
  ["minecraft:deepslate_redstone_ore", 0.012],
  ["minecraft:deepslate_lapis_ore", 0.010],
  ["minecraft:deepslate_gold_ore", 0.008],
  ["minecraft:deepslate_diamond_ore", 0.003],
  ["minecraft:deepslate_emerald_ore", 0.001],
  ["minecraft:raw_iron_block", 0.0005],
  ["minecraft:raw_gold_block", 0.00025],
];

/* =====================  VOID RESCUE  ===================== */

system.runInterval(() => {
  for (const player of world.getAllPlayers()) {
    try {
      const limit = VOID_Y[player.dimension.id] ?? DEFAULT_VOID_Y;
      if (player.location.y >= limit) continue;
      player.clearVelocity();
      player.teleport(VOID_TARGET, { dimension: player.dimension });
    } catch (e) {}
  }
}, 2);

/* =====================  REGEN MINE  ===================== */

const PROP_PREFIX = "skygen:";
// key "x,y,z" -> { x, y, z, t (restore time, epoch ms), id, s (block states) }
const pending = new Map();

export function inMine(l) {
  return (
    l.x >= MINE_MIN.x && l.x <= MINE_MAX.x &&
    l.y >= MINE_MIN.y && l.y <= MINE_MAX.y &&
    l.z >= MINE_MIN.z && l.z <= MINE_MAX.z
  );
}

// Small mining columns: each listed base coordinate plus six blocks upward.
const SPECIAL_MINE_COLUMNS = [
  { x: 11, z: 7 },
  { x: 15, z: 14 },
  { x: 23, z: 11 },
  { x: 13, z: -11 },
  { x: 21, z: -15 },
];
export function inSpecialMineColumns(l) {
  return l.y >= 0 && l.y <= 6 &&
    SPECIAL_MINE_COLUMNS.some((p) => l.x === p.x && l.z === p.z);
}
export function inMineRegenArea(l) {
  return inMine(l) || inSpecialMineColumns(l);
}

const ORE_TO_BLOCK = {
  coal_ore: "coal_block", deepslate_coal_ore: "coal_block",
  copper_ore: "raw_copper_block", deepslate_copper_ore: "raw_copper_block",
  iron_ore: "raw_iron_block", deepslate_iron_ore: "raw_iron_block",
  lapis_ore: "lapis_block", deepslate_lapis_ore: "lapis_block",
  redstone_ore: "redstone_block", deepslate_redstone_ore: "redstone_block",
  gold_ore: "raw_gold_block", deepslate_gold_ore: "raw_gold_block",
  diamond_ore: "diamond_block", deepslate_diamond_ore: "diamond_block",
  emerald_ore: "emerald_block", deepslate_emerald_ore: "emerald_block",
};
const ORE_BLOCK_IDS = new Set(Object.values(ORE_TO_BLOCK).map((b) => `minecraft:${b}`));
function asEventBlock(id) {
  if (!isOreBlockEventActive()) return id;
  const b = ORE_TO_BLOCK[id.replace("minecraft:", "")];
  return b ? `minecraft:${b}` : id;
}

function pickStoneType(base, player) {
  const table = base === "deepslate" ? DEEPSLATE_ORES : STONE_ORES;
  // Each ore has its own rarity level (0-3). Higher levels make that ore more common.
  const keyFor = (id) => {
    if (id.includes("coal")) return "coal";
    if (id.includes("copper")) return "copper";
    if (id.includes("iron")) return "iron";
    if (id.includes("lapis")) return "lapis";
    if (id.includes("redstone")) return "redstone";
    if (id.includes("gold")) return "gold";
    if (id.includes("diamond")) return "diamond";
    if (id.includes("emerald")) return "emerald";
    return "";
  };
  // Read the rarity tags from the player who broke this base block. The upgrade
  // is personal: another player's tags are never consulted for this roll.
  const weighted = table.map(([id, baseChance]) => {
    const key = keyFor(id);
    let level = 0;
    if (player && key) {
      for (let n = 1; n <= 3; n++) {
        if (player.hasTag(`sg_rate_${key}_${n}`)) level = n;
      }
    }
    // Each level doubles this ore's base weight: 1x / 2x / 4x / 8x.
    return [id, baseChance * (2 ** level)];
  });
  // Keep the unused probability as plain base rock; never normalize the table,
  // which would accidentally force an ore on every regeneration.
  let r = Math.random();
  for (const [id, chance] of weighted) {
    if (r < chance) return id;
    r -= chance;
  }
  return base === "deepslate" ? "minecraft:deepslate" : "minecraft:stone";
}

function makePermutation(id, states) {
  try {
    return BlockPermutation.resolve(id, states);
  } catch (e) {
    try { return BlockPermutation.resolve(id); } catch (e2) { return undefined; }
  }
}

// Saved to the world BEFORE the bedrock is placed, so a reload/crash at any
// moment can't lose the pending restore.
function scheduleRestore(x, y, z, id, states) {
  const key = `${x},${y},${z}`;
  const t = Date.now() + REGEN_MS;
  pending.set(key, { x, y, z, t, id, s: states });
  world.setDynamicProperty(PROP_PREFIX + key, JSON.stringify({ t, id, s: states }));
}

world.afterEvents.playerBreakBlock.subscribe((ev) => {
  if (ev.dimension.id !== MINE_DIMENSION) return;
  const loc = ev.block.location;
  if (!inMineRegenArea(loc)) return;
  if (ev.player.hasTag(STAFF_TAG)) return; // staff break blocks normally, no regen
  if (tempBlocks.has(`${loc.x},${loc.y},${loc.z}`)) return; // auto-breaking placed block

  const perm = ev.brokenBlockPermutation;
  const id = perm.type.id;
  if (id === "minecraft:bedrock") return;
  if (pending.has(`${loc.x},${loc.y},${loc.z}`)) return;

  // The mine layer determines the base material. This prevents a stone block in
  // the deep mine (or a deepslate block in the upper mine) from regenerating wrong.
  const deepLayer = loc.y < 0;

  const isOre = id.endsWith("_ore") || id === "minecraft:raw_iron_block" || id === "minecraft:raw_gold_block" || ORE_BLOCK_IDS.has(id);
  // The personal upgrade makes mined ores use the same bedrock-delay cycle as
  // regular mine blocks, then restore to this layer's base material.
  if (isOre && !inSpecialMineColumns(loc)) {
    const baseId = deepLayer ? "minecraft:deepslate" : "minecraft:stone";
    if (!ev.player.hasTag("sg_ore_bedrock_1") || ev.player.hasTag("sg_ore_bedrock_off")) {
      ev.block.setType(baseId);
      return;
    }
    scheduleRestore(loc.x, loc.y, loc.z, baseId, undefined);
    ev.block.setType("minecraft:bedrock");
    return;
  }

  let restoreId;
  let states;
  if (id === "minecraft:stone" || id === "minecraft:deepslate") {
    const base = deepLayer ? "deepslate" : "stone";
    restoreId = asEventBlock(pickStoneType(base, ev.player));
  }
  else {
    restoreId = id;
    states = perm.getAllStates();
  }

  scheduleRestore(loc.x, loc.y, loc.z, restoreId, states);
  ev.block.setType("minecraft:bedrock");
});

// Restore queue: only touches blocks that are due, capped per pass.
system.runInterval(() => {
  if (pending.size === 0) return;
  const now = Date.now();
  const dim = world.getDimension(MINE_DIMENSION);
  let done = 0;

  for (const [key, e] of pending) {
    if (e.t > now) continue;
    if (done >= MAX_RESTORES_PER_PASS) break;

    let block;
    try { block = dim.getBlock({ x: e.x, y: e.y, z: e.z }); } catch (err) { block = undefined; }
    if (!block) { e.t = now + RETRY_MS; continue; } // chunk unloaded, try later

    const perm = makePermutation(e.id, e.s);
    try {
      if (perm) block.setPermutation(perm);
    } catch (err) {
      e.t = now + RETRY_MS;
      continue;
    }
    pending.delete(key);
    world.setDynamicProperty(PROP_PREFIX + key, undefined);
    done++;
  }
}, CHECK_TICKS);

// On world load/reload: repeatedly recover persisted restores. The first script
// tick can occur before all world properties are ready, so retry briefly instead
// of silently missing bedrock placeholders after a Bedrock restart.
function recoverPendingRestores() {
  try {
    for (const k of world.getDynamicPropertyIds()) {
      if (!k.startsWith(PROP_PREFIX)) continue;
      try {
        const key = k.slice(PROP_PREFIX.length);
        const [x, y, z] = key.split(",").map(Number);
        const raw = world.getDynamicProperty(k);
        if (!raw) continue;
        const v = JSON.parse(raw);
        if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z) && v && typeof v.id === "string") {
          if (!pending.has(key)) pending.set(key, { x, y, z, t: Number(v.t) || Date.now(), id: v.id, s: v.s });
        }
      } catch (e) {
        // Leave malformed entries alone for this pass; a transient read should not erase data.
      }
    }
  } catch (e) {}
}
system.run(() => recoverPendingRestores());
system.runInterval(() => recoverPendingRestores(), 40);
