import { world, system, ItemStack } from "@minecraft/server";
import { ListForm, show } from "./forms.js";
import { hudExtra } from "./hud.js";
import { inMineRegenArea } from "./core.js";
import { MET_TAG, SHOP_MARK, ORE_ORDER } from "./config.js";

/* New-player tutorial. Players can't see coordinates, so we guide them with a sparkle trail,
   a glowing pillar over the NPC, an animated arrow on the action bar and short typed chat messages. */

const STEP_KEY = "dc_tut";        // current step number while the tutorial is running
const DONE_KEY = "dc_tut_done";   // finished or skipped
const SPAWN_AREA_MINER = { x: 17, y: 0, z: -2 };

const firstOre = ORE_ORDER[0];
const STEPS = [
  { id: "merchant", short: "Talk to the Merchant", subtitle: "Get your first pickaxe", target: { x: 4, y: 0, z: -14 }, kind: "shop",
    intro: [
      "§fFollow the glowing green pillar to the §6Merchant §fand right-click (tap) him for a free pickaxe.",
      "§7You can skip this tutorial any time with /tutorial.",
    ],
    done: ["§aYou got a Wooden Pickaxe! §7Better ones are sold here."] },
  { id: "miner", short: "Talk to the Miner, pick FLOOR 1", subtitle: "Ride the elevator", target: SPAWN_AREA_MINER, kind: null,
    intro: ["§fNext, find the §6Miner §fand pick §aFLOOR 1 §f(free) to ride down to the mines."],
    done: ["§aYou're in the mines - this is where you earn money."] },
  { id: "mine", short: "Mine until your pickaxe breaks", subtitle: "Break blocks with your pickaxe", target: null, kind: null,
    intro: [
      "§fHold left-click on the stone to mine it. Blocks go straight into your inventory and grow back after 3 seconds.",
      "§fKeep mining until your pickaxe §cbreaks§f - they wear out!",
    ],
    done: ["§cYour pickaxe broke - that's normal! §7You'll buy a new one soon."] },
  { id: "miner2", short: "Talk to the Miner, pick SPAWN", subtitle: "Go back up", target: { x: -249, y: 18, z: 28 }, kind: null,
    intro: ["§fFind the §6Miner §fagain and choose §eSPAWN §fto go back up (free)."],
    done: ["§aBack at spawn! Time to sell what you mined."] },
  { id: "sell", short: "Talk to the Seller", subtitle: "Turn blocks into money", target: { x: -4, y: 0, z: -14 }, kind: "sell",
    intro: ["§fTalk to the §6Seller §fand press §aSELL ALL §fto turn your blocks into money."],
    done: ["§aMoney! §7Mine, sell, upgrade. Buy a new pickaxe at the Merchant."] },
  { id: "upgrades", short: "Visit the Upgrades NPC", subtitle: "Spend money to get stronger", target: { x: -4, y: 0, z: -23 }, kind: "upgrades",
    intro: ["§fThe §6Upgrades NPC §fturns money into power: unlock ores, find them more often, and sell for more."],
    done: [`§7Tip: start with Ore Access. ${firstOre.name} is only §6$${firstOre.cost}§7.`] },
  { id: "contracts", short: "Visit the Daily Quest NPC", subtitle: "Daily contracts pay extra cash", target: { x: -2, y: 0, z: 4 }, kind: "contracts",
    intro: ["§fThe §6Daily Quest NPC §fgives you 3 goals every day that pay bonus cash."],
    done: ["§7They reset every day at midnight UTC."] },
  { id: "info", short: "Visit the How to Play NPC", subtitle: "Help is always here", target: { x: -3, y: 0, z: -3 }, kind: "info",
    intro: ["§fThe §6Info NPC §fexplains everything. Visit him any time you're stuck!"],
    done: [] },
];
const N = STEPS.length;

/* ---------- helpers ---------- */
const rt = new Map(); // player id -> runtime state for the current step
const idx = (p) => { const n = p.getDynamicProperty(STEP_KEY); return typeof n === "number" ? n : -1; };
const tell = (p, m) => { try { p.sendMessage(m); } catch (e) {} };
const snd = (p, id) => { try { p.playSound(id); } catch (e) {} };
const spawn = (p, id, loc) => { try { p.spawnParticle(id, loc); } catch (e) {} };

function hasPick(p) {
  try {
    const c = p.getComponent("inventory").container;
    for (let i = 0; i < c.size; i++) { const s = c.getItem(i); if (s && s.typeId.endsWith("_pickaxe")) return true; }
  } catch (e) {}
  return false;
}
function heldPickLeft(p) {
  try {
    const s = p.getComponent("inventory").container.getItem(p.selectedSlotIndex);
    if (!s || !s.typeId.endsWith("_pickaxe")) return null;
    const d = s.getComponent("minecraft:durability");
    return d ? d.maxDurability - d.damage : null;
  } catch (e) { return null; }
}
function ensurePick(p) {
  if (hasPick(p)) return;
  try {
    const s = new ItemStack("minecraft:wooden_pickaxe", 1);
    s.setLore([SHOP_MARK]);
    const left = p.getComponent("inventory").container.addItem(s);
    if (left) p.dimension.spawnItem(left, p.location);
    tell(p, "§7Here's a Wooden Pickaxe for the lesson.");
  } catch (e) {}
}

// Chat lines appear one after another, like someone talking to you.
function typed(p, lines, token, gap = 70, first = 20) {
  lines.forEach((line, i) => system.runTimeout(() => {
    const r = rt.get(p.id);
    if (!r || r.token !== token) return;
    tell(p, line);
  }, first + i * gap));
}

function burst(p, n = 8, radius = 1.2) {
  const l = p.location;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2;
    spawn(p, "minecraft:totem_particle", { x: l.x + Math.cos(a) * radius, y: l.y + 1 + (k % 3) * 0.4, z: l.z + Math.sin(a) * radius });
  }
}

/* ---------- flow ---------- */
function startStep(p, resumed = false) {
  const i = idx(p), step = STEPS[i];
  if (!step) return;
  const r = { token: (rt.get(p.id)?.token ?? 0) + 1, mined: 0, hadPick: false, noPick: 0, completing: false };
  rt.set(p.id, r);
  if (i === 0 && !resumed) {
    try { p.onScreenDisplay.setTitle("§6§lTutorial", { subtitle: "§7Follow the glowing trail", fadeInDuration: 10, stayDuration: 40, fadeOutDuration: 20 }); } catch (e) {}
  }
  if (step.id === "mine") ensurePick(p);
  typed(p, resumed ? ["§7Welcome back! Let's continue the tutorial.", ...step.intro.filter((l) => !l.includes("Welcome to DeepCore"))] : step.intro, r.token);
}

function begin(p) {
  p.setDynamicProperty(DONE_KEY, false);
  p.setDynamicProperty(STEP_KEY, 0);
  startStep(p);
}

function end(p, completed) {
  p.setDynamicProperty(STEP_KEY, undefined);
  p.setDynamicProperty(DONE_KEY, true);
  rt.delete(p.id);
  hudExtra.delete(p.id);
  if (completed) {
    burst(p, 12, 1.5); snd(p, "random.levelup");
    try { p.onScreenDisplay.setTitle("§6§lTUTORIAL COMPLETE!", { subtitle: "§fYou're ready to mine!", fadeInDuration: 10, stayDuration: 80, fadeOutDuration: 30 }); } catch (e) {}
    tell(p, "§6You're ready! §fMine §7-> §fSell §7-> §fUpgrade §7-> §fRepeat. §7(/tutorial replays this)");
  } else {
    tell(p, "§7Tutorial stopped. Type §e/tutorial §7to start it again any time. The Info NPC has a full guide.");
  }
}

function complete(p) {
  const r = rt.get(p.id);
  if (!r || r.completing) return;
  r.completing = true;
  const i = idx(p), step = STEPS[i];
  burst(p); snd(p, "random.orb");
  typed(p, step.done, r.token, 60, 20);
  const wait = 30 + step.done.length * 60 + 30;
  system.runTimeout(() => {
    const cur = rt.get(p.id);
    if (!cur || cur.token !== r.token) return;
    if (i + 1 >= N) end(p, true);
    else { p.setDynamicProperty(STEP_KEY, i + 1); startStep(p); }
  }, wait);
}

// Called from the NPC interaction hook in ui.js
export function tutorialOnNpc(player, kind) {
  const i = idx(player);
  if (i < 0) return;
  const step = STEPS[i], r = rt.get(player.id);
  if (!step || !r || step.kind !== kind) return;
  system.runTimeout(() => { if (rt.get(player.id) === r) complete(player); }, 60); // let them see the menu first
}

world.afterEvents.playerBreakBlock.subscribe((ev) => {
  const p = ev.player;
  const i = idx(p);
  if (i < 0 || STEPS[i].id !== "mine") return;
  const r = rt.get(p.id);
  if (r) r.mined++;
  const before = ev.itemStackBeforeBreak, after = ev.itemStackAfterBreak;
  if (before && before.typeId.endsWith("_pickaxe") && !after) complete(p); // the pickaxe just broke
});

/* ---------- guidance: animated arrow + sparkle trail + pillar ---------- */
function arrowText(p, t, phase) {
  const dx = t.x + 0.5 - p.location.x, dz = t.z + 0.5 - p.location.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 4) return { text: "§aYou're here - right-click the NPC", dist };
  let diff = (Math.atan2(-dx, dz) * 180) / Math.PI - p.getRotation().y;
  while (diff > 180) diff -= 360;
  while (diff < -180) diff += 360;
  const f = phase % 3, a = Math.abs(diff), meters = Math.round(dist);
  let label, arrow, right = false;
  if (a < 25) { label = "§aStraight ahead"; arrow = ["§a^", "§a^^", "§a^^^"][f]; }
  else if (a > 140) { label = "§cTurn around"; arrow = ["§cv", "§cvv", "§cvvv"][f]; }
  else if (diff > 0) { label = "§eTurn right"; arrow = ["§e>", "§e>>", "§e>>>"][f]; right = true; }
  else { label = "§eTurn left"; arrow = ["§e<", "§e<<", "§e<<<"][f]; }
  const core = `${label} §7(${meters}m)`;
  return { text: right ? `${core} ${arrow}` : `${arrow} ${core}`, dist };
}

function sparkle(p, t, dist, phase) {
  const px = p.location.x, py = p.location.y, pz = p.location.z;
  if (dist > 4) {
    const ux = (t.x + 0.5 - px) / dist, uz = (t.z + 0.5 - pz) / dist;
    for (let k = 0; k < 4; k++) {
      const d = 3 + k * 3 + (phase % 3) * 0.8;
      if (d > dist - 1) break;
      spawn(p, "minecraft:endrod", { x: px + ux * d, y: py + 0.9, z: pz + uz * d });
    }
  }
  if (dist < 48) for (let k = 0; k < 5; k++) spawn(p, "minecraft:villager_happy", { x: t.x + 0.5, y: t.y + 0.3 + k * 1.1, z: t.z + 0.5 });
}

function inMines(p) { return p.dimension.id === "minecraft:overworld" && inMineRegenArea(p.location); }

const firstSeen = new Map();
function maybeAutoStart(p) {
  if (p.getDynamicProperty(DONE_KEY) === true) return;
  if (p.hasTag(MET_TAG)) { p.setDynamicProperty(DONE_KEY, true); return; } // played before the tutorial existed
  if (!p.hasTag("sg_welcomed")) return;                                      // wait for the welcome message
  if (!firstSeen.has(p.id)) firstSeen.set(p.id, system.currentTick);
  if (system.currentTick - firstSeen.get(p.id) < 160) return;                // give them ~8 seconds to look around first
  begin(p);
}

system.runInterval(() => {
  const phase = Math.floor(system.currentTick / 10);
  for (const p of world.getAllPlayers()) {
    try {
      const i = idx(p);
      if (i < 0) { maybeAutoStart(p); continue; }
      let r = rt.get(p.id);
      if (!r) { startStep(p, true); r = rt.get(p.id); if (!r) continue; }
      const step = STEPS[i];
      const head = `§6Step ${i + 1}/${N}`;

      if (r.completing) { hudExtra.set(p.id, `${head} §8- §aDone!`); continue; }

      const here = inMines(p);
      let target = step.target, extra = null;
      if (step.id === "miner") { if (here) { complete(p); continue; } }
      else if (step.id === "miner2") { if (!here) { complete(p); continue; } }
      else if (step.id === "mine") {
        if (!here) { target = SPAWN_AREA_MINER; extra = "§cYou left the mines! §fTalk to the Miner and choose FLOOR 1."; }
        else {
          target = null;
          if (hasPick(p)) { r.hadPick = true; r.noPick = 0; }
          else if (r.hadPick && ++r.noPick >= 2) { complete(p); continue; }
          const left = heldPickLeft(p);
          extra = `§fMine the stone! §7Pickaxe uses left: §f${left ?? "?"} §8| §7Mined: §f${r.mined}`;
        }
      }

      let line2 = extra ?? `§f${step.short}`;
      if (target) {
        const a = arrowText(p, target, phase);
        line2 = `§f${step.short} §8| ${a.text}`;
        sparkle(p, target, a.dist, phase);
      }
      hudExtra.set(p.id, `${head} §8- ${line2}`);
    } catch (e) {}
  }
}, 10);

world.afterEvents.playerLeave.subscribe((ev) => { rt.delete(ev.playerId); hudExtra.delete(ev.playerId); firstSeen.delete(ev.playerId); });

/* ---------- /tutorial ---------- */
export async function openTutorial(player) {
  const i = idx(player);
  const form = ListForm().title("§l§6TUTORIAL");
  if (i >= 0) {
    form.body(`§fYou're on §6step ${i + 1} of ${N}§f: ${STEPS[i].short}\n\n§7Do you want to stop the tutorial? You can start it again later with /tutorial.`)
      .button("§l§aKeep going\n§7Continue the tutorial", "textures/items/emerald")
      .button("§l§cStop the tutorial\n§7Skip the rest", "textures/blocks/barrier");
    const res = await show(player, form);
    if (res.canceled || res.selection === 0) return;
    end(player, false);
  } else {
    form.body("§fThe tutorial walks you through everything: getting a pickaxe, mining, selling, upgrades, daily quests and where to get help.")
      .button("§l§aStart the tutorial\n§7Takes a few minutes", "textures/items/book_normal")
      .button("§lClose");
    const res = await show(player, form);
    if (res.canceled || res.selection !== 0) return;
    begin(player);
  }
}
