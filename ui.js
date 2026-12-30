import { world, system, ItemStack } from "@minecraft/server";
import { ListForm, wrapText } from "./forms.js";
import { openInfo } from "./info.js";
import { tutorialOnNpc } from "./tutorial.js";
import { ActionFormData } from "@minecraft/server-ui";
import { AUTOMATION, ORE_ORDER, CURRENCY, NPC_TAGS, FLOORS, SPAWN, SHOP_ITEMS, SELL_ITEMS, MET_TAG, SHOP_MARK } from "./config.js";
import { inMine, MINE_DIMENSION } from "./core.js";
import { hudMessage } from "./hud.js";
import { openEnchanter } from "./enchant.js";
import { openMiningContracts } from "./contracts.js";

const MINER_PREFIX = "sgminer~"; // the resource pack looks for this in the form title

/* ---------- helpers ---------- */
const fmt = (n) => String(Math.floor(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
const money = (n) => `${CURRENCY.symbol}${fmt(n)}`;
const sleep = (t) => new Promise((r) => system.runTimeout(r, t));

function objective() {
  return world.scoreboard.getObjective(CURRENCY.objective) ?? world.scoreboard.addObjective(CURRENCY.objective, "Money");
}
function getMoney(p) { try { return objective().getScore(p) ?? 0; } catch (e) { return 0; } }
function setMoney(p, n) { objective().setScore(p, Math.max(0, Math.floor(n))); }

function notify(player, msg, ok = true) {
  try {
    hudMessage(player, msg);
    player.playSound(ok ? "random.orb" : "note.bass");
  } catch (e) {}
}

async function show(player, form) {
  for (let i = 0; i < 40; i++) {
    const res = await form.show(player);
    if (res.canceled && res.cancelationReason === "UserBusy") { await sleep(5); continue; }
    return res;
  }
  return { canceled: true };
}

function giveItem(player, id, amount) {
  const inv = player.getComponent("inventory").container;
  const stack = new ItemStack(id, amount);
  if (id.endsWith("_pickaxe")) stack.setLore([SHOP_MARK]); // marks it as a legit shop pickaxe
  const left = inv.addItem(stack);
  if (left) player.dimension.spawnItem(left, player.location);
}

/* ---------- SHOP (normal menu) ---------- */
async function shopIntro(player) {
  player.addTag(MET_TAG);
  const form = ListForm()
    .title("§l§6Shopkeeper")
    .body(`§fWelcome to the shop!

§7Pickaxes §ccan't be crafted§7 here - you have to buy them from me.

§aTo get you started, here's a free §fWooden Pickaxe§a. Mine, sell what you find, then come back for better tools!`)
    .button("§l§aThanks!", "textures/items/wood_pickaxe");
  giveItem(player, "minecraft:wooden_pickaxe", 1);
  try { player.playSound("random.levelup"); } catch (e) {}
  await show(player, form);
}

async function openShop(player) {
  if (!player.hasTag(MET_TAG)) await shopIntro(player);
  const form = ListForm().title("§l§6SHOP").body(`§7Your balance: §6${money(getMoney(player))}`);
  for (const it of SHOP_ITEMS) form.button(`§l${it.name}\n§r§6${money(it.price)}`, it.icon);
  const res = await show(player, form);
  if (res.canceled) return;
  await openBuy(player, SHOP_ITEMS[res.selection]);
}

async function openBuy(player, it) {
  const amounts = it.stack > 1 ? [1, 16, 32, 64].filter((a) => a <= it.stack) : [1];
  const form = ListForm()
    .title(`§l§6${it.name}`)
    .body(`§7Price: §6${money(it.price)} §7each\n§7Your balance: §6${money(getMoney(player))}`);
  for (const a of amounts) form.button(`§lBuy ${a}
§r§6${money(it.price * a)}`, it.icon);
  form.button("§lBack");
  const res = await show(player, form);
  if (res.canceled) return;
  if (res.selection >= amounts.length) return openShop(player);
  const a = amounts[res.selection];
  const cost = it.price * a, bal = getMoney(player);
  if (bal < cost) notify(player, "§cNot enough money!", false);
  else {
    setMoney(player, bal - cost);
    giveItem(player, it.id, a);
    notify(player, `§aBought §f${a}x ${it.name} §7for §6${money(cost)}`);
  }
  await openBuy(player, it);
}

/* ---------- SELL (normal menu) ---------- */
function scanInventory(player) {
  const c = player.getComponent("inventory").container;
  const totals = new Map();
  for (let i = 0; i < c.size; i++) {
    const s = c.getItem(i);
    if (s && SELL_ITEMS[s.typeId]) totals.set(s.typeId, (totals.get(s.typeId) ?? 0) + s.amount);
  }
  return totals;
}
function removeAll(player, typeId) {
  const c = player.getComponent("inventory").container;
  let n = 0;
  for (let i = 0; i < c.size; i++) {
    const s = c.getItem(i);
    if (s && s.typeId === typeId) { n += s.amount; c.setItem(i, undefined); }
  }
  return n;
}
function sellTypes(player, ids) {
  let total = 0, items = 0;
  for (const id of ids) {
    const n = removeAll(player, id);
    total += n * SELL_ITEMS[id].price; items += n;
  }
  let perkLevel = 0;
  for (let level = 1; level <= 4; level++) if (player.hasTag(`sg_sell_bonus_${level}`)) perkLevel = level;
  const multipliers = [1, 1.25, 1.5, 2, 3];
  const multiplier = multipliers[perkLevel];
  total = Math.floor(total * multiplier);
  if (items > 0) { setMoney(player, getMoney(player) + total); notify(player, `§aSold §f${fmt(items)} items §7for §6${money(total)}${perkLevel ? ` §7(${multiplier}x sell multiplier)` : ""}`); }
  else notify(player, "§cNothing to sell!", false);
}

async function openSell(player) {
  const totals = scanInventory(player);
  const form = ListForm().title("§l§aSELL");
  if (totals.size === 0) {
    form.body("§7You have nothing the shop wants.\n§7Mine some blocks and ores, then come back!").button("§lOK");
    await show(player, form);
    return;
  }
  const ids = Object.keys(SELL_ITEMS).filter((id) => totals.has(id));
  let all = 0, count = 0;
  for (const id of ids) { all += SELL_ITEMS[id].price * totals.get(id); count += totals.get(id); }
  form.body(`§7Your balance: §6${money(getMoney(player))}`);
  form.button(`§l§aSELL ALL
§r§6${money(all)} §7(${fmt(count)} items)`, "textures/items/emerald");
  for (const id of ids) {
    const d = SELL_ITEMS[id], q = totals.get(id);
    form.button(`§l${d.name}
§r§7x${fmt(q)}  §6${money(d.price * q)}`, d.icon);
  }
  const res = await show(player, form);
  if (res.canceled) return;
  sellTypes(player, res.selection === 0 ? ids : [ids[res.selection - 1]]);
  await openSell(player);
}

/* ---------- MINER ELEVATOR (custom menu) ---------- */
const centre = (v) => Math.floor(v) + 0.5;

async function openMiner(player) {
  const inMines = player.dimension.id === MINE_DIMENSION && inMine(player.location);
  // The two mine entrances are on separate vertical levels. Hide the
  // destination for the mine the player is already standing in.
  const currentFloor = inMines
    ? (Math.abs(player.location.y - FLOORS[0].pos.y) <= Math.abs(player.location.y - FLOORS[1].pos.y)
        ? FLOORS[0].id
        : FLOORS[1].id)
    : undefined;
  const options = FLOORS.filter((floor) => floor.id !== currentFloor);
  if (inMines) options.push(SPAWN);
  const form = new ActionFormData().title((options.length > 2 ? "sgminer3~" : "sgminer~") + "§l§6MINE ELEVATOR");
  for (const o of options) {
    const price = o.cost > 0 ? `§6${money(o.cost)} §7per ride` : "§aFree";
    form.button(wrapText(`${o.color}§l${o.name}§r
§7${o.sub}
${price}`, 14, 4), o.icon);
  }
  const res = await show(player, form);
  if (res.canceled) return;
  const o = options[res.selection];
  if (!o) return;
  if (o.cost > 0) {
    const bal = getMoney(player);
    if (bal < o.cost) return notify(player, `§cYou need ${money(o.cost)} to ride to ${o.name}.`, false);
    setMoney(player, bal - o.cost);
  }
  const tpOpts = { dimension: world.getDimension(MINE_DIMENSION) };
  if (o.face) tpOpts.facingLocation = { x: centre(o.face.x), y: o.face.y + 1.6, z: centre(o.face.z) }; // look at that spot (eye height)
  player.teleport({ x: centre(o.pos.x), y: o.pos.y, z: centre(o.pos.z) }, tpOpts);
  try {
    player.clearVelocity();
    player.playSound("mob.endermen.portal");
    player.onScreenDisplay.setTitle(`${o.color}§l${o.name}`, { fadeInDuration: 5, stayDuration: 50, fadeOutDuration: 10 });
    player.onScreenDisplay.setSubtitle(`§7${o.sub}${o.cost > 0 ? ` §8| §6-${money(o.cost)}` : ""}`);
  } catch (e) {}
}

/* ---------- UPGRADES NPC ---------- */
function oreLevel(player, id) {
  let level = 0;
  for (let n = 1; n <= 3; n++) if (player.hasTag(`sg_rate_${id}_${n}`)) level = n;
  return level;
}
function clearOreLevels(player, id) {
  for (let n = 1; n <= 3; n++) if (player.hasTag(`sg_rate_${id}_${n}`)) player.removeTag(`sg_rate_${id}_${n}`);
}
async function openUpgrades(player) {
  const form = ListForm().title("§l§6UPGRADES")
    .body(`§7Balance: §6${money(getMoney(player))}

§fChoose what you want to improve:`)
    .button(`§l§aOre Access
§7Unlock the next ore tier`, "textures/items/iron_ingot")
    .button(`§l§eOre Rarity
§7Make a chosen ore spawn more often`, "textures/items/diamond")
    .button(`§l§bMining Perks
§7Earn more when selling`, "textures/items/emerald")
    .button(`§l§dPlayer Upgrades
§7Mining speed and treasure luck`, "textures/items/nether_star")
    .button(`§l§6Automation
§7Auto smelt and auto block converter`, "textures/blocks/furnace_front_on");
  const res = await show(player, form);
  if (res.canceled) return;
  if (res.selection === 0) return openOreAccess(player);
  if (res.selection === 1) return openOreRarity(player);
  if (res.selection === 2) return openMiningPerks(player);
  if (res.selection === 3) return openPlayerUpgrades(player);
  if (res.selection === 4) return openAutomation(player);
}
const PLAYER_UPGRADES = {
  haste: { name: "Mining Speed", tag: "sg_player_haste", costs: [10000, 40000, 150000], icon: "textures/items/clock_item",
    levels: ["No bonus", "Haste I", "Haste II", "Haste III"], desc: "Gives you Haste while you are inside the mines." },
  treasure: { name: "Treasure Luck", tag: "sg_player_treasure", costs: [15000, 60000, 200000], icon: "textures/items/emerald",
    levels: ["Normal chance", "+0.2% chance", "+0.45% chance", "+0.75% chance"], desc: "Improves your chance to discover a rare mining cache." },
  bedrock: { name: "Ore Bedrock Regeneration", tag: "sg_ore_bedrock", costs: [30000], icon: "textures/blocks/bedrock",
    levels: ["Instant replacement", "Bedrock regeneration"], desc: "Mined ores turn into bedrock briefly, then regenerate as the correct mine material." }
};
function playerUpgradeLevel(player, upgrade) {
  let level = 0;
  for (let n = 1; n <= (upgrade.costs.length); n++) if (player.hasTag(`${upgrade.tag}_${n}`)) level = n;
  return level;
}
async function openPlayerUpgrades(player) {
  const form = ListForm().title("§l§dPLAYER UPGRADES")
    .body(`§7These upgrades belong to your player, not your pickaxe. They never change or replace item enchantments.\n\n` +
      Object.values(PLAYER_UPGRADES).map((u) => `§d${u.name}§7: ${u.desc}`).join("\n\n"));
  for (const key of Object.keys(PLAYER_UPGRADES)) {
    const u = PLAYER_UPGRADES[key], level = playerUpgradeLevel(player, u);
    const bedrockState = key === "bedrock" && level > 0
      ? (player.hasTag("sg_ore_bedrock_off") ? "§cOFF" : "§aON")
      : "";
    form.button(`§l${u.name}\n§r§7Current: ${u.levels[level]}${bedrockState ? ` §8| ${bedrockState}` : ""}\n§6${level < u.costs.length ? money(u.costs[level]) : "MAX LEVEL"}`, u.icon);
  }
  form.button("Back");
  const res = await show(player, form);
  if (res.canceled) return;
  const keys = Object.keys(PLAYER_UPGRADES);
  if (res.selection >= keys.length) return openUpgrades(player);
  return openPlayerUpgradeChoice(player, PLAYER_UPGRADES[keys[res.selection]]);
}
async function openPlayerUpgradeChoice(player, upgrade) {
  const level = playerUpgradeLevel(player, upgrade);
  const nextCost = upgrade.costs[level];
  const isBedrock = upgrade.tag === "sg_ore_bedrock";
  const bedrockOff = isBedrock && player.hasTag("sg_ore_bedrock_off");
  const form = ListForm().title(`§l§d${upgrade.name.toUpperCase()}`)
    .body(`§7Current level: §f${upgrade.levels[level]}
§7${isBedrock && level > 0 ? `Status: ${bedrockOff ? "§cOFF" : "§aON"}` : `Next level: §f${level < upgrade.costs.length ? upgrade.levels[level + 1] : "MAX LEVEL"}`}
§7Cost: §6${level < upgrade.costs.length ? money(nextCost) : "MAX"}

§8${upgrade.desc}

§7Upgrades are saved to your player and do not modify pickaxes.`)
    .button(level < upgrade.costs.length
      ? `§lUpgrade ${upgrade.name}\n§r§6${money(nextCost)}`
      : isBedrock ? (bedrockOff ? "§aTurn ON" : "§cTurn OFF") : "§aMaximum level reached",
      level < upgrade.costs.length ? upgrade.icon : "textures/blocks/bedrock")
    .button("Back");
  const res = await show(player, form);
  if (res.canceled) return;
  if (res.selection === 1) return openPlayerUpgrades(player);
  if (isBedrock && level > 0) {
    if (bedrockOff) {
      player.removeTag("sg_ore_bedrock_off");
      notify(player, "§aOre Bedrock Regeneration enabled.");
    } else {
      player.addTag("sg_ore_bedrock_off");
      notify(player, "§eOre Bedrock Regeneration disabled.");
    }
    return openPlayerUpgradeChoice(player, upgrade);
  }
  if (level >= upgrade.costs.length) return openPlayerUpgrades(player);
  if (getMoney(player) < nextCost) { notify(player, "§cNot enough money for this upgrade.", false); return openPlayerUpgradeChoice(player, upgrade); }
  setMoney(player, getMoney(player) - nextCost);
  for (let n = 1; n <= upgrade.costs.length; n++) if (player.hasTag(`${upgrade.tag}_${n}`)) player.removeTag(`${upgrade.tag}_${n}`);
  player.addTag(`${upgrade.tag}_${level + 1}`);
  notify(player, `§a${upgrade.name} upgraded to level ${level + 1}!`);
  return openPlayerUpgradeChoice(player, upgrade);
}

async function openAutomation(player) {
  const form = ListForm().title("§l§6AUTOMATION")
    .body(`§7Balance: §6${money(getMoney(player))}\n\n§7Owned automation can be switched on or off at any time.`);
  for (const a of AUTOMATION) {
    const owned = player.hasTag(a.tag), disabled = player.hasTag(`${a.tag}_off`);
    form.button(owned ? `§l${a.name}\n§r${disabled ? "§cOFF - click to enable" : "§aON - click to disable"}` : `§l${a.name}\n§r§6${money(a.cost)}`, a.icon);
  }
  form.button("Back");
  const res = await show(player, form);
  if (res.canceled) return;
  if (res.selection >= AUTOMATION.length) return openUpgrades(player);
  const a = AUTOMATION[res.selection];
  if (player.hasTag(a.tag)) {
    const offTag = `${a.tag}_off`;
    if (player.hasTag(offTag)) { player.removeTag(offTag); notify(player, `§a${a.name} enabled.`); }
    else { player.addTag(offTag); notify(player, `§e${a.name} disabled.`); }
  } else if (getMoney(player) < a.cost) notify(player, "§cNot enough money.", false);
  else {
    setMoney(player, getMoney(player) - a.cost);
    player.addTag(a.tag);
    notify(player, `§a${a.name} unlocked and enabled!`);
  }
  return openAutomation(player);
}
async function openOreAccess(player) {
  const next = ORE_ORDER.find((ore) => !player.hasTag(`sg_ore_${ore.id}`));
  const form = ListForm().title("§l§aORE ACCESS");
  if (!next) { form.body("§aYou have unlocked every ore tier!").button("Back"); await show(player, form); return openUpgrades(player); }
  form.body(`§7Next unlock: §f${next.name}
§7Cost: §6${money(next.cost)}

§8Unlocking lets you keep this ore and all its item/block forms.`)
    .button(`§lUnlock ${next.name}
§r§6${money(next.cost)}`, next.icon)
    .button("Back");
  const res = await show(player, form);
  if (res.canceled) return;
  if (res.selection === 1) return openUpgrades(player);
  const bal = getMoney(player);
  if (bal < next.cost) { notify(player, "§cNot enough money for this unlock.", false); return openOreAccess(player); }
  setMoney(player, bal - next.cost); player.addTag(`sg_ore_${next.id}`);
  notify(player, `§aUnlocked §f${next.name}§a! You can now keep it in your inventory.`);
  return openOreAccess(player);
}
async function openOreRarity(player) {
  // Keep every ore visible here: locked ores link straight to the Ore Access unlock flow.
  const form = ListForm().title("§l§eORE RARITY")
    .body("§7Choose an ore to improve its spawn rate. Locked ores can be unlocked from here too.");
  for (const ore of ORE_ORDER) {
    const unlocked = player.hasTag(`sg_ore_${ore.id}`);
    if (unlocked) {
      const level = oreLevel(player, ore.id);
      form.button(`§l${ore.name}
§r§7Spawn rate: ${["Default", "More common I", "More common II", "More common III"][level]}`, ore.icon);
    } else {
      form.button(`§l${ore.name}
§r§cLOCKED §7- Unlock in Ore Access`, ore.icon);
    }
  }
  form.button("Back");
  const res = await show(player, form);
  if (res.canceled) return;
  if (res.selection >= ORE_ORDER.length) return openUpgrades(player);
  const ore = ORE_ORDER[res.selection];
  if (!player.hasTag(`sg_ore_${ore.id}`)) return openOreAccess(player);
  return openRarityChoice(player, ore);
}
async function openRarityChoice(player, ore) {
  const level = oreLevel(player, ore.id);
  const cost = [0, 500, 1500, 3500][level + 1] ?? 0;
  const form = ListForm().title(`§l§e${ore.name.toUpperCase()} RARITY`)
    .body(`§7Current spawn rate: §f${["Default", "More common I", "More common II", "More common III"][level]}

§7Next upgrade: §6${money(cost)}
§8Each level doubles this ore's spawn chance when you mine stone or deepslate.`);
  if (level < 3) form.button(`§lMake ${ore.name} More Common
§r§6${money(cost)}`, ore.icon);
  else form.button("§aMaximum rarity reached", "textures/items/nether_star");
  form.button("Back");
  const res = await show(player, form);
  if (res.canceled) return;
  if (res.selection === 1) return openOreRarity(player);
  if (level >= 3) return openOreRarity(player);
  if (getMoney(player) < cost) { notify(player, "§cNot enough money for this rarity upgrade.", false); return openRarityChoice(player, ore); }
  setMoney(player, getMoney(player) - cost); clearOreLevels(player, ore.id); player.addTag(`sg_rate_${ore.id}_${level + 1}`);
  notify(player, `§a${ore.name} now spawns more often!`);
  return openRarityChoice(player, ore);
}
async function openMiningPerks(player) {
  let level = 0;
  for (let n = 1; n <= 4; n++) if (player.hasTag(`sg_sell_bonus_${n}`)) level = n;
  const costs = [5000, 25000, 100000, 350000];
  const multipliers = [1, 1.25, 1.5, 2, 3];
  const current = multipliers[level];
  const next = multipliers[level + 1];
  const form = ListForm().title("§l§bMINING PERKS")
    .body(`§7Current sell multiplier: §a${current}x
§7Next upgrade: §6${level < 4 ? money(costs[level]) : "MAX"}
${level < 4 ? `§7Next multiplier: §a${next}x` : "§aMaximum multiplier reached"}

§8Your multiplier applies to every item sold. Higher tiers make every mining trip more rewarding.`);
  form.button(level < 4 ? `§lUpgrade Sell Multiplier
§r§6${money(costs[level])}` : "§aMaximum perk reached", level < 4 ? "textures/items/gold_ingot" : "textures/items/nether_star").button("Back");
  const res = await show(player, form);
  if (res.canceled) return;
  if (res.selection === 1) return openUpgrades(player);
  if (level >= 4) return openUpgrades(player);
  if (getMoney(player) < costs[level]) { notify(player, "§cNot enough money for this perk.", false); return openMiningPerks(player); }
  setMoney(player, getMoney(player) - costs[level]);
  for (let n = 1; n <= 4; n++) if (player.hasTag(`sg_sell_bonus_${n}`)) player.removeTag(`sg_sell_bonus_${n}`);
  player.addTag(`sg_sell_bonus_${level + 1}`);
  notify(player, `§aSell multiplier upgraded to ${multipliers[level + 1]}x!`);
  return openMiningPerks(player);
}

/* ---------- NPC hook ---------- */
function npcKind(entity) {
  for (const [k, t] of Object.entries(NPC_TAGS)) if (entity.hasTag(t)) return k;
  const n = (entity.nameTag ?? "").replace(/§./g, "").trim().toLowerCase();
  return ["shop", "sell", "miner", "upgrades", "enchanter", "arcane enchanter", "contracts", "mining contracts", "info", "guide"].includes(n) ? (n === "arcane enchanter" ? "enchanter" : n === "mining contracts" ? "contracts" : n === "guide" ? "info" : n) : undefined;
}

const busy = new Set();
function openFor(player, kind) {
  if (busy.has(player.id)) return;
  busy.add(player.id);
  (async () => {
    try {
      if (kind === "shop") await openShop(player);
      else if (kind === "sell") await openSell(player);
      else if (kind === "miner") await openMiner(player);
      else if (kind === "upgrades") await openUpgrades(player);
      else if (kind === "enchanter") await openEnchanter(player);
      else if (kind === "contracts") await openMiningContracts(player);
      else if (kind === "info") await openInfo(player);
    } catch (e) { console.warn(`[DeepCore] menu error: ${e}`); }
    finally { busy.delete(player.id); }
  })();
}

world.beforeEvents.playerInteractWithEntity?.subscribe((ev) => {
  if (ev.target.typeId !== "minecraft:npc") return;
  const kind = npcKind(ev.target);
  if (!kind) return;
  ev.cancel = true; // blocks the vanilla NPC dialog
  const player = ev.player;
  system.run(() => { try { tutorialOnNpc(player, kind); } catch (e) {} openFor(player, kind); });
});

/* ---------- staff helpers ---------- */
// /scriptevent deepcore:npc shop|sell|miner|upgrades|enchanter|contracts|info   -> tags the nearest NPC (within 8 blocks)
system.afterEvents.scriptEventReceive.subscribe((ev) => {
  const p = ev.sourceEntity;
  if (!p || p.typeId !== "minecraft:player") return;
  const msg = ev.message.trim().toLowerCase();
  if (ev.id === "deepcore:npc") {
    if (!NPC_TAGS[msg]) return p.sendMessage("§cUse: /scriptevent deepcore:npc shop|sell|miner|upgrades|enchanter|contracts|info");
    const [npc] = p.dimension.getEntities({ type: "minecraft:npc", location: p.location, maxDistance: 8, closest: 1 });
    if (!npc) return p.sendMessage("§cNo NPC within 8 blocks.");
    for (const t of Object.values(NPC_TAGS)) npc.removeTag(t);
    npc.addTag(NPC_TAGS[msg]);
    p.sendMessage(`§aNearest NPC is now the §f${msg}§a NPC.`);
  }
});
