import { ListForm, show } from "./forms.js";
import { ensureDaily, resetsInText } from "./mining.js";
import { changeMoney } from "./eco.js";

// Each player has independent progress and claim flags, reset by ensureDaily().
export const CONTRACTS = [
  { key: "blocks", title: "Stone Supplier", description: "Mine 250 blocks in the mines.", target: 250, reward: 500, claimKey: "dc_contract_claim_blocks" },
  { key: "deep", title: "Deep Delver", description: "Mine 100 blocks below Y=0.", target: 100, reward: 1000, claimKey: "dc_contract_claim_deep" },
  { key: "treasure", title: "Treasure Seeker", description: "Find a rare mining treasure.", target: 1, reward: 1200, claimKey: "dc_contract_claim_treasure" },
];
const progressKey = (key) => ({ blocks: "dc_contract_blocks", deep: "dc_contract_deep", treasure: "dc_contract_treasure" })[key];
const amount = (player, key) => Math.max(0, Number(player.getDynamicProperty(progressKey(key))) || 0);
const claimed = (player, key) => player.getDynamicProperty(key) === true;

export async function openMiningContracts(player) {
  ensureDaily(player);
  const form = ListForm().title("§l§6DAILY MINING CONTRACTS");
  const lines = ["§7Complete contracts to earn extra money.", "§8Progress is personal and resets daily.", `§eResets in §f${resetsInText()}`, ""];
  for (const c of CONTRACTS) {
    const done = amount(player, c.key) >= c.target;
    const paid = claimed(player, c.claimKey);
    lines.push(`${paid ? "§aCLAIMED" : done ? "§eREADY TO CLAIM" : "§fIN PROGRESS"} §7- §f${c.title}`);
    lines.push(`§7${c.description}`);
    lines.push(`§7Progress: §f${Math.min(amount(player, c.key), c.target)}/${c.target}  §7Reward: §6$${c.reward}`);
    lines.push("");
  }
  form.body(lines.join("\n"));
  for (const c of CONTRACTS) {
    const done = amount(player, c.key) >= c.target;
    const paid = claimed(player, c.claimKey);
    form.button(paid ? `§8${c.title} - Claimed` : done ? `§l§aClaim ${c.title}\n§r§6$${c.reward}` : `§f${c.title}\n§7${Math.min(amount(player, c.key), c.target)}/${c.target} complete`);
  }
  form.button("§l§cClose");
  const result = await show(player, form);
  if (result.canceled || result.selection === CONTRACTS.length) return;
  const c = CONTRACTS[result.selection];
  if (!c) return;
  ensureDaily(player);
  if (claimed(player, c.claimKey)) {
    player.sendMessage("§eYou have already claimed this contract's reward today.");
  } else if (amount(player, c.key) < c.target) {
    player.sendMessage("§cYou haven't completed this contract yet.");
  } else {
    player.setDynamicProperty(c.claimKey, true);
    changeMoney(player, c.reward);
    player.sendMessage(`§aContract completed: §f${c.title} §7- §6+$${c.reward}`);
    try { player.playSound("random.levelup"); } catch {}
  }
  return openMiningContracts(player);
}
