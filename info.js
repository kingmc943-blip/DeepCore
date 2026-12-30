import { ListForm, show } from "./forms.js";
import { FLOORS, ORE_ORDER, AUTOMATION, SHOP_ITEMS } from "./config.js";
import { CONTRACTS } from "./contracts.js";
import { MIN_OFFERING } from "./enchant.js";
import { fmt } from "./eco.js";
import { resetsInText } from "./mining.js";

const $ = (n) => `§6$${fmt(n)}§f`;

// Each topic: title, icon and a function that returns the page text.
const TOPICS = [
  { title: "Getting Started", sub: "Your first steps", icon: "textures/items/book_normal", color: "§a",
    text: () => [
      "§e1. §fTalk to the §aShopkeeper§f. On your first visit you get a free §6Wooden Pickaxe§f.",
      "§e2. §fVisit the §aMiner§f and ride the elevator down to §aFloor 1§f. It's free!",
      "§e3. §fStart mining! Everything you break goes straight into your inventory, and the blocks grow back after a few seconds.",
      "§e4. §fTalk to the §aSell§f NPC to turn what you mined into money.",
      "§e5. §fSpend it on better pickaxes, ore upgrades and perks, then ride deeper for better ores.",
      "§fNew here? A guided §etutorial§f shows you each step with a sparkle trail. Type §e/tutorial§f to stop it, or to play it again.",
    ].join("\n\n") },
  { title: "The Mines", sub: "Floors, regrowing blocks", icon: "textures/blocks/stone", color: "§7",
    text: () => [
      `§fThe mines have two floors:\n§a${FLOORS[0].name} - ${FLOORS[0].sub}§f: ${FLOORS[0].cost > 0 ? $(FLOORS[0].cost) + " per ride" : "free"}.\n§b${FLOORS[1].name} - ${FLOORS[1].sub}§f: ${FLOORS[1].cost > 0 ? $(FLOORS[1].cost) + " every ride" : "free"}.`,
      "§fWhile you're inside the mines, talk to the §aMiner§f again for a free ride back to spawn.",
      "§fBlocks you break turn to bedrock for about 3 seconds, then come back. Ores you break turn into plain stone or deepslate, and new ores appear rarely when blocks regrow. Ores you haven't unlocked won't appear for you yet.",
      "§fRare §dtreasure caches§f can drop while you mine - they give bonus rewards!",
      "§fYou can't place blocks in the mines. Anything you place breaks by itself.",
    ].join("\n\n") },
  { title: "Earning Money", sub: "Selling and bonuses", icon: "textures/items/gold_ingot", color: "§6",
    text: () => [
      "§fThe §aSell§f NPC buys everything you mine. Sell one item type or press §aSELL ALL§f.",
      "§fYour §bsell multiplier§f boosts every sale. Buy Mining Perks at the §aUpgrades§f NPC to go from 1x up to §a3x§f.",
      "§fFinish the §eDaily Contracts§f for extra cash, find treasures, and unlock achievements for one-time bonuses.",
      "§fStone and deepslate sell for more than cobblestone and cobbled deepslate. You can sell normal drops, ingots, and ore blocks.",
      "§fSilk Touch ores can be sold directly too, including coal, copper, iron, gold, lapis, redstone, diamond and emerald ore (including deepslate versions). Lapis and redstone drops are priced with their multiple-drop amounts in mind.",
      "§fAuto Smelt is an optional §6$5,000§f upgrade. It automatically turns raw copper, iron and gold into ingots, plus cobblestone and cobbled deepslate into their smelted forms. It does not increase their sell prices.",
      "§fAuto Block Converter is an optional §6$5,000§f upgrade. It packs 9 matching ore items or ingots into a block automatically.",
      "§fWatch for global events: sometimes everyone gets a boost!",
    ].join("\n\n") },
  { title: "Upgrades", sub: "Ores, rarity, perks", icon: "textures/items/diamond", color: "§b",
    text: () => [
      "§fTalk to the §aUpgrades§f NPC:",
      "§a§lOre Access§r§f - You start with stone only. Unlock ores one at a time, in this order:\n" + ORE_ORDER.map((o, i) => `§7${i + 1}. §f${o.name} - ${$(o.cost)}`).join("\n"),
      "§e§lOre Rarity§r§f - For any ore you've unlocked, buy up to 3 upgrades to make it appear more often.",
      "§b§lMining Perks§r§f - Raise your sell multiplier: 1.25x, 1.5x, 2x, then 3x.",
      "§d§lPlayer Upgrades§r§f - Buy Mining Speed (Haste I-III while inside the mines) and Treasure Luck (higher chance to find rare mining caches). Ore Bedrock Regeneration is another upgrade: when purchased, you can turn its ON/OFF setting on the upgrade page whenever you want. Your purchase is kept when you turn it off.",
      AUTOMATION.map((a) => `§6§l${a.name}§r§f (${$(a.cost)}) - ${a.desc}`).join("\n\n"),
    ].join("\n\n") },
  { title: "Daily Contracts", sub: "Three goals every day", icon: "textures/items/book_writable", color: "§e",
    text: () => [
      `§fTalk to the §aContracts§f NPC. Everyone gets their own progress, and it resets every day at midnight UTC. §eResets in §f${resetsInText()}§f.`,
      CONTRACTS.map((c) => `§e${c.title}§f - ${c.description}\n§7Reward: ${$(c.reward)}`).join("\n\n"),
      "§fWhen a contract is ready, claim it at the Contracts NPC.",
    ].join("\n\n") },
  { title: "Arcane Enchanter", sub: "Secret random enchants", icon: "textures/items/book_enchanted", color: "§5",
    text: () => [
      "§fHold the item you want enchanted in your main hand, then talk to the §5Arcane Enchanter§f.",
      `§fChoose a Forge price: $10,000, $25,000, $50,000, $100,000 or $350,000 (maximum tier). The price is shown before you pay. Higher tiers give more and stronger enchantments.`,
      "§fThe Forge randomly applies compatible enchantments. There are no separate choices for Sharpness, Smite, Bane, Knockback or other enchantments, and no keep/reject prompts. If nothing compatible is found, you aren't charged.",
    ].join("\n\n") },
  { title: "Duels and PvP", sub: "Fight other players", icon: "textures/items/diamond_sword", color: "§c",
    text: () => [
      "§e/duel §f- Challenge another online player. Enter any whole-number bet yourself; enter 0 for no bet. Both players pay the same bet when the duel starts, and the winner receives double the bet.",
      "§fThe other player has 60 seconds to accept. After a 5 second countdown the gates open and the fight begins. The winner returns to spawn.",
      "§e/settings §f- Turn PvP off if you don't want to fight. With PvP off, other players cannot hurt you and you cannot hurt them. PvP cannot be changed during a duel; duels allow fighting.",
    ].join("\n\n") },
  { title: "Commands", sub: "Everything you can type", icon: "textures/items/name_tag", color: "§f",
    text: () => [
      "§e/leaderboard §f- Top players by time played, money, kills and deaths.",
      "§e/areatp §f- Teleport menu: Spawn and Free Build.",
      "§e/duel §f- Challenge a player to a duel.",
      "§e/settings §f- Change PvP and the scoreboard.",
      "§e/tutorial §f- Start, stop or replay the guided tutorial.",
      "§e/suggestion §f- Send an idea to the staff.",
      "§e/builderlist §f- Builders only: what still needs building.",
    ].join("\n\n") },
  { title: "Events", sub: "Random server-wide events", icon: "textures/items/clock_item", color: "§d",
    text: () => [
      "§fEvery 15 to 25 minutes a global event starts for 3 minutes:",
      "§e§lHaste§r§f - Everyone gets Haste II, so you mine faster.",
      "§8§lBlackout§r§f - Night vision is turned off for everyone, so it gets dark.",
      "§6§lOre Block Rush§r§f - A RARE event! Every new ore that grows in the mines is a full ore block (raw iron block, diamond block...) worth 9 times as much. Break them quickly and sell them!",
      "§fWatch the chat for the announcement.",
    ].join("\n\n") },
  { title: "Rules and Tips", sub: "Good to know", icon: "textures/items/paper", color: "§c",
    text: () => [
      "§fPickaxes can't be crafted. Buy them from the §aShop§f. Any pickaxe that didn't come from the shop disappears.",
      "§fIn the mines you can break blocks but not place them. To build, use §e/areatp§f and go to §bFree Build§f.",
      "§fShelves, trapdoors, sign editing and stripping logs only work in Free Build.",
      "§fBoats, minecarts, pistons and armor stands are disabled.",
      "§fEveryone has night vision. Your balance, playtime, kills and deaths show in the bar at the bottom of your screen.",
      "§fPickaxes wear out and break. Buy a new or better one from the Merchant - better pickaxes mine faster, last longer and give extra ore.",
      "§fTip: sell often, upgrade ore access first, then your sell multiplier!",
    ].join("\n\n") },
];

async function openTopic(player, topic) {
  const form = ListForm().title(`${topic.color}§l${topic.title.toUpperCase()}`).body(topic.text()).button("§lBack");
  const res = await show(player, form);
  if (!res.canceled) return openInfo(player);
}

export async function openInfo(player) {
  const form = ListForm().title("§l§6HOW TO PLAY")
    .body("§fWelcome to §6DeepCore§f! Pick a topic to learn how everything works.");
  for (const t of TOPICS) form.button(`${t.color}§l${t.title}\n§7${t.sub}`, t.icon);
  const res = await show(player, form);
  if (res.canceled) return;
  const topic = TOPICS[res.selection];
  if (topic) return openTopic(player, topic);
}
