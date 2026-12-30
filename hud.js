import { world, system } from "@minecraft/server";
import { CURRENCY, KILLS_PLAYERS_ONLY } from "./config.js";

// Notifications are chat messages; the action bar is reserved for the persistent scoreboard.
export function hudMessage(player, msg) {
  try { player.sendMessage(msg); } catch (e) {}
}

export const hudExtra = new Map(); // playerId -> extra action-bar lines (used by the tutorial)
const HUD_OFF_TAG = "sg_hud_off";
const objectives = {};
function obj(name, display) {
  if (!objectives[name]) objectives[name] = world.scoreboard.getObjective(name) ?? world.scoreboard.addObjective(name, display);
  return objectives[name];
}
function score(o, p) { try { return o.getScore(p) ?? 0; } catch (e) { return 0; } }
const commas = (n) => String(Math.floor(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
function duration(sec) {
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

let ticks = 0;
system.runInterval(() => {
  ticks += 10;
  const oneSecond = ticks % 20 === 0;
  let kills, deaths, play, money;
  try {
    kills = obj("kills", "Kills"); deaths = obj("deaths", "Deaths");
    play = obj("playtime", "Playtime (s)"); money = obj(CURRENCY.objective, "Money");
  } catch (e) { return; }
  for (const p of world.getAllPlayers()) {
    try {
      if (oneSecond) play.addScore(p, 1);
      if (p.hasTag(HUD_OFF_TAG)) { const ex = hudExtra.get(p.id); if (ex) p.onScreenDisplay.setActionBar(ex); continue; }
      const line = `§l§f${p.name}  §r§8|  §7Playtime §f${duration(score(play, p))}  §8|  §6${CURRENCY.symbol}${commas(score(money, p))}  §8|  §aKills §f${commas(score(kills, p))}  §8|  §cDeaths §f${commas(score(deaths, p))}`;
      const ex = hudExtra.get(p.id);
      p.onScreenDisplay.setActionBar(ex ? `${ex}\n${line}` : line);
    } catch (e) {}
  }
}, 10);

world.afterEvents.entityDie.subscribe((ev) => {
  try {
    const dead = ev.deadEntity, killer = ev.damageSource.damagingEntity;
    if (dead.typeId === "minecraft:player") obj("deaths", "Deaths").addScore(dead, 1);
    if (killer && killer.typeId === "minecraft:player" && killer.id !== dead.id && (!KILLS_PLAYERS_ONLY || dead.typeId === "minecraft:player")) obj("kills", "Kills").addScore(killer, 1);
  } catch (e) {}
});

// Welcome each player once per world/player identity.
world.afterEvents.playerSpawn.subscribe((ev) => {
  if (!ev.initialSpawn) return;
  const p = ev.player;
  system.runTimeout(() => {
    try {
      if (p.hasTag("sg_welcomed")) return;
      p.addTag("sg_welcomed");
      p.sendMessage("§6§lWelcome to DeepCore!");
    } catch (e) {}
  }, 20);
});

// /scriptevent deepcore:hud toggles the persistent scoreboard action bar.
system.afterEvents.scriptEventReceive.subscribe((ev) => {
  const p = ev.sourceEntity;
  if (ev.id !== "deepcore:hud" || !p || p.typeId !== "minecraft:player") return;
  if (p.hasTag(HUD_OFF_TAG)) { p.removeTag(HUD_OFF_TAG); p.sendMessage("§aScoreboard on."); }
  else { p.addTag(HUD_OFF_TAG); p.sendMessage("§7Scoreboard off."); }
});
