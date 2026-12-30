import { world, system, ItemStack } from "@minecraft/server";
import { inMineRegenArea } from "./core.js";

const BLOCKS = "mineblocks";
const DAY_KEY = "dc_contract_day";
const DAILY_KEYS = { blocks: "dc_contract_blocks", deep: "dc_contract_deep", treasure: "dc_contract_treasure" };
function currentDay() { return Math.floor(Date.now() / 86400000); }
// Daily contracts reset at midnight UTC. Returns e.g. "5h 12m".
export function resetsInText() {
  const ms = 86400000 - (Date.now() % 86400000);
  const h = Math.floor(ms / 3600000), mins = Math.floor((ms % 3600000) / 60000);
  if (h > 0) return `${h}h ${mins}m`;
  return mins > 0 ? `${mins}m` : "less than a minute";
}
export function ensureDaily(p) {
  const day = currentDay();
  if (p.getDynamicProperty(DAY_KEY) !== day) {
    p.setDynamicProperty(DAY_KEY, day);
    for (const key of Object.values(DAILY_KEYS)) p.setDynamicProperty(key, 0);
    p.setDynamicProperty("dc_contract_claim_blocks", false);
    p.setDynamicProperty("dc_contract_claim_deep", false);
    p.setDynamicProperty("dc_contract_claim_treasure", false);
  }
}
export function addDailyProgress(p, type, amount = 1) {
  try {
    ensureDaily(p);
    const key = DAILY_KEYS[type];
    if (key) p.setDynamicProperty(key, (Number(p.getDynamicProperty(key)) || 0) + amount);
  } catch (e) {}
}

const TREASURES = "minetreasure";
const ACHIEVEMENTS = [
  { id: "sg_mine_100", count: 100, name: "Getting Started", reward: 150 },
  { id: "sg_mine_500", count: 500, name: "Stone Worker", reward: 500 },
  { id: "sg_mine_1500", count: 1500, name: "Deep Delver", reward: 1500 },
  { id: "sg_mine_5000", count: 5000, name: "Mine Veteran", reward: 5000 },
  { id: "sg_mine_15000", count: 15000, name: "Master Miner", reward: 15000 },
  { id: "sg_treasure_1", treasures: 1, name: "Lucky Find", reward: 250 },
  { id: "sg_treasure_10", treasures: 10, name: "Treasure Hunter", reward: 1500 },
];
const REWARDS = [
  { ore: "coal", id: "minecraft:coal", amount: 12, weight: 35, text: "12 Coal" },
  { ore: "copper", id: "minecraft:raw_copper", amount: 6, weight: 28, text: "6 Raw Copper" },
  { ore: "iron", id: "minecraft:raw_iron", amount: 6, weight: 25, text: "6 Raw Iron" },
  { ore: "lapis", id: "minecraft:lapis_lazuli", amount: 8, weight: 18, text: "8 Lapis Lazuli" },
  { ore: "redstone", id: "minecraft:redstone", amount: 8, weight: 18, text: "8 Redstone" },
  { ore: "gold", id: "minecraft:raw_gold", amount: 4, weight: 14, text: "4 Raw Gold" },
  { ore: "diamond", id: "minecraft:diamond", amount: 1, weight: 10, text: "1 Diamond" },
  { ore: "emerald", id: "minecraft:emerald", amount: 1, weight: 7, text: "1 Emerald" },
];
function objective(id, label) { return world.scoreboard.getObjective(id) ?? world.scoreboard.addObjective(id, label); }
function score(o, p) { try { return o.getScore(p) ?? 0; } catch { return 0; } }
function add(o, p, n=1) { try { o.addScore(p, n); } catch {} }
function give(p, id, amount) {
  try {
    const inv = p.getComponent("inventory")?.container;
    if (!inv) return;
    const left = inv.addItem(new ItemStack(id, amount));
    if (left) p.dimension.spawnItem(left, p.location);
  } catch (e) { console.warn(`[DeepCore] mining reward: ${e}`); }
}
function award(p, a) {
  if (p.hasTag(a.id)) return;
  p.addTag(a.id);
  let money;
  try { money = world.scoreboard.getObjective("money") ?? world.scoreboard.addObjective("money", "Money"); money.addScore(p, a.reward); } catch {}
  p.sendMessage(`§6§lACHIEVEMENT UNLOCKED! §r§e${a.name}\n§aReward: §f$${a.reward}`);
  try { p.playSound("random.levelup"); } catch {}
}
function check(p, blocks, treasures) {
  for (const a of ACHIEVEMENTS) {
    if (a.count && blocks >= a.count) award(p, a);
    if (a.treasures && treasures >= a.treasures) award(p, a);
  }
}
function treasure(p) {
  // Player Treasure Luck increases the cache chance without touching pickaxe enchants.
  let luckLevel = 0;
  for (let n = 1; n <= 3; n++) if (p.hasTag(`sg_player_treasure_${n}`)) luckLevel = n;
  const treasureChance = [0.0065, 0.0085, 0.011, 0.014][luckLevel];
  if (Math.random() >= treasureChance) return;
  // Only include treasures for ores this player has unlocked. Coal is the starter ore.
  const eligible = REWARDS.filter((r) => r.ore === "coal" || p.hasTag(`sg_ore_${r.ore}`));
  let roll = Math.random() * eligible.reduce((s, r) => s + r.weight, 0);
  let reward = eligible[eligible.length - 1];
  for (const r of eligible) { roll -= r.weight; if (roll < 0) { reward = r; break; } }
  give(p, reward.id, reward.amount);
  const t = objective(TREASURES, "Treasures Found"); add(t, p);
  addDailyProgress(p, "treasure");
  const total = score(t, p);
  p.sendMessage(`§6§l[DEEPCORE] §r§eYou found a hidden mining cache! §a${reward.text}`);
  try { p.playSound("random.levelup"); } catch {}
  check(p, score(objective(BLOCKS, "Blocks Mined"), p), total);
}
world.afterEvents.playerBreakBlock.subscribe((ev) => {
  const p = ev.player;
  if (!inMineRegenArea(ev.block.location) || ev.brokenBlockPermutation.type.id === "minecraft:bedrock") return;
  const b = objective(BLOCKS, "Blocks Mined"); add(b, p);
  addDailyProgress(p, "blocks");
  if (ev.block.location.y < 0) addDailyProgress(p, "deep");
  const total = score(b, p);
  const t = objective(TREASURES, "Treasures Found");
  check(p, total, score(t, p));
  treasure(p);
});
// Create objectives early so the mining leaderboard is available immediately.
system.run(() => { try { objective(BLOCKS, "Blocks Mined"); objective(TREASURES, "Treasures Found"); } catch {} });

// Player Mining Speed upgrade: refresh Haste only while the player is in a mine.
// Effects are player-owned and never alter the held pickaxe or its enchantments.
system.runInterval(() => {
  for (const p of world.getAllPlayers()) {
    try {
      if (!inMineRegenArea(p.location)) continue;
      let level = 0;
      for (let n = 1; n <= 3; n++) if (p.hasTag(`sg_player_haste_${n}`)) level = n;
      if (level > 0) {
        const amplifier = level - 1;
        const current = p.getEffect("haste");
        // Never downgrade a stronger effect, such as the server-wide Haste II event.
        if (!current || current.amplifier < amplifier || (current.amplifier === amplifier && current.duration < 25)) {
          p.addEffect("haste", 40, { amplifier, showParticles: false });
        }
      }
    } catch {}
  }
}, 20);
