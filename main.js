import { inMineRegenArea } from "./core.js"; // void rescue + regenerating mine
import "./protect.js"; // no building in the mines, pickaxes only from the shop
import "./ui.js";      // shop / sell / miner NPC menus
import "./hud.js";     // bottom HUD: name, playtime, money, kills, deaths
import "./commands.js";  // /duel, /leaderboard, /builderlist
import "./events.js"; // timed global Haste and Blackout events
import "./nightvision.js"; // permanent night vision for everyone
import "./mining.js"; // mining stats, rare treasure caches and achievements


// BREAKER-OWNED AUTO PICKUP + XP ORB CLEANUP
// Items are assigned to the player who broke the block, not whoever is nearby.
import { world, system } from "@minecraft/server";

const recentBreaks = [];
const BREAK_MATCH_MS = 4000;
const BREAK_MATCH_RADIUS = 3.25;

world.afterEvents.playerBreakBlock.subscribe((ev) => {
  try {
    if (ev.dimension.id !== "minecraft:overworld" || !inMineRegenArea(ev.block.location)) return;
    recentBreaks.push({
      playerId: ev.player.id,
      dimensionId: ev.dimension.id,
      x: ev.block.location.x + 0.5,
      y: ev.block.location.y + 0.5,
      z: ev.block.location.z + 0.5,
      time: Date.now()
    });
  } catch (e) {}
});

world.afterEvents.entitySpawn.subscribe((ev) => {
  const entity = ev.entity;
  if (!entity || entity.typeId !== "minecraft:item") return;
  try {
    const now = Date.now();
    // Find the most recent nearby block break so the drop belongs to its breaker.
    let best = -1, bestDist = BREAK_MATCH_RADIUS * BREAK_MATCH_RADIUS;
    for (let i = recentBreaks.length - 1; i >= 0; i--) {
      const b = recentBreaks[i];
      if (now - b.time > BREAK_MATCH_MS) continue;
      if (b.dimensionId !== entity.dimension.id) continue;
      const dx = entity.location.x - b.x, dy = entity.location.y - b.y, dz = entity.location.z - b.z;
      const d = dx*dx + dy*dy + dz*dz;
      if (d <= bestDist) { best = i; bestDist = d; }
    }
    if (best < 0) return;
    const record = recentBreaks[best];
    const player = world.getAllPlayers().find(p => p.id === record.playerId);
    if (!player) return; // Leave the drop in the world if its breaker has left.
    const inventory = player.getComponent("inventory")?.container;
    const itemComp = entity.getComponent("item");
    const stack = itemComp?.itemStack;
    if (!inventory || !stack) return;
    const leftover = inventory.addItem(stack);
    if (leftover) itemComp.itemStack = leftover;
    else entity.remove();
  } catch (e) {}
});

// Expire old attribution records; they must never claim unrelated drops.
system.runInterval(() => {
  const cutoff = Date.now() - BREAK_MATCH_MS;
  while (recentBreaks.length && recentBreaks[0].time < cutoff) recentBreaks.shift();

  // XP is intentionally disabled only in the DeepCore mine; XP elsewhere is untouched.
  for (const dimension of [world.getDimension("overworld"), world.getDimension("nether"), world.getDimension("the_end")]) {
    try {
      for (const orb of dimension.getEntities({ type: "minecraft:xp_orb" })) {
        if (inMineRegenArea(orb.location)) orb.remove();
      }
    } catch (e) {}
  }
}, 2);

import "./contracts.js"; // daily mining contracts NPC

import "./settings.js"; // /settings: PvP on/off
import "./autoprocess.js"; // auto smelt and auto block converter upgrades
import "./tutorial.js"; // guided tutorial for new players (/tutorial)

import "./anvil.js"; // paid public anvil at -18 0 -5
import "./suggestions.js"; // /suggestion inbox
