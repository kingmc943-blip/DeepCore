import { world, system } from "@minecraft/server";
import { ListForm, show } from "./forms.js";
import { isInDuel, areDueling } from "./duels.js";

/* ===================== SETTINGS ===================== */
const DEFAULT_PVP = true;          // what new players start with
const PVP_KEY = "dc_pvp";          // saved on the player
const HUD_OFF_TAG = "sg_hud_off";  // same tag the scoreboard toggle uses
const PROTECTION = ["resistance", "weakness", "fire_resistance"];
const AMPLIFIER = 255;
const DURATION_TICKS = 300;        // 15s, refreshed every 2s so the icon never starts flashing
/* ==================================================== */

export function pvpOn(p) {
  const v = p.getDynamicProperty(PVP_KEY);
  return typeof v === "boolean" ? v : DEFAULT_PVP;
}

function applyProtection(p) {
  for (const e of PROTECTION) p.addEffect(e, DURATION_TICKS, { amplifier: AMPLIFIER, showParticles: false });
}
function clearProtection(p) {
  for (const e of PROTECTION) {
    const cur = p.getEffect(e);
    if (cur && cur.amplifier === AMPLIFIER) p.removeEffect(e); // only removes ours
  }
}

// Hard-block player-versus-player damage at the damage event. Potion effects alone
// are not reliable protection against every damage source or addon interaction.
try {
  world.beforeEvents.entityHurt.subscribe((ev) => {
    const victim = ev.hurtEntity;
    let attacker = ev.damageSource?.damagingEntity;
    if (!victim || victim.typeId !== "minecraft:player" || !attacker) return;
    // Resolve arrows/tridents and other projectile hits back to their player owner.
    if (attacker.typeId !== "minecraft:player") {
      try { attacker = attacker.getComponent("minecraft:projectile")?.owner; } catch {}
    }
    if (!attacker || attacker.typeId !== "minecraft:player") return;
    if (areDueling(victim, attacker)) return;
    const victimPlayer = world.getAllPlayers().find((p) => p.id === victim.id);
    const attackerPlayer = world.getAllPlayers().find((p) => p.id === attacker.id);
    if (!victimPlayer || !attackerPlayer) return;
    if (!pvpOn(victimPlayer) || !pvpOn(attackerPlayer)) ev.cancel = true;
  });
} catch (e) { console.warn(`[DeepCore] PvP damage guard unavailable: ${e}`); }

// PvP off = Resistance + Weakness + Fire Resistance at level 255, no particles. Duels always allow fighting.
system.runInterval(() => {
  for (const p of world.getAllPlayers()) {
    try {
      if (!pvpOn(p) && !isInDuel(p)) applyProtection(p);
      else clearProtection(p);
    } catch (e) {}
  }
}, 40);

export async function openSettings(player) {
  while (true) {
    const pvp = pvpOn(player), hud = !player.hasTag(HUD_OFF_TAG), dueling = isInDuel(player);
    const form = ListForm().title("§l§6SETTINGS").body("§7Click a setting to change it.")
      .button(
        dueling ? "§lPvP: §6Locked\n§7You're in a duel right now"
          : pvp ? "§lPvP: §aON\n§7Other players can fight you"
          : "§lPvP: §cOFF\n§7You can't hurt or be hurt by players",
        "textures/items/diamond_sword")
      .button(hud ? "§lScoreboard: §aON\n§7Bottom info bar is shown" : "§lScoreboard: §cOFF\n§7Bottom info bar is hidden", "textures/items/clock_item")
      .button("§lClose", "textures/items/deepcore_back_x");
    const res = await show(player, form);
    if (res.canceled || res.selection === 2) return;
    if (res.selection === 0) {
      if (isInDuel(player)) { player.sendMessage("§cYou can't change PvP during a duel."); continue; }
      const next = !pvpOn(player);
      player.setDynamicProperty(PVP_KEY, next);
      try { if (next) clearProtection(player); else applyProtection(player); } catch (e) {}
      player.sendMessage(next ? "§aPvP is now §lON§r§a. Other players can fight you." : "§aPvP is now §lOFF§r§a. You can't hurt or be hurt by players.");
    } else if (res.selection === 1) {
      if (hud) { player.addTag(HUD_OFF_TAG); player.sendMessage("§7Scoreboard hidden."); }
      else { player.removeTag(HUD_OFF_TAG); player.sendMessage("§aScoreboard shown."); }
    }
  }
}
