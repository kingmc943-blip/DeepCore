import { world, system } from "@minecraft/server";
import { isBlackoutActive } from "./events.js";

// Permanent night vision except during the global Blackout event.
const DURATION = 19999999;

system.runInterval(() => {
  if (isBlackoutActive()) return;
  for (const p of world.getAllPlayers()) {
    try {
      const cur = p.getEffect("night_vision");
      if (cur && cur.duration > 1000000) continue;
      p.addEffect("night_vision", DURATION, { amplifier: 0, showParticles: false });
    } catch (e) {}
  }
}, 40);
