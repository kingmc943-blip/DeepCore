import { world, system } from "@minecraft/server";
import { ModalFormData } from "@minecraft/server-ui";
import { ListForm, show } from "./forms.js";
import { SUGGESTION_READER_TAG } from "./config.js";

/* /suggestion
   - Everyone: write a suggestion (saved on the world, so it survives restarts).
   - Players with the suggestionreader tag also get an inbox: newest first, shows the time (Mountain Time),
     the sender, and whether it is Delivered or Read. Opening one marks it Read; it can be deleted. */

const PREFIX = "dc_sug:";
const SEQ_KEY = "dc_sug_seq";
const MAX_LEN = 500;           // characters per suggestion
const MAX_STORED = 300;        // oldest read ones are removed first when the inbox is full
const SHOW_LATEST = 50;        // rows shown in the inbox
const COOLDOWN_MS = 30000;     // between suggestions from the same player
const lastSent = new Map();

const isReader = (p) => p.hasTag(SUGGESTION_READER_TAG);
const tell = (p, m) => { try { p.sendMessage(m); } catch (e) {} };

/* ---------- Mountain Time (handles daylight saving) ---------- */
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function nthSunday(year, month, n) {
  const first = new Date(Date.UTC(year, month, 1)).getUTCDay();
  return 1 + ((7 - first) % 7) + (n - 1) * 7;
}
export function mountainTime(ms) {
  const y = new Date(ms).getUTCFullYear();
  const dstStart = Date.UTC(y, 2, nthSunday(y, 2, 2), 9, 0); // 2nd Sunday of March, 2:00 MST
  const dstEnd = Date.UTC(y, 10, nthSunday(y, 10, 1), 8, 0);  // 1st Sunday of November, 2:00 MDT
  const dst = ms >= dstStart && ms < dstEnd;
  const d = new Date(ms + (dst ? -6 : -7) * 3600000);
  let h = d.getUTCHours();
  const ap = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()} ${h}:${String(d.getUTCMinutes()).padStart(2, "0")} ${ap} ${dst ? "MDT" : "MST"}`;
}

/* ---------- storage ---------- */
function loadAll() {
  const out = [];
  for (const id of world.getDynamicPropertyIds()) {
    if (!id.startsWith(PREFIX)) continue;
    try { out.push(JSON.parse(world.getDynamicProperty(id))); } catch (e) {}
  }
  return out.sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.t - a.t); // pinned first, then newest first
}
const save = (s) => world.setDynamicProperty(PREFIX + s.id, JSON.stringify(s));
const remove = (id) => world.setDynamicProperty(PREFIX + id, undefined);
const getOne = (id) => { try { return JSON.parse(world.getDynamicProperty(PREFIX + id)); } catch (e) { return undefined; } };
const statusText = (s) => (s.read ? "§aRead" : "§eDelivered");

/* ---------- writing ---------- */
async function writeSuggestion(player) {
  const last = lastSent.get(player.id) ?? 0;
  const wait = Math.ceil((COOLDOWN_MS - (Date.now() - last)) / 1000);
  if (wait > 0) return tell(player, `§cPlease wait ${wait} more seconds before sending another suggestion.`);

  const classic = world.getDynamicProperty("dc_sug_classic") === true;
  const form = new ModalFormData().title((classic ? "" : "sgform~") + "§l§6SUGGESTION")
    .textField(`§fWrite your suggestion. The staff will read it.\n§8Up to ${MAX_LEN} characters.`, "Type your suggestion here...");
  const res = await show(player, form);
  if (res.canceled) return;
  const text = String(res.formValues?.[0] ?? "").trim().slice(0, MAX_LEN);
  if (!text) return tell(player, "§cYour suggestion was empty, so nothing was sent.");

  const seq = (Number(world.getDynamicProperty(SEQ_KEY)) || 0) + 1;
  world.setDynamicProperty(SEQ_KEY, seq);
  save({ id: seq, t: Date.now(), name: player.name, text, read: false });
  lastSent.set(player.id, Date.now());

  // keep the inbox from growing forever: drop the oldest read ones first, then the oldest
  const all = loadAll();
  if (all.length > MAX_STORED) {
    const oldest = [...all].filter((x) => !x.pinned).reverse();
    for (const s of oldest.filter((x) => x.read).concat(oldest.filter((x) => !x.read))) {
      if (loadAll().length <= MAX_STORED) break;
      remove(s.id);
    }
  }

  tell(player, "§aYour suggestion was sent! §7Status: §eDelivered");
  try { player.playSound("random.orb"); } catch (e) {}
  for (const p of world.getAllPlayers()) if (isReader(p) && p.id !== player.id) tell(p, `§6[Suggestions] §fNew suggestion from §e${player.name}§f. Type §e/suggestion §fto read it.`);
}

/* ---------- reading (suggestionreader only) ---------- */
async function openMail(player, id) {
  if (!isReader(player)) return;
  const s = getOne(id);
  if (!s) return openInbox(player);
  if (!s.read) {
    s.read = true; s.readBy = player.name; s.readAt = Date.now();
    save(s);
    const sender = world.getAllPlayers().find((p) => p.name === s.name);
    if (sender) tell(sender, "§aYour suggestion was read by the staff. Thank you!");
  }
  const form = ListForm().title("§l§6SUGGESTION")
    .body(`§7From: §f${s.name}\n§7Date: §f${mountainTime(s.t)}\n§7Status: ${statusText(s)}${s.readBy ? ` §8(by ${s.readBy})` : ""}\n\n§f${s.text}`)
    .button(s.pinned ? "§l§6Unpin\n§7Stop keeping it at the top" : "§l§6Pin to top\n§7Keep it at the top of the inbox", "textures/items/nether_star")
    .button("§l§cDelete suggestion\n§7Clear it from the inbox", "textures/blocks/barrier")
    .button("§lBack");
  const res = await show(player, form);
  if (res.canceled) return;
  if (res.selection === 0) {
    const cur = getOne(s.id);
    if (cur) { cur.pinned = !cur.pinned; save(cur); tell(player, cur.pinned ? "§6Suggestion pinned to the top." : "§7Suggestion unpinned."); }
  } else if (res.selection === 1) { remove(s.id); tell(player, "§7Suggestion deleted."); }
  return openInbox(player);
}

async function openInbox(player) {
  if (!isReader(player)) return;
  const all = loadAll();
  const unread = all.filter((s) => !s.read).length;
  const shown = all.slice(0, SHOW_LATEST);
  const form = ListForm().title("§l§6INBOX")
    .body(`§7${all.length} suggestion${all.length === 1 ? "" : "s"}, §e${unread} unread§7. Newest first.` + (all.length > shown.length ? `\n§8Showing the latest ${shown.length}.` : ""));
  for (const s of shown) {
    const preview = s.text.length > 26 ? s.text.slice(0, 25) + "..." : s.text;
    form.button(`${s.pinned ? "§6§lPINNED §r§8| §6§l" : "§l"}${s.name} §r§8| ${statusText(s)}\n§7${mountainTime(s.t)}\n§f${preview}`,
      s.pinned ? "textures/items/nether_star" : s.read ? "textures/items/book_normal" : "textures/items/paper");
  }
  const readCount = all.filter((s) => s.read && !s.pinned).length;
  const clearIdx = shown.length;
  if (readCount > 0) form.button(`§l§cClear all read\n§7Delete ${readCount} read suggestion${readCount === 1 ? "" : "s"} (pinned are kept)`, "textures/blocks/barrier");
  const res = await show(player, form);
  if (res.canceled) return;
  if (res.selection < shown.length) return openMail(player, shown[res.selection].id);
  if (readCount > 0 && res.selection === clearIdx) return confirmClear(player, readCount);
}

async function confirmClear(player, n) {
  const form = ListForm().title("§l§cCLEAR READ")
    .body(`§fDelete all §a${n} read §fsuggestion${n === 1 ? "" : "s"}? This can't be undone. Unread and pinned ones are kept.`)
    .button("§l§cYes, delete them", "textures/blocks/barrier")
    .button("§lCancel");
  const res = await show(player, form);
  if (!res.canceled && res.selection === 0) {
    let count = 0;
    for (const s of loadAll()) if (s.read && !s.pinned) { remove(s.id); count++; }
    tell(player, `§7Deleted ${count} read suggestion${count === 1 ? "" : "s"}.`);
  }
  return openInbox(player);
}

/* ---------- /suggestion ---------- */
export async function openSuggestion(player) {
  if (isReader(player)) return openInbox(player);
  return writeSuggestion(player);
}

// /scriptevent deepcore:suggestionbox classic|custom  -> switch the writing box between the plain and styled look
system.afterEvents.scriptEventReceive.subscribe((ev) => {
  if (ev.id !== "deepcore:suggestionbox") return;
  const m = ev.message.trim().toLowerCase();
  if (m !== "classic" && m !== "custom") return;
  world.setDynamicProperty("dc_sug_classic", m === "classic");
  if (ev.sourceEntity) tell(ev.sourceEntity, `§aSuggestion box is now §f${m}§a.`);
});

// Readers hear about unread suggestions when they join
world.afterEvents.playerSpawn.subscribe((ev) => {
  if (!ev.initialSpawn) return;
  const p = ev.player;
  system.runTimeout(() => {
    try {
      if (!isReader(p)) return;
      const unread = loadAll().filter((s) => !s.read).length;
      if (unread > 0) tell(p, `§6[Suggestions] §fYou have §e${unread} unread §fsuggestion${unread === 1 ? "" : "s"}. Type §e/suggestion§f.`);
    } catch (e) {}
  }, 160);
});
