import { ActionFormData } from "@minecraft/server-ui";
import { show, ListForm } from "./forms.js";
import { STAFF_TAG, BUILDER_TAG, BUILDER_LIST } from "./config.js";

export async function openBuilderList(player) {
  if (!player.hasTag(BUILDER_TAG) && !player.hasTag(STAFF_TAG)) {
    return player.sendMessage("§cOnly builders can use this command.");
  }
  const body = BUILDER_LIST.length
    ? BUILDER_LIST.map((t, i) => `§e${i + 1}. §f${t}`).join("\n")
    : "§7Nothing on the list right now.";
  const form = ListForm().title("§l§bBUILDER LIST").body(`§7Things that still need building:\n\n${body}`).button("§lClose");
  await show(player, form);
}
