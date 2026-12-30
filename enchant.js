import { world, EnchantmentTypes } from "@minecraft/server";
import { ModalFormData, ActionFormData } from "@minecraft/server-ui";
import { show, ListForm } from "./forms.js";
import { CURRENCY } from "./config.js";

// The player never sees the roll before paying. Larger offerings improve the
// possible number and strength of enchantments, but the exact result is random.
const ENCHANTS = [
  "protection", "fire_protection", "blast_protection", "projectile_protection",
  "thorns", "respiration", "aqua_affinity", "depth_strider", "frost_walker",
  "feather_falling", "soul_speed", "swift_sneak",
  "sharpness", "smite", "bane_of_arthropods",
  "knockback", "fire_aspect", "looting",
  "efficiency", "silk_touch", "unbreaking", "fortune",
  "power", "punch", "flame", "infinity",
  "luck_of_the_sea", "lure", "impaling", "loyalty", "riptide", "channeling",
  "multishot", "piercing", "quick_charge", "density", "breach", "wind_burst"
];

export const MIN_OFFERING = 10000;
const MAX_OFFERING = 350000;
const OFFERINGS = [10000, 25000, 50000, 100000, 350000];
const BANDS = [
  { min: 10000, minCount: 1, maxCount: 1, levelBonus: 0 },
  { min: 25000, minCount: 1, maxCount: 2, levelBonus: 0 },
  { min: 50000, minCount: 1, maxCount: 3, levelBonus: 1 },
  { min: 100000, minCount: 2, maxCount: 4, levelBonus: 2 },
  { min: 350000, minCount: 3, maxCount: 6, levelBonus: 3 }
];

const fmt = (n) => String(Math.floor(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
const money = (n) => `${CURRENCY.symbol}${fmt(n)}`;
function objective() {
  return world.scoreboard.getObjective(CURRENCY.objective) ?? world.scoreboard.addObjective(CURRENCY.objective, "Money");
}
function getMoney(player) {
  try { return objective().getScore(player) ?? 0; } catch { return 0; }
}
function setMoney(player, value) {
  objective().setScore(player, Math.max(0, Math.floor(value)));
}
function notify(player, message, good = true) {
  try {
    player.sendMessage(message);
    player.playSound(good ? "random.orb" : "note.bass");
  } catch {}
}
function getHeldItem(player) {
  const inventory = player.getComponent("inventory")?.container;
  if (!inventory) return {};
  const slot = player.selectedSlotIndex;
  return { inventory, slot, item: inventory.getItem(slot) };
}
function itemLabel(item) {
  return item.nameTag || item.typeId.replace("minecraft:", "").replace(/_/g, " ");
}
function bandFor(amount) {
  let chosen = BANDS[0];
  for (const band of BANDS) if (amount >= band.min) chosen = band;
  return chosen;
}
function rollEnchantments(item, amount) {
  const band = bandFor(amount);
  const results = [];
  const candidates = ENCHANTS.map((id) => {
    try { const type = EnchantmentTypes.get(`minecraft:${id}`); return type ? { id, type } : undefined; }
    catch { return undefined; }
  }).filter(Boolean);
  const ench = item.getComponent("minecraft:enchantable");
  if (!ench) return results;

  const wanted = band.minCount + Math.floor(Math.random() * (band.maxCount - band.minCount + 1));
  for (let attempt = 0; attempt < wanted * 16 && results.length < wanted; attempt++) {
    const available = candidates.filter((entry) => {
      if (results.some((r) => r.id === entry.id)) return false;
      try {
        const existing = ench.getEnchantment(entry.type);
        // An existing enchantment can be rolled again, but only as an upgrade.
        const highestPossible = Math.min(entry.type.maxLevel, Math.max(1, 2 + band.levelBonus));
        if (existing && highestPossible <= existing.level) return false;
        return true;
      } catch { return false; }
    });
    if (!available.length) break;
    const pick = available[Math.floor(Math.random() * available.length)];
    const existing = ench.getEnchantment(pick.type);
    const maxLevel = pick.type.maxLevel;
    const levelCap = Math.min(maxLevel, Math.max(1, 2 + band.levelBonus));
    let level = 1;
    for (let lv = 2; lv <= levelCap; lv++) {
      const chance = Math.min(0.88, 0.12 + band.levelBonus * 0.16 + (lv - 2) * 0.08);
      if (Math.random() < chance) level = lv;
    }
    if (existing && level <= existing.level) continue;

    try {
      // Temporarily remove the old level so Bedrock can validate the upgraded level.
      if (existing) ench.removeEnchantment(pick.type);
      const instance = { type: pick.type, level };
      if (ench.canAddEnchantment(instance)) {
        ench.addEnchantment(instance);
        results.push({ id: pick.id, level, upgraded: !!existing });
      } else if (existing) {
        // Restore the original level if this attempted upgrade is incompatible.
        ench.addEnchantment({ type: pick.type, level: existing.level });
      }
    } catch {
      try { if (existing && !ench.getEnchantment(pick.type)) ench.addEnchantment({ type: pick.type, level: existing.level }); } catch {}
    }
  }
  return results;
}

async function askOffering(player, item, balance) {
  const presets = OFFERINGS.filter((amount) => amount <= balance);
  const form = ListForm().title("§l§5THE ARCANE FORGE")
    .body(`§fItem: §d${itemLabel(item)}
§7Your balance: §6${money(balance)}

§fChoose the exact price you want to pay. Higher prices unlock more enchantments and stronger levels.

§eForge prices: §610k / 25k / 50k / 100k / 350k
§7The 350k offering is the maximum tier.`);
  for (const amount of presets) {
    form.button(`§l§6${money(amount)}`, "textures/items/gold_nugget");
  }
  form.button("§lClose");
  const res = await show(player, form);
  if (res.canceled || res.selection >= presets.length) return null;
  return presets[res.selection];
}

export async function openEnchanter(player) {
  const held = getHeldItem(player);
  if (!held.item) {
    notify(player, "§cHold the item you want enchanted in your main hand.", false);
    return;
  }
  if (!held.item.getComponent("minecraft:enchantable")) {
    notify(player, "§cThat item cannot receive vanilla enchantments.", false);
    return;
  }

  const balance = getMoney(player);
  if (balance < MIN_OFFERING) {
    notify(player, `§cYou need at least ${money(MIN_OFFERING)} to use the Forge.`, false);
    return;
  }
  const amount = await askOffering(player, held.item, balance);
  if (amount === null) return;
  if (!Number.isSafeInteger(amount) || amount < MIN_OFFERING || amount > MAX_OFFERING) {
    notify(player, `§cThe Enchanter requires at least ${money(MIN_OFFERING)}. Choose one of the listed Forge prices up to ${money(MAX_OFFERING)}.`, false);
    return;
  }
  if (amount > balance) {
    notify(player, `§cYou only have ${money(balance)}.`, false);
    return;
  }

  // Check that the same item is still held before committing the offering.
  const latest = getHeldItem(player);
  if (!latest.item || latest.slot !== held.slot || latest.item.typeId !== held.item.typeId) {
    notify(player, "§cKeep the same item in your hand and speak to the Enchanter again.", false);
    return;
  }
  if (getMoney(player) < amount) {
    notify(player, "§cYou no longer have enough money for that offering.", false);
    return;
  }

  const enchantedItem = latest.item.clone();
  const results = rollEnchantments(enchantedItem, amount);
  if (!results.length) {
    notify(player, "§cThe Enchanter could not find any compatible enchantments. You were not charged.", false);
    return;
  }

  // All compatible enchantments are rolled automatically; the Forge never asks the player to choose or reject individual enchants.

  // Recheck that the held item and balance are still valid after the choice menu.
  const finalHeld = getHeldItem(player);
  if (!finalHeld.item || finalHeld.slot !== held.slot || finalHeld.item.typeId !== held.item.typeId) {
    notify(player, "§cKeep the same item in your hand. The offering was not charged.", false);
    return;
  }
  if (getMoney(player) < amount) {
    notify(player, "§cYou no longer have enough money. The offering was not charged.", false);
    return;
  }

  try {
    // No preview or confirmation: the offering is accepted and the secret roll is revealed after payment.
    setMoney(player, getMoney(player) - amount);
    finalHeld.inventory.setItem(finalHeld.slot, enchantedItem);
    player.playSound("random.levelup");
    player.sendMessage("§5✦ §dTHE ARCANE FORGE HAS SPOKEN.");
    player.sendMessage(`§7Offering accepted: §6${money(amount)} §8| §7Enchantments received: §d${results.length}`);
    for (const result of results) {
      const roman = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"][result.level - 1] || String(result.level);
      player.sendMessage(`§d✧ ${result.id.replace(/_/g, " ")} ${roman}${result.upgraded ? " §a(UPGRADE)" : ""}`);
    }
    player.sendMessage("§8Your existing enchantments remain. Anvils still work as normal.");
  } catch (e) {
    try { setMoney(player, getMoney(player) + amount); } catch {}
    notify(player, "§cThe ritual failed. Your offering was refunded if the charge went through.", false);
  }
}
