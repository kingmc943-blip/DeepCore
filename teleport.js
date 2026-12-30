import { ListForm, show } from "./forms.js";

export async function openTeleport(player) {
  const form = ListForm().title("§l§6DEEPCORE TELEPORTS").body("§7Choose where you want to go.")
    .button("§aSpawn\n§7Return to the main spawn", "textures/items/door_wood")
    .button("§bFree Build\n§7Build in the creative area", "textures/blocks/planks_oak")
    .button("§8Farm\n§7Coming in a future update", "textures/items/wheat")
    .button("§8Plots\n§7Coming in a future update", "textures/items/paper");
  let res; try { res = await show(player, form); } catch (e) { return; }
  if (res.canceled) return;
  try {
    if (res.selection === 0) { player.teleport({x:0,y:1,z:0},{dimension:player.dimension,facingLocation:{x:0,y:1,z:-50}}); player.sendMessage("§aTeleported to Spawn."); }
    else if (res.selection === 1) { player.teleport({x:50,y:0,z:300},{dimension:player.dimension,facingLocation:{x:50,y:0,z:350}}); player.sendMessage("§aTeleported to Free Build."); }
    else player.sendMessage("§eThis destination is coming in a future update.");
  } catch (e) { player.sendMessage("§cTeleport failed. Please try again."); }
}
