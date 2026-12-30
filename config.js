// DeepCore - menu configuration. Edit freely.

export const CURRENCY = { objective: "money", symbol: "$" }; // scoreboard objective that holds balances
export const STAFF_TAG = "staff";                            // players with this tag bypass the mine rules
export const KILLS_PLAYERS_ONLY = true;                   // only count player kills; mobs do not increase kills
export const MET_TAG = "sg_met_shop";                        // given to a player after the shopkeeper intro
export const SHOP_MARK = "§8DeepCore Shop";                    // lore on shop pickaxes; unmarked pickaxes get removed

// NPCs are recognised by these tags (or by being named Shop / Sell / Miner)
export const NPC_TAGS = { shop: "sg_shop", sell: "sg_sell", miner: "sg_miner", upgrades: "sg_upgrades", enchanter: "sg_enchanter", contracts: "sg_contracts", info: "sg_info" };

// Ore unlock tiers (Upgrades NPC > Ore Access), in unlock order
export const ORE_ORDER = [
  { id: "coal", name: "Coal", cost: 100, icon: "textures/items/coal" },
  { id: "copper", name: "Copper", cost: 250, icon: "textures/items/raw_copper" },
  { id: "iron", name: "Iron", cost: 750, icon: "textures/items/iron_ingot" },
  { id: "lapis", name: "Lapis Lazuli", cost: 1800, icon: "textures/items/dye_powder_blue" },
  { id: "redstone", name: "Redstone", cost: 3500, icon: "textures/items/redstone_dust" },
  { id: "gold", name: "Gold", cost: 6500, icon: "textures/items/gold_ingot" },
  { id: "diamond", name: "Diamond", cost: 12000, icon: "textures/items/diamond" },
  { id: "emerald", name: "Emerald", cost: 20000, icon: "textures/items/emerald" },
];

// Elevator stops. cost = charged every ride (0 = free). pos = block coordinates, face = what the player looks at on arrival.
export const FLOORS = [
  { id: 1, name: "FLOOR 1", sub: "Stone Depths",     cost: 0,  color: "§a", icon: "textures/blocks/stone",                 pos: { x: -250, y: 18,  z: 30 }, face: { x: -261, y: 19, z: 30 } },
  { id: 2, name: "FLOOR 2", sub: "Deepslate Depths", cost: 100, color: "§b", icon: "textures/blocks/deepslate/deepslate", pos: { x: -254, y: -25, z: 8 },  face: { x: -260, y: -25, z: 8 } },
];
// Shown as an extra option while the player is inside the mines
export const SPAWN = { id: 0, name: "SPAWN", sub: "Back to the surface", cost: 0, color: "§e", icon: "textures/items/door_wood", pos: { x: 15, y: 0, z: 0 }, face: { x: 0, y: 0, z: 0 } };

// stack = max you can buy at once (1 = tools, 64 = normal items)
export const SHOP_ITEMS = [
  { id: "minecraft:wooden_pickaxe",  name: "Wooden Pickaxe",  icon: "textures/items/wood_pickaxe",    price: 25,   stack: 1 },
  { id: "minecraft:stone_pickaxe",   name: "Stone Pickaxe",   icon: "textures/items/stone_pickaxe",   price: 100,  stack: 1 },
  { id: "minecraft:iron_pickaxe",    name: "Iron Pickaxe",    icon: "textures/items/iron_pickaxe",    price: 500,  stack: 1 },
  { id: "minecraft:diamond_pickaxe", name: "Diamond Pickaxe", icon: "textures/items/diamond_pickaxe", price: 2500, stack: 1 },
  { id: "minecraft:netherite_pickaxe", name: "Netherite Pickaxe", icon: "textures/items/netherite_pickaxe", price: 20000, stack: 1 },
  { id: "minecraft:bread",           name: "Bread",           icon: "textures/items/bread",           price: 10,   stack: 64 },
  { id: "minecraft:cooked_beef",     name: "Steak",           icon: "textures/items/beef_cooked",     price: 20,   stack: 64 },
];

// Shop pickaxes intentionally receive NO enchantments. Their material tier controls
// their natural mining speed and harvest level; all vanilla enchantments stay available
// for the Arcane Forge to apply without shop enchantments interfering.

// Permanent automation upgrades (Upgrades NPC > Automation)
export const AUTOMATION = [
  { tag: "sg_auto_smelt", name: "Auto Smelt", cost: 5000, icon: "textures/blocks/furnace_front_on",
    desc: "Automatically converts raw copper, iron and gold into ingots, plus cobblestone and cobbled deepslate into their smelted forms." },
  { tag: "sg_auto_block", name: "Auto Block Converter", cost: 5000, icon: "textures/blocks/iron_block",
    desc: "Every 9 of an ore item or ingot are packed into one block automatically, so your inventory never fills up." },
];

// price = per item
export const SELL_ITEMS = {
  "minecraft:cobblestone":       { name: "Cobblestone",       icon: "textures/blocks/cobblestone",                 price: 1 },
  "minecraft:cobbled_deepslate": { name: "Cobbled Deepslate", icon: "textures/blocks/deepslate/cobbled_deepslate", price: 3 },
  "minecraft:dirt":              { name: "Dirt",              icon: "textures/blocks/dirt",                        price: 1 },
  "minecraft:gravel":            { name: "Gravel",            icon: "textures/blocks/gravel",                      price: 3 },
  "minecraft:flint":             { name: "Flint",             icon: "textures/items/flint",                        price: 8 },
  "minecraft:deepslate":         { name: "Deepslate",         icon: "textures/blocks/deepslate/deepslate",        price: 5 },
  "minecraft:deepslate_gravel":  { name: "Deepslate Gravel",  icon: "textures/blocks/gravel",                      price: 3 },
  "minecraft:andesite":          { name: "Andesite",          icon: "textures/blocks/stone_andesite",              price: 1 },
  "minecraft:diorite":           { name: "Diorite",           icon: "textures/blocks/stone_diorite",               price: 1 },
  "minecraft:granite":           { name: "Granite",           icon: "textures/blocks/stone_granite",               price: 1 },
  "minecraft:stone":             { name: "Stone",             icon: "textures/blocks/stone",                       price: 2 },
  "minecraft:tuff":              { name: "Tuff",              icon: "textures/blocks/tuff",                        price: 3 },
  "minecraft:coal":              { name: "Coal",              icon: "textures/items/coal",                         price: 6 },
  "minecraft:raw_copper":        { name: "Raw Copper",        icon: "textures/items/raw_copper",                   price: 9 },
  "minecraft:raw_iron":          { name: "Raw Iron",          icon: "textures/items/raw_iron",                     price: 25 },
  "minecraft:raw_iron_block":    { name: "Raw Iron Block",    icon: "textures/blocks/raw_iron_block",             price: 225 },
  "minecraft:lapis_lazuli":      { name: "Lapis Lazuli",      icon: "textures/blocks/lapis_ore",                   price: 13 },
  "minecraft:redstone":          { name: "Redstone",          icon: "textures/items/redstone_dust",                price: 40 },
  "minecraft:raw_gold":          { name: "Raw Gold",          icon: "textures/items/raw_gold",                     price: 325 },
  "minecraft:raw_gold_block":    { name: "Raw Gold Block",    icon: "textures/blocks/raw_gold_block",             price: 2925 },
  "minecraft:diamond":           { name: "Diamond",           icon: "textures/items/diamond",                      price: 1600 },
  "minecraft:emerald":           { name: "Emerald",           icon: "textures/items/emerald",                      price: 5300 },
  // Silk-touch ore blocks. Values are balanced against the average value of the normal drops.
  "minecraft:coal_ore":              { name: "Coal Ore",              icon: "textures/blocks/coal_ore",                  price: 9 },
  "minecraft:deepslate_coal_ore":    { name: "Deepslate Coal Ore",    icon: "textures/blocks/deepslate/deepslate_coal_ore", price: 9 },
  "minecraft:copper_ore":             { name: "Copper Ore",             icon: "textures/blocks/copper_ore",                 price: 32 },
  "minecraft:deepslate_copper_ore":   { name: "Deepslate Copper Ore",   icon: "textures/blocks/deepslate/deepslate_copper_ore", price: 32 },
  "minecraft:iron_ore":               { name: "Iron Ore",               icon: "textures/blocks/iron_ore",                   price: 40 },
  "minecraft:deepslate_iron_ore":     { name: "Deepslate Iron Ore",     icon: "textures/blocks/deepslate/deepslate_iron_ore", price: 40 },
  "minecraft:gold_ore":               { name: "Gold Ore",               icon: "textures/blocks/gold_ore",                   price: 500 },
  "minecraft:deepslate_gold_ore":     { name: "Deepslate Gold Ore",     icon: "textures/blocks/deepslate/deepslate_gold_ore", price: 500 },
  "minecraft:lapis_ore":              { name: "Lapis Ore",              icon: "textures/blocks/lapis_ore",                  price: 80 },
  "minecraft:deepslate_lapis_ore":    { name: "Deepslate Lapis Ore",    icon: "textures/blocks/deepslate/deepslate_lapis_ore", price: 80 },
  "minecraft:redstone_ore":           { name: "Redstone Ore",           icon: "textures/blocks/redstone_ore",               price: 200 },
  "minecraft:deepslate_redstone_ore": { name: "Deepslate Redstone Ore", icon: "textures/blocks/deepslate/deepslate_redstone_ore", price: 200 },
  "minecraft:diamond_ore":            { name: "Diamond Ore",            icon: "textures/blocks/diamond_ore",                price: 2400 },
  "minecraft:deepslate_diamond_ore":  { name: "Deepslate Diamond Ore",  icon: "textures/blocks/deepslate/deepslate_diamond_ore", price: 2400 },
  "minecraft:emerald_ore":            { name: "Emerald Ore",            icon: "textures/blocks/emerald_ore",                price: 8000 },
  "minecraft:deepslate_emerald_ore":  { name: "Deepslate Emerald Ore",  icon: "textures/blocks/deepslate/deepslate_emerald_ore", price: 8000 },
  // Smelted ingots sell for more than the raw ore
  "minecraft:copper_ingot":      { name: "Copper Ingot",      icon: "textures/items/copper_ingot",                 price: 12 },
  "minecraft:iron_ingot":        { name: "Iron Ingot",        icon: "textures/items/iron_ingot",                   price: 38 },
  "minecraft:gold_ingot":        { name: "Gold Ingot",        icon: "textures/items/gold_ingot",                   price: 488 },
  // Block forms (9x the item)
  "minecraft:raw_copper_block":  { name: "Raw Copper Block",  icon: "textures/blocks/raw_copper_block",            price: 81 },
  "minecraft:coal_block":        { name: "Coal Block",        icon: "textures/blocks/coal_block",                  price: 54 },
  "minecraft:copper_block":      { name: "Copper Block",      icon: "textures/blocks/copper_block",                price: 144 },
  "minecraft:iron_block":        { name: "Iron Block",        icon: "textures/blocks/iron_block",                  price: 432 },
  "minecraft:lapis_block":       { name: "Lapis Block",       icon: "textures/blocks/lapis_block",                 price: 117 },
  "minecraft:redstone_block":    { name: "Redstone Block",    icon: "textures/blocks/redstone_block",              price: 360 },
  "minecraft:gold_block":        { name: "Gold Block",        icon: "textures/blocks/gold_block",                  price: 5400 },
  "minecraft:diamond_block":     { name: "Diamond Block",     icon: "textures/blocks/diamond_block",               price: 14400 },
  "minecraft:emerald_block":     { name: "Emerald Block",     icon: "textures/blocks/emerald_block",               price: 47700 },
};

// ---- Builders ----
export const SUGGESTION_READER_TAG = "suggestionreader"; // can read and clear /suggestion messages
export const BUILDER_TAG = "builder"; // players with this tag (or the staff tag) can use /builderlist
export const BUILDER_LIST = [
  "Dungeons",
  "Mountain / hill border",
  "Make spawn / mines look nicer",
];
