import { world } from "@minecraft/server";
import { CURRENCY } from "./config.js";

const objective = () =>
  world.scoreboard.getObjective(CURRENCY.objective) ?? world.scoreboard.addObjective(CURRENCY.objective, "Money");

export const fmt = (n) => String(Math.floor(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
export const money = (n) => `${CURRENCY.symbol}${fmt(n)}`;

// participant = Player or ScoreboardIdentity (identities also work for offline players)
export function getMoney(participant) {
  try { return objective().getScore(participant) ?? 0; } catch (e) { return 0; }
}
export function changeMoney(participant, delta) {
  try {
    const o = objective();
    o.setScore(participant, Math.max(0, Math.floor((o.getScore(participant) ?? 0) + delta)));
  } catch (e) {}
}
