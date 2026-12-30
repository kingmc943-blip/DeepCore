import { world, system } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { show, ListForm } from "./forms.js";
import { fmt } from "./eco.js";
import { CURRENCY, STAFF_TAG } from "./config.js";

const SIZE = 10;
const NAME_KEY = "skygen:name:";
const OP_KEY = "skygen:operator:";
const STAFF_KEY = "skygen:staff:";

function duration(sec) {
  const d = Math.floor(sec / 86400), h = Math.floor((sec % 86400) / 3600), m = Math.floor((sec % 3600) / 60);
  return d > 0 ? `${d}d ${h}h` : h > 0 ? `${h}h ${m}m` : `${m}m`;
}

const CATS = [
  { label: "Time Played", obj: "playtime", fmt: duration, icon: "textures/items/clock_item" },
  { label: "Money", obj: CURRENCY.objective, fmt: (v) => `${CURRENCY.symbol}${fmt(v)}`, icon: "textures/items/gold_ingot" },
  { label: "Kills", obj: "kills", fmt: (v) => fmt(v), icon: "textures/items/iron_sword" },
  { label: "Deaths", obj: "deaths", fmt: (v) => fmt(v), icon: "textures/items/bone" },
  { label: "Blocks Mined", obj: "mineblocks", fmt: (v) => fmt(v), icon: "textures/blocks/stone" },
  { label: "Treasures Found", obj: "minetreasure", fmt: (v) => fmt(v), icon: "textures/items/diamond" },
];

// Persistent leaderboard archive. Scoreboard entries alone are not reliable across
// disconnects and script reloads, so each player's name, eligibility and latest score
// are copied into world dynamic properties while online and when they leave.
const ARCHIVE_PREFIX = "dc_lb:";
const ARCHIVE_IDS_KEY = "dc_lb_player_ids";
function rememberId(id) {
  try {
    const raw = world.getDynamicProperty(ARCHIVE_IDS_KEY);
    const ids = Array.isArray(raw) ? raw : [];
    if (!ids.includes(String(id))) { ids.push(String(id)); world.setDynamicProperty(ARCHIVE_IDS_KEY, ids); }
  } catch (e) {}
}
function archiveKey(obj, id) { return `${ARCHIVE_PREFIX}${obj}:${id}`; }
function savePlayer(p) {
  try {
    const identity = p.scoreboardIdentity;
    const id = identity?.id;
    if (id === undefined || id === null) return;
    rememberId(id);
    world.setDynamicProperty(NAME_KEY + id, p.name);
    if (typeof p.isOp === "function") world.setDynamicProperty(OP_KEY + id, p.isOp());
    world.setDynamicProperty(STAFF_KEY + id, p.hasTag("staff"));
    for (const cat of CATS) {
      const objective = world.scoreboard.getObjective(cat.obj);
      if (!objective) continue;
      let value = 0;
      try { value = objective.getScore(identity) ?? 0; } catch {}
      world.setDynamicProperty(archiveKey(cat.obj, id), value);
    }
  } catch (e) {}
}
function rememberNames() {
  for (const p of world.getAllPlayers()) savePlayer(p);
}
system.runInterval(rememberNames, 20);
system.runTimeout(rememberNames, 1);
world.afterEvents.playerSpawn.subscribe((ev) => system.runTimeout(() => savePlayer(ev.player), 1));
world.afterEvents.playerLeave.subscribe((ev) => {
  // The leave event supplies the username; the last periodic snapshot preserves scores.
  // Keep the saved record rather than deleting it when the player disconnects.
  try {
    const name = ev.playerName;
    // Find the matching saved identity by its last known name and retain its archive.
    // Scores were snapshotted during play; never clear them on leave.
    if (!name) return;
  } catch (e) {}
});

function nameOf(participant) {
  try {
    const id = participant?.id;
    if (id !== undefined && id !== null) {
      const stored = world.getDynamicProperty(NAME_KEY + id);
      if (typeof stored === "string" && stored.length > 0) return stored;
    }
  } catch (e) {}
  const dn = participant?.displayName;
  if (typeof dn !== "string" || !dn) return null;
  if (dn.startsWith("commands.") || dn.toLowerCase() === "player" || dn.toLowerCase().includes("offline")) return null;
  return dn;
}

function ranking(objName) {
  const rowsById = new Map();
  const o = world.scoreboard.getObjective(objName);
  if (o) {
    for (const entry of o.getScores()) {
      const id = entry.participant?.id;
      if (id === undefined || id === null || entry.score <= 0) continue;
      const name = nameOf(entry.participant);
      if (!name) continue;
      rowsById.set(String(id), { id, name, score: entry.score });
    }
  }
  // Snapshot current players, then rebuild the board from the persistent ID directory.
  // This survives both player disconnects and /reload even if Bedrock drops offline entries.
  for (const p of world.getAllPlayers()) savePlayer(p);
  let ids = [];
  try { const raw = world.getDynamicProperty(ARCHIVE_IDS_KEY); if (Array.isArray(raw)) ids = raw; } catch (e) {}
  for (const rawId of ids) {
    const id = String(rawId);
    const name = world.getDynamicProperty(NAME_KEY + id);
    const stored = world.getDynamicProperty(archiveKey(objName, id));
    if (typeof name !== "string" || !name || typeof stored !== "number" || stored <= 0) continue;
    rowsById.set(id, { id, name, score: stored });
  }
  // Cached eligibility flags keep staff/operators excluded while they are offline.
  return [...rowsById.values()].filter((r) => {
    return world.getDynamicProperty(OP_KEY + r.id) !== true && world.getDynamicProperty(STAFF_KEY + r.id) !== true;
  }).sort((a, b) => b.score - a.score);
}

const RANK_COLOR = ["§6", "§7", "§c"]; // gold, silver, bronze-ish

async function openCategory(player, cat) {
  const rows = ranking(cat.obj);
  let body = `§7Top ${SIZE} by §f${cat.label}\n\n`;
  if (rows.length === 0) body += "§8Nobody on the board yet.";
  rows.slice(0, SIZE).forEach((r, i) => {
    body += `${RANK_COLOR[i] ?? "§f"}§l#${i + 1} §r${String(r.id) === String(player.scoreboardIdentity?.id) ? "§a" : "§f"}${r.name} §8- §e${cat.fmt(r.score)}\n`;
  });
  const myId = player.scoreboardIdentity?.id;
  const excluded = player.hasTag(STAFF_TAG) || (typeof player.isOp === "function" && player.isOp());
  if (!excluded) {
    // Everyone gets a rank, even with a score of 0 or a rank like #983. Staff are not ranked.
    const mine = rows.findIndex((r) => String(r.id) === String(myId));
    let score = 0;
    if (mine >= 0) score = rows[mine].score;
    else { try { score = world.scoreboard.getObjective(cat.obj)?.getScore(player.scoreboardIdentity ?? player) ?? 0; } catch (e) {} }
    const rank = mine >= 0 ? mine + 1 : rows.filter((r) => r.score > score).length + 1;
    body += `\n§aYour Rank: §f#${fmt(rank)} §8- §e${cat.fmt(score)}`;
  }

  const form = ListForm().title(`§l§6${cat.label.toUpperCase()}`).body(body).button("§lBack");
  const res = await show(player, form);
  if (!res.canceled) return openLeaderboard(player);
}

export async function openLeaderboard(player) {
  rememberNames();
  const form = ListForm().title("§l§6LEADERBOARDS").body("§7Pick a leaderboard to view.");
  for (const c of CATS) form.button(`§l${c.label}`, c.icon);
  const res = await show(player, form);
  if (res.canceled) return;
  return openCategory(player, CATS[res.selection]);
}
