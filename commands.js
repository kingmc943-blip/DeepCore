import * as mc from "@minecraft/server";
import { openDuels } from "./duels.js";
import { openLeaderboard } from "./leaderboard.js";
import { openBuilderList } from "./builder.js";
import { openTeleport } from "./teleport.js";
import { openSettings } from "./settings.js";
import { openTutorial } from "./tutorial.js";
import { openSuggestion } from "./suggestions.js";

const COMMANDS = [
  { name: "duel", description: "Challenge another player to a duel", run: openDuels },
  { name: "leaderboard", description: "View the DeepCore leaderboards", run: openLeaderboard },
  { name: "builderlist", description: "Builders only: see what still needs building", run: openBuilderList },
  { name: "areatp", description: "Open the DeepCore area teleport menu", run: openTeleport },
  { name: "suggestion", description: "Send a suggestion to the staff", run: openSuggestion },
  { name: "tutorial", description: "Start or stop the DeepCore tutorial", run: openTutorial },
  { name: "settings", description: "Change your DeepCore settings (PvP, scoreboard)", run: openSettings },
];

const launch = (c, player) => c.run(player).catch((e) => console.warn(`[DeepCore] /${c.name} error: ${e}`));

// Real slash commands: /duel, /leaderboard, /builderlist (also typed as /deepcore:duel etc.)
mc.system.beforeEvents.startup?.subscribe((init) => {
  const reg = init.customCommandRegistry;
  if (!reg || !mc.CommandPermissionLevel) { console.warn("[DeepCore] custom commands are not available in this game version."); return; }
  for (const c of COMMANDS) {
    try {
      reg.registerCommand(
        { name: `deepcore:${c.name}`, description: c.description, permissionLevel: mc.CommandPermissionLevel.Any, cheatsRequired: false },
        (origin) => {
          const p = origin.sourceEntity;
          if (!p || p.typeId !== "minecraft:player") return { status: mc.CustomCommandStatus.Failure, message: "Only players can use this." };
          mc.system.run(() => launch(c, p));
          return { status: mc.CustomCommandStatus.Success };
        }
      );
    } catch (e) { console.warn(`[DeepCore] could not register /${c.name}: ${e}`); }
  }
});

// Backup that always works: /scriptevent deepcore:duel (or leaderboard / builderlist)
mc.system.afterEvents.scriptEventReceive.subscribe((ev) => {
  const p = ev.sourceEntity;
  if (!p || p.typeId !== "minecraft:player") return;
  const c = COMMANDS.find((x) => ev.id === `deepcore:${x.name}`);
  if (c) launch(c, p);
});
