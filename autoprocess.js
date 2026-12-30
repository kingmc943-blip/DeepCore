import { world, system, ItemStack } from "@minecraft/server";
import { AUTOMATION } from "./config.js";

const TAG_SMELT = AUTOMATION[0].tag, TAG_BLOCK = AUTOMATION[1].tag;
const M = (id) => `minecraft:${id}`;

// Auto Smelt: what each item turns into
const SMELT = {
  raw_iron: "iron_ingot", raw_copper: "copper_ingot", raw_gold: "gold_ingot",
  raw_iron_block: "iron_block", raw_copper_block: "copper_block", raw_gold_block: "gold_block",
  cobblestone: "stone", cobbled_deepslate: "deepslate",
};
// Auto Block Converter: 9 of the item -> 1 block
const COMPRESS = {
  coal: "coal_block", lapis_lazuli: "lapis_block", redstone: "redstone_block", diamond: "diamond_block", emerald: "emerald_block",
  raw_copper: "raw_copper_block", copper_ingot: "copper_block",
  raw_iron: "raw_iron_block", iron_ingot: "iron_block",
  raw_gold: "raw_gold_block", gold_ingot: "gold_block",
};
const short = (id) => id.replace("minecraft:", "");

// Only these item types are ever touched. Everything else in the inventory stays exactly where it is.
const SMELT_TYPES = new Set([...Object.values(SMELT)].map(M));
const BLOCK_TYPES = new Set([...Object.keys(COMPRESS), ...Object.values(COMPRESS)].map(M));

// Smelt in place: raw ore -> ingot, cobblestone -> stone, ... (same slot, same amount)
function smeltSlot(c, slot) {
  const stack = c.getItem(slot);
  if (!stack) return;
  const to = SMELT[short(stack.typeId)];
  if (to) c.setItem(slot, new ItemStack(M(to), stack.amount));
}

// Merge scattered stacks of the given item types into full stacks (moves nothing else).
function consolidate(c, types) {
  const target = new Map(); // typeId -> slot of the stack we are filling
  for (let i = 0; i < c.size; i++) {
    const s = c.getItem(i);
    if (!s || !types.has(s.typeId)) continue;
    const t = target.get(s.typeId);
    if (t === undefined) { target.set(s.typeId, i); continue; }
    const dest = c.getItem(t);
    if (!dest || dest.amount >= dest.maxAmount || !dest.isStackableWith(s)) { target.set(s.typeId, i); continue; }
    const move = Math.min(dest.maxAmount - dest.amount, s.amount);
    dest.amount += move;
    c.setItem(t, dest);
    if (move >= s.amount) c.setItem(i, undefined);
    else { s.amount -= move; c.setItem(i, s); target.set(s.typeId, i); }
  }
}

// Pack every 9 of an item (counted across all its stacks) into one block.
function compress(p, c) {
  const totals = new Map();
  for (let i = 0; i < c.size; i++) {
    const s = c.getItem(i);
    if (s && COMPRESS[short(s.typeId)]) totals.set(s.typeId, (totals.get(s.typeId) ?? 0) + s.amount);
  }
  for (const [typeId, total] of totals) {
    const blocks = Math.floor(total / 9);
    if (blocks < 1) continue;
    const blockId = M(COMPRESS[short(typeId)]);

    // take 9 per block out of the stacks, remembering which slots were emptied
    let toTake = blocks * 9;
    const freed = [];
    for (let i = 0; i < c.size && toTake > 0; i++) {
      const s = c.getItem(i);
      if (!s || s.typeId !== typeId) continue;
      const take = Math.min(s.amount, toTake);
      toTake -= take;
      if (take >= s.amount) { c.setItem(i, undefined); freed.push(i); }
      else { s.amount -= take; c.setItem(i, s); }
    }

    // top up existing block stacks first
    let left = blocks;
    for (let i = 0; i < c.size && left > 0; i++) {
      const s = c.getItem(i);
      if (!s || s.typeId !== blockId || s.amount >= s.maxAmount) continue;
      const add = Math.min(s.maxAmount - s.amount, left);
      s.amount += add; left -= add;
      c.setItem(i, s);
    }
    // then use a slot that was just emptied, then any free slot, then drop what's left
    while (left > 0) {
      const n = Math.min(left, 64);
      left -= n;
      const stack = new ItemStack(blockId, n);
      if (freed.length) c.setItem(freed.shift(), stack);
      else { const over = c.addItem(stack); if (over) p.dimension.spawnItem(over, p.location); }
    }
  }
}

system.runInterval(() => {
  for (const p of world.getAllPlayers()) {
    try {
      const doSmelt = p.hasTag(TAG_SMELT) && !p.hasTag(`${TAG_SMELT}_off`);
      const doBlock = p.hasTag(TAG_BLOCK) && !p.hasTag(`${TAG_BLOCK}_off`);
      if (!doSmelt && !doBlock) continue;
      const c = p.getComponent("inventory")?.container;
      if (!c) continue;

      if (doSmelt) for (let i = 0; i < c.size; i++) smeltSlot(c, i);

      // tidy up the item types these upgrades produce/consume so they stack properly
      const tidy = new Set();
      if (doSmelt) for (const t of SMELT_TYPES) tidy.add(t);
      if (doBlock) for (const t of BLOCK_TYPES) tidy.add(t);
      consolidate(c, tidy);

      if (doBlock) compress(p, c);
    } catch (e) { console.warn(`[DeepCore] auto process: ${e}`); }
  }
}, 10);
