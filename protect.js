import { world, system } from "@minecraft/server";
import { inMine, inSpecialMineColumns, MINE_DIMENSION } from "./core.js";
import { STAFF_TAG, SHOP_MARK } from "./config.js";
import { tempBlocks } from "./shared.js";
import { hudMessage } from "./hud.js";

const isStaff = (p) => p.hasTag(STAFF_TAG);
const say = (p, msg) => hudMessage(p, msg);
const placeItems = /(bucket|spawn_egg|flint_and_steel|fire_charge|boat|minecart|armor_stand|end_crystal)/;

// Decorative/utility blocks are protected from mining inside the mine region.
// Use the before-event so the block never breaks or enters the regeneration queue.
const MINE_UNBREAKABLE = new Set([
  "minecraft:oak_log",
  "minecraft:oak_wood",
  "minecraft:stripped_oak_log",
  "minecraft:stripped_oak_wood",
  "minecraft:oak_planks",
  "minecraft:oak_fence",
  "minecraft:oak_slab",
  "minecraft:oak_double_slab",
  "minecraft:grindstone",
  "minecraft:chain",
  "minecraft:iron_chain",
  "minecraft:iron_chains",
  "minecraft:lantern",
  "minecraft:soul_lantern",
]);

world.beforeEvents.playerBreakBlock?.subscribe((ev) => {
  const block = ev.block;
  if (isStaff(ev.player) || block.dimension.id !== MINE_DIMENSION || !inMine(block.location)) return;
  if (!MINE_UNBREAKABLE.has(block.typeId)) return;
  ev.cancel = true;
  say(ev.player, "§cYou can't mine this block.");
});

// Ore items are locked by progression. Every form is covered: ore blocks, raw items,
// raw blocks, ingots, gems, and storage blocks.
const ORE_FORMS = {
  coal: ["coal", "coal_block", "coal_ore", "deepslate_coal_ore"],
  copper: ["raw_copper", "copper_ingot", "copper_block", "raw_copper_block", "copper_ore", "deepslate_copper_ore"],
  iron: ["raw_iron", "iron_ingot", "iron_nugget", "iron_block", "raw_iron_block", "iron_ore", "deepslate_iron_ore"],
  lapis: ["lapis_lazuli", "lapis_block", "lapis_ore", "deepslate_lapis_ore"],
  redstone: ["redstone", "redstone_block", "redstone_ore", "deepslate_redstone_ore"],
  gold: ["raw_gold", "gold_ingot", "gold_nugget", "gold_block", "raw_gold_block", "gold_ore", "deepslate_gold_ore"],
  diamond: ["diamond", "diamond_block", "diamond_ore", "deepslate_diamond_ore"],
  emerald: ["emerald", "emerald_block", "emerald_ore", "deepslate_emerald_ore"],
};
const ORE_LOCK = new Map();
for (const [ore, forms] of Object.entries(ORE_FORMS)) for (const form of forms) ORE_LOCK.set(`minecraft:${form}`, ore);

world.afterEvents.playerPlaceBlock.subscribe((ev) => {
  const player = ev.player, block = ev.block;
  if (isStaff(player) || block.dimension.id !== MINE_DIMENSION || (!inMine(block.location) && !inSpecialMineColumns(block.location))) return;
  const { x, y, z } = block.location, key = `${x},${y},${z}`, id = block.typeId, dim = block.dimension;
  tempBlocks.add(key); say(player, "§7Blocks you place in the mines break automatically.");
  system.runTimeout(() => {
    try { const cur = dim.getBlock({ x, y, z }); if (cur && cur.typeId === id) dim.runCommand(`setblock ${x} ${y} ${z} air destroy`); } catch (e) {}
    tempBlocks.delete(key);
  }, 10);
});

// Barrels and all trapdoor variants are unusable in the specified protected cuboid.
const SEALED_INTERACTION_MIN = { x: -7, y: -1, z: -27 };
const SEALED_INTERACTION_MAX = { x: 6, y: 1, z: -11 };
function inSealedInteractionArea(l) {
  return l.x >= SEALED_INTERACTION_MIN.x && l.x <= SEALED_INTERACTION_MAX.x &&
    l.y >= SEALED_INTERACTION_MIN.y && l.y <= SEALED_INTERACTION_MAX.y &&
    l.z >= SEALED_INTERACTION_MIN.z && l.z <= SEALED_INTERACTION_MAX.z;
}
world.beforeEvents.playerInteractWithBlock?.subscribe((ev) => {
  if (isStaff(ev.player) || ev.block.dimension.id !== MINE_DIMENSION) return;
  const id = ev.block.typeId;
  if (!inSealedInteractionArea(ev.block.location)) return;
  if (id === "minecraft:barrel" || id.endsWith("_trapdoor")) {
    ev.cancel = true;
  }
});

world.beforeEvents.playerInteractWithBlock?.subscribe((ev) => {
  if (isStaff(ev.player) || !ev.itemStack || !placeItems.test(ev.itemStack.typeId)) return;
  if (ev.block.dimension.id !== MINE_DIMENSION || !inMine(ev.block.location)) return;
  ev.cancel = true; say(ev.player, "§cYou can't do that in the mines.");
});

// Delete locked ores from inventory and cursor/hand slots shortly after acquisition.
system.runInterval(() => {
  for (const p of world.getAllPlayers()) {
    if (isStaff(p)) continue;
    try {
      if (!p.hasTag("sg_ore_init")) p.addTag("sg_ore_init");
      const c = p.getComponent("inventory").container;
      const removed = new Set();
      for (let i = 0; i < c.size; i++) {
        const stack = c.getItem(i); if (!stack) continue;
        const ore = ORE_LOCK.get(stack.typeId);
        if (ore && !p.hasTag(`sg_ore_${ore}`)) { removed.add(ore); c.setItem(i, undefined); }
      }
      if (removed.size) say(p, `§cLocked ore removed: §f${[...removed].join(", ")}§c. Visit the Upgrades NPC to unlock it.`);

      let pickaxeRemoved = false;
      for (let i = 0; i < c.size; i++) {
        const stack = c.getItem(i);
        if (stack && stack.typeId.endsWith("_pickaxe") && !stack.getLore().includes(SHOP_MARK)) { c.setItem(i, undefined); pickaxeRemoved = true; }
      }
      if (pickaxeRemoved) say(p, "§cPickaxes can't be crafted - buy them from the shop!");
    } catch (e) {}
  }
}, 1);


// Free Build horizontal boundary: x=0..100, z=250..350; any Y in the Overworld.
const FREE_BUILD_MIN = { x: 0, z: 250 };
const FREE_BUILD_MAX = { x: 100, z: 350 };
function inFreeBuildArea(l, d) { return d?.id === "minecraft:overworld" && l.x >= 0 && l.x <= 100 && l.z >= 250 && l.z <= 350; }
const isShelf = (id) => /^minecraft:(oak|spruce|birch|jungle|acacia|dark_oak|mangrove|cherry|bamboo|crimson|warped)_shelf$/.test(id);
const isSign = (id) => id.endsWith("_sign") || id.endsWith("_wall_sign") || id === "minecraft:sign";
world.beforeEvents.playerInteractWithBlock?.subscribe((ev) => {
  if (isStaff(ev.player) || inFreeBuildArea(ev.block.location, ev.block.dimension)) return;
  const id = ev.block.typeId;
  const stripsLog = !!ev.itemStack && ev.itemStack.typeId.endsWith("_axe") && /(?:_log|_wood|_stem|_hyphae|bamboo_block)$/.test(id) && !id.includes("stripped_");
  if (isShelf(id) || id.endsWith("_trapdoor") || isSign(id) || stripsLog) { ev.cancel = true; }
});
// Disable all boat variants, chest boats, minecarts and piston placement for non-staff.
const forbiddenPlaceItem = (id) => /(?:^|:)(?:[a-z_]*boat|[a-z_]*chest_boat|minecart|[a-z_]*minecart|piston|sticky_piston|armor_stand)$/.test(id);
world.beforeEvents.itemUse?.subscribe((ev) => {
  if (isStaff(ev.source) || !ev.itemStack || !forbiddenPlaceItem(ev.itemStack.typeId)) return;
  ev.cancel = true; say(ev.source, "§cBoats, minecarts, pistons, and armor stands are disabled.");
});
world.beforeEvents.itemUseOn?.subscribe((ev) => {
  if (isStaff(ev.source) || !ev.itemStack || !forbiddenPlaceItem(ev.itemStack.typeId)) return;
  ev.cancel = true; say(ev.source, "§cBoats, minecarts, pistons, and armor stands are disabled.");
});
world.beforeEvents.playerPlaceBlock?.subscribe((ev) => {
  if (isStaff(ev.player)) return;
  const id = ev.permutationBeingPlaced?.type?.id ?? "";
  if (id === "minecraft:piston" || id === "minecraft:sticky_piston" || id.endsWith("_piston")) { ev.cancel = true; say(ev.player, "§cPistons are disabled."); }
});
