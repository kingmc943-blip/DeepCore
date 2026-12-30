import { world, system } from "@minecraft/server";

const EVENT_TICKS = 20 * 60 * 3; // three minutes
const MIN_GAP = 20 * 60 * 15;
const MAX_GAP = 20 * 60 * 25;
let blackoutActive = false;
export function isBlackoutActive() { return blackoutActive; }
let oreBlocksActive = false;
export function isOreBlockEventActive() { return oreBlocksActive; }

function announce(message) {
  for (const player of world.getAllPlayers()) {
    try { player.sendMessage(message); } catch (e) {}
  }
}

function startHaste() {
  announce("§e§lGLOBAL EVENT: HASTE!§r §7Everyone has Haste II for 3 minutes!");
  for (const player of world.getAllPlayers()) {
    try { player.addEffect("haste", EVENT_TICKS, { amplifier: 1, showParticles: false }); } catch (e) {}
  }
}

function startBlackout() {
  blackoutActive = true;
  announce("§8§lGLOBAL EVENT: BLACKOUT!§r §7Night vision is disabled for everyone for 3 minutes!");
  for (const player of world.getAllPlayers()) {
    try { player.removeEffect("night_vision"); } catch (e) {}
  }
  system.runTimeout(() => {
    blackoutActive = false;
    announce("§e§lBLACKOUT ENDED!§r §7Night vision has been restored.");
  }, EVENT_TICKS);
}

function startOreBlocks() {
  oreBlocksActive = true;
  announce("§6§lRARE EVENT: ORE BLOCK RUSH!§r §7For 3 minutes, every new ore that grows in the mines is a full ORE BLOCK!");
  system.runTimeout(() => {
    oreBlocksActive = false;
    announce("§6§lORE BLOCK RUSH ENDED!§r §7New ores are back to normal.");
  }, EVENT_TICKS);
}

function runRandomEvent() {
  const roll = Math.random();
  if (roll < 0.10) startOreBlocks();      // rare: about 1 in 10 events
  else if (roll < 0.55) startHaste();
  else startBlackout();
  const next = MIN_GAP + Math.floor(Math.random() * (MAX_GAP - MIN_GAP + 1));
  system.runTimeout(runRandomEvent, next);
}

// Give players time to settle in before the first event.
system.runTimeout(runRandomEvent, 20 * 60 * (5 + Math.floor(Math.random() * 6)));
