import { world, system } from "@minecraft/server";
import { getMoney, changeMoney, money } from "./eco.js";

// The public anvil is pay-per-use and is automatically restored if it breaks.
const ANVIL_LOCATION = { x: -18, y: 0, z: -5 };
const ANVIL_DIMENSION = "minecraft:overworld";
const ANVIL_TYPES = new Set([
  "minecraft:anvil",
  "minecraft:chipped_anvil",
  "minecraft:damaged_anvil",
]);
const USE_COST = 1000;
let replacementType = "minecraft:anvil";

function getAnvilBlock() {
  try {
    return world.getDimension(ANVIL_DIMENSION).getBlock(ANVIL_LOCATION);
  } catch (e) {
    return undefined;
  }
}

// Remember the current anvil's wear state so a broken anvil returns in the same form.
const initialBlock = getAnvilBlock();
if (initialBlock && ANVIL_TYPES.has(initialBlock.typeId)) replacementType = initialBlock.typeId;

world.beforeEvents.playerInteractWithBlock?.subscribe((ev) => {
  const { x, y, z } = ev.block.location;
  if (ev.block.dimension.id !== ANVIL_DIMENSION || x !== ANVIL_LOCATION.x || y !== ANVIL_LOCATION.y || z !== ANVIL_LOCATION.z) return;
  if (!ANVIL_TYPES.has(ev.block.typeId)) return;

  replacementType = ev.block.typeId;
  const balance = getMoney(ev.player);
  if (balance < USE_COST) {
    ev.cancel = true;
    try { ev.player.sendMessage(`§cUsing this anvil costs ${money(USE_COST)}. You need ${money(USE_COST - balance)} more.`); } catch (e) {}
    return;
  }

  changeMoney(ev.player, -USE_COST);
  try { ev.player.sendMessage(`§aAnvil fee paid: §f${money(USE_COST)}§a.`); } catch (e) {}
});

// Players cannot permanently remove the public anvil by mining it.
world.beforeEvents.playerBreakBlock?.subscribe((ev) => {
  const { x, y, z } = ev.block.location;
  if (ev.block.dimension.id !== ANVIL_DIMENSION || x !== ANVIL_LOCATION.x || y !== ANVIL_LOCATION.y || z !== ANVIL_LOCATION.z) return;
  if (!ANVIL_TYPES.has(ev.block.typeId)) return;
  replacementType = ev.block.typeId;
  ev.cancel = true;
  try { ev.player.sendMessage("§cThis anvil is maintained and cannot be removed."); } catch (e) {}
});

// Vanilla anvils can break from repeated use without a player mining the block.
// Restore the fixed public anvil if that happens.
system.runInterval(() => {
  const block = getAnvilBlock();
  if (!block || ANVIL_TYPES.has(block.typeId)) {
    if (block && ANVIL_TYPES.has(block.typeId)) replacementType = block.typeId;
    return;
  }
  if (block.typeId !== "minecraft:air" && block.typeId !== "minecraft:cave_air" && block.typeId !== "minecraft:void_air") return;
  try { block.setType(replacementType); } catch (e) {}
}, 5);
