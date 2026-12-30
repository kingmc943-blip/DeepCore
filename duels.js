import { world, system } from "@minecraft/server";
import { ActionFormData, ModalFormData } from "@minecraft/server-ui";
import { show, sleep, ListForm } from "./forms.js";
import { getMoney, changeMoney, fmt, money } from "./eco.js";

/* ===================== SETTINGS ===================== */
const DIM = "minecraft:overworld";
const INVITE_SECONDS = 60;
const MAX_DUEL_MS = 10 * 60 * 1000;        // safety: a duel that lasts this long is called off (bets refunded)
const GATES_OPEN_MS = 5000;                // gates stay open this long, then close again
const WIN_SPAWN = [0, 1, 0];               // winner is sent here

// challenger starts on the EAST side, the player who accepts starts on the WEST side
const EAST = { pen: [-251, 100, 272], back: [-256, 100, 272], yaw: 90 };
const WEST = { pen: [-305, 100, 272], back: [-300, 100, 272], yaw: -90 };
const GATE_XS = [-303, -253];
const GATE_ZS = [271, 272, 273];
const GATE_TOP = 101, GATE_BOTTOM = 100;
const EAST_GATE_X = -253, WEST_GATE_X = -303;
/* ==================================================== */

const centre = (v) => Math.floor(v) + 0.5;
const dim = () => world.getDimension(DIM);
const getPlayer = (id) => world.getAllPlayers().find((p) => p.id === id);
const tell = (p, msg) => { try { p.sendMessage(msg); } catch (e) {} };
const part = (p) => p.scoreboardIdentity ?? p;

function tp(p, pos, yaw) {
  const opts = { dimension: dim() };
  if (yaw !== undefined) opts.rotation = { x: 0, y: yaw };
  p.teleport({ x: centre(pos[0]), y: pos[1], z: centre(pos[2]) }, opts);
  try { p.clearVelocity(); } catch (e) {}
}
function heal(p) {
  try { p.getComponent("health")?.resetToMaxValue(); p.extinguishFire(); } catch (e) {}
}

/* ---------- gates ---------- */
function setGateRow(y, type) {
  for (const x of GATE_XS) for (const z of GATE_ZS) {
    try { dim().getBlock({ x, y, z })?.setType(type); } catch (e) {}
  }
}
async function openGates() {      // top row first, then the bottom row
  setGateRow(GATE_TOP, "minecraft:air");
  await sleep(6);
  setGateRow(GATE_BOTTOM, "minecraft:air");
}
async function closeGates() {     // bars come back bottom first, then top
  setGateRow(GATE_BOTTOM, "minecraft:iron_bars");
  await sleep(6);
  setGateRow(GATE_TOP, "minecraft:iron_bars");
}
function closeGatesNow() {
  setGateRow(GATE_BOTTOM, "minecraft:iron_bars");
  setGateRow(GATE_TOP, "minecraft:iron_bars");
}

/* ---------- state ---------- */
let seq = 0;
const invites = new Map();   // invite id -> invite
const byPlayer = new Map();  // player id -> invite (sender and receiver)
let duel = null;             // only one duel at a time (there is one arena)

const inDuel = (p) => !!duel && (duel.a === p.id || duel.b === p.id);

function removeInvite(inv) {
  invites.delete(inv.id);
  if (byPlayer.get(inv.from) === inv) byPlayer.delete(inv.from);
  if (byPlayer.get(inv.to) === inv) byPlayer.delete(inv.to);
}

/* ---------- /duel menu ---------- */
export async function openDuels(player) {
  if (inDuel(player)) return tell(player, "§cYou're already in a duel!");
  const inv = byPlayer.get(player.id);
  if (inv) {
    if (inv.to === player.id) return showInvite(inv);
    return tell(player, `§7You already sent a duel request to §f${inv.toName}§7. Wait for their answer.`);
  }
  if (duel) return tell(player, "§cA duel is currently in progress. Try again in a moment.");

  const others = world.getAllPlayers().filter((p) => p.id !== player.id && !byPlayer.has(p.id) && !inDuel(p));
  if (others.length === 0) return tell(player, "§cThere are no available players to duel right now.");

  // step 1: pick an opponent
  const pick = ListForm().title("§l§6DUELS").body("§7Who do you want to fight?");
  for (const p of others) pick.button(`§l${p.name}\n§7Click to challenge`, "textures/items/diamond_sword");
  const r1 = await show(player, pick);
  if (r1.canceled) return;
  const target = others[r1.selection];
  if (!target) return;

  // Enter a bet directly; 0 means no bet.
  const bal = getMoney(player);
  const betForm = new ModalFormData().title("§l§6DUEL BET")
    .textField(`§7Fighting §f${target.name}\n§7Your balance: §6${money(bal)}\n§8Enter 0 for no bet.`, "Enter bet amount", "0");
  const betResult = await show(player, betForm);
  if (betResult.canceled) return;
  const raw = String(betResult.formValues?.[0] ?? "0").trim().replace(/[$,]/g, "");
  const bet = raw === "" ? 0 : Number(raw);
  if (!Number.isSafeInteger(bet) || bet < 0) return tell(player, "§cEnter a valid whole-number bet of 0 or more.");
  if (bet > bal) return tell(player, `§cYou only have §6${money(bal)}§c. You can't bet ${money(bet)}.`);
  if (!getPlayer(target.id)) return tell(player, "§cThat player left the game.");
  sendInvite(player, target, bet);
}

function sendInvite(from, to, bet) {
  if (duel) return tell(from, "§cA duel is currently in progress. Try again in a moment.");
  if (byPlayer.has(from.id)) return tell(from, "§cYou already have a pending duel request.");
  if (byPlayer.has(to.id)) return tell(from, `§c${to.name} already has a pending duel request.`);
  if (bet > getMoney(from)) return tell(from, `§cYou don't have §6${money(bet)}§c to bet.`);

  const inv = { id: ++seq, from: from.id, fromName: from.name, to: to.id, toName: to.name, bet,
                expires: Date.now() + INVITE_SECONDS * 1000 };
  invites.set(inv.id, inv);
  byPlayer.set(from.id, inv);
  byPlayer.set(to.id, inv);

  tell(from, `§aYour duel vs §f@${to.name}§a${bet > 0 ? ` (for §6${money(bet)}§a)` : ""} has been sent to the other player.`);
  tell(to, `§e${from.name} §7challenged you to a duel!`);
  try { to.playSound("random.orb"); } catch (e) {}

  system.runTimeout(() => {
    const cur = invites.get(inv.id);
    if (!cur) return;
    removeInvite(cur);
    const a = getPlayer(cur.from), b = getPlayer(cur.to);
    if (a) tell(a, `§7Your duel request to §f${cur.toName}§7 expired.`);
    if (b) tell(b, `§7The duel request from §f${cur.fromName}§7 expired.`);
  }, INVITE_SECONDS * 20);

  showInvite(inv).catch((e) => console.warn(`[DeepCore] duel invite error: ${e}`));
}

async function showInvite(inv) {
  const target = getPlayer(inv.to);
  if (!target || !invites.has(inv.id)) return;
  const bet = inv.bet;
  const body =
    `§f${inv.fromName} §7has challenged you to a duel!\n\n` +
    (bet > 0
      ? `§7Bet: §6${money(bet)}\n\n§c§lWARNING§r§c Accepting means you are paying §6${money(bet)}§c.\n§7If you win you get §6${money(bet * 2)}§7 (double). If you lose, the bet is gone.\n\n`
      : `§7Bet: §aNone\n\n`) +
    `§7You have §f${INVITE_SECONDS} seconds§7 to answer.`;
  const form = ListForm()
    .title("§l§6DUEL REQUEST")
    .body(body)
    .button("§l§aACCEPT", "textures/items/diamond_sword")
    .button("§l§cDECLINE", "textures/blocks/barrier");

  let res;
  try { res = await show(target, form, inv.expires); } catch (e) { return; }

  if (!invites.has(inv.id)) {
    if (!res.canceled) tell(target, "§cThat duel request has expired.");
    return;
  }
  if (res.canceled) return tell(target, "§7You haven't answered yet - type §f/duel§7 to open the request again.");
  if (res.selection === 0) acceptInvite(inv); else declineInvite(inv);
}

function declineInvite(inv) {
  removeInvite(inv);
  const a = getPlayer(inv.from), b = getPlayer(inv.to);
  if (a) tell(a, `§c${inv.toName} declined your duel request.`);
  if (b) tell(b, "§7You declined the duel request.");
}

function acceptInvite(inv) {
  const a = getPlayer(inv.from), b = getPlayer(inv.to);
  if (!b) return removeInvite(inv);
  if (!a) { removeInvite(inv); return tell(b, "§cThe challenger left the game."); }
  if (duel) {
    removeInvite(inv);
    tell(a, "§cThe arena is busy - your duel request was cancelled. Try again soon.");
    return tell(b, "§cThe arena is busy - the duel request was cancelled.");
  }
  if (getMoney(b) < inv.bet) return tell(b, `§cYou need §6${money(inv.bet)}§c to accept this duel §7(you have ${money(getMoney(b))}).`);
  if (getMoney(a) < inv.bet) {
    removeInvite(inv);
    tell(a, `§cYou no longer have §6${money(inv.bet)}§c - the duel was cancelled.`);
    return tell(b, `§c${inv.fromName} no longer has enough money - the duel was cancelled.`);
  }
  removeInvite(inv);
  startDuel(a, b, inv.bet);
}

/* ---------- the duel ---------- */
function startDuel(a, b, bet) {
  const d = { id: ++seq, a: a.id, b: b.id, aName: a.name, bName: b.name, aPart: part(a), bPart: part(b),
              bet, phase: "countdown", startedAt: Date.now() };
  duel = d;
  if (bet > 0) { changeMoney(d.aPart, -bet); changeMoney(d.bPart, -bet); }
  runCountdown(d).catch((e) => { console.warn(`[DeepCore] duel error: ${e}`); abortDuel(d, "§cThe duel was cancelled because of an error."); });
}

function title(p, text, sub, stay = 15) {
  try { p.onScreenDisplay.setTitle(text, { subtitle: sub, fadeInDuration: 0, stayDuration: stay, fadeOutDuration: 5 }); } catch (e) {}
}

async function runCountdown(d) {
  closeGatesNow();
  const a = getPlayer(d.a), b = getPlayer(d.b);
  if (!a || !b) return abortDuel(d, "§cThe duel was cancelled - a player left.");
  tp(a, EAST.pen, EAST.yaw); tp(b, WEST.pen, WEST.yaw);
  heal(a); heal(b);
  tell(a, `§6Duel vs §f${d.bName}§6 starting!` + (d.bet > 0 ? ` §7(bet §6${money(d.bet)}§7 paid)` : ""));
  tell(b, `§6Duel vs §f${d.aName}§6 starting!` + (d.bet > 0 ? ` §7(bet §6${money(d.bet)}§7 paid)` : ""));

  for (let n = 5; n >= 1; n--) {
    if (duel !== d || d.phase !== "countdown") return;
    for (const [p, opp] of [[getPlayer(d.a), d.bName], [getPlayer(d.b), d.aName]]) {
      if (!p) continue;
      title(p, `§l§e${n}`, `§7Duel vs §f${opp}`);
      try { p.playSound("note.pling"); } catch (e) {}
    }
    await sleep(20);
  }
  if (duel !== d || d.phase !== "countdown") return;

  d.phase = "fight";
  for (const p of [getPlayer(d.a), getPlayer(d.b)]) {
    if (!p) continue;
    title(p, "§l§aFIGHT!", "", 25);
    try { p.playSound("mob.enderdragon.growl"); } catch (e) {}
  }
  await openGates();

  await sleep(Math.floor(GATES_OPEN_MS / 50));
  if (duel !== d || d.phase !== "fight") return;
  // anyone still in a pen (or standing in a gate) is moved into the arena before the bars return
  for (const p of [getPlayer(d.a), getPlayer(d.b)]) {
    if (!p) continue;
    const fx = Math.floor(p.location.x);
    if (fx >= EAST_GATE_X) tp(p, EAST.back);
    else if (fx <= WEST_GATE_X) tp(p, WEST.back);
  }
  await closeGates();
}

// Cancels a duel that hasn't been decided: bets are refunded, players sent to spawn.
function abortDuel(d, msg) {
  if (duel !== d || d.phase === "done") return;
  d.phase = "done";
  if (d.bet > 0) { changeMoney(d.aPart, d.bet); changeMoney(d.bPart, d.bet); }
  for (const id of [d.a, d.b]) {
    const p = getPlayer(id);
    if (!p) continue;
    tell(p, msg + (d.bet > 0 ? " §7Your bet was refunded." : ""));
    heal(p); tp(p, WIN_SPAWN);
  }
  closeGatesNow();
  duel = null;
}

async function finishDuel(d, winnerId, loserId) {
  if (duel !== d || d.phase === "done") return;
  if (d.phase === "countdown") return abortDuel(d, "§cThe duel was cancelled.");
  d.phase = "done";
  const winName = winnerId === d.a ? d.aName : d.bName;
  const loseName = winnerId === d.a ? d.bName : d.aName;
  const winPart = winnerId === d.a ? d.aPart : d.bPart;
  const prize = d.bet * 2;
  if (prize > 0) changeMoney(winPart, prize);

  const w = getPlayer(winnerId), l = getPlayer(loserId);
  if (w) {
    title(w, "§6§lVICTORY!", `§7You defeated §f${loseName}`, 50);
    tell(w, `§6§lCongratulations! §fYou won the duel against §e${loseName}§f!` + (prize > 0 ? ` §aYou received §6${money(prize)}§a.` : ""));
    try { w.playSound("random.levelup"); } catch (e) {}
  }
  if (l) tell(l, `§cYou lost the duel against §e${winName}§c.` + (d.bet > 0 ? ` §7You lost §6${money(d.bet)}§7.` : ""));

  await closeGates();
  await sleep(60); // a few seconds to enjoy the win
  const w2 = getPlayer(winnerId);
  if (w2) { heal(w2); tp(w2, WIN_SPAWN); }
  duel = null;
}

/* ---------- events ---------- */
world.afterEvents.entityDie.subscribe((ev) => {
  const d = duel;
  if (!d || d.phase === "done" || ev.deadEntity.typeId !== "minecraft:player") return;
  const id = ev.deadEntity.id;
  if (id === d.a) finishDuel(d, d.b, d.a);
  else if (id === d.b) finishDuel(d, d.a, d.b);
});

world.afterEvents.playerLeave.subscribe((ev) => {
  const id = ev.playerId;
  const inv = byPlayer.get(id);
  if (inv) {
    removeInvite(inv);
    const otherId = inv.from === id ? inv.to : inv.from;
    const other = getPlayer(otherId);
    if (other) tell(other, `§7The duel request was cancelled because §f${ev.playerName}§7 left.`);
  }
  const d = duel;
  if (d && d.phase !== "done" && (d.a === id || d.b === id)) {
    if (d.phase === "fight") finishDuel(d, d.a === id ? d.b : d.a, id); // leaving forfeits the duel
    else abortDuel(d, "§cThe duel was cancelled - a player left.");
  }
});

system.runInterval(() => {
  const d = duel;
  if (d && d.phase !== "done" && Date.now() - d.startedAt > MAX_DUEL_MS) abortDuel(d, "§7The duel took too long and was called off.");
}, 100);

export const isInDuel = (p) => inDuel(p);
export const areDueling = (a, b) => !!duel && duel.phase === "fight" && ((duel.a === a.id && duel.b === b.id) || (duel.a === b.id && duel.b === a.id));
