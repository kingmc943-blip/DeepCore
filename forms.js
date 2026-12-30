import { system } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";

export const sleep = (t) => new Promise((r) => system.runTimeout(r, t));

// Shows a form, retrying while the player is busy (chat / inventory open).
// untilMs: keep retrying until this timestamp (otherwise ~10 seconds).
export async function show(player, form, untilMs = null) {
  let tries = 0;
  while (true) {
    const res = await form.show(player);
    if (res.canceled && res.cancelationReason === "UserBusy") {
      const keep = untilMs !== null ? Date.now() < untilMs : tries++ < 50;
      if (keep) { await sleep(10); continue; }
    }
    return res;
  }
}

// Word-wraps text (colour codes are kept across the new lines and don't count towards the width).
export function wrapText(text, limit, maxLines = 99) {
  const vis = (w) => w.replace(/§./g, "").length;
  const out = [];
  for (const line of String(text).split("\n")) {
    const words = line.split(" ");
    let cur = "", curLen = 0, active = "";
    for (const w of words) {
      const wl = vis(w);
      if (curLen > 0 && curLen + 1 + wl > limit) { out.push(cur); cur = active; curLen = 0; }
      cur += (curLen > 0 ? " " : "") + w;
      curLen += (curLen > 0 ? 1 : 0) + wl;
      for (const m of w.matchAll(/§(.)/g)) active = m[1] === "r" ? "" : active + "§" + m[1];
    }
    out.push(cur);
  }
  return out.slice(0, maxLines).join("\n");
}

// A normal ActionFormData whose title gets a marker so the resource pack draws it in the DeepCore style.
export function ListForm() {
  const form = new ActionFormData();
  const title = form.title.bind(form), button = form.button.bind(form), body = form.body.bind(form);
  form.title = (t) => title("sglist~" + t);
  form.body = (t) => body(wrapText(t, 36));
  form.button = (t, icon) => {
    const plain = String(t).replace(/§./g, "").trim().toLowerCase();
    const auto = /^back/.test(plain) ? "textures/items/deepcore_back_x"
      : /^(ok|okay|thanks|thank you|got it|continue|understood)\b/.test(plain) ? "textures/items/emerald"
      : /^close/.test(plain) ? "textures/blocks/barrier" : undefined;
    return button(wrapText(t, 27, 4), icon ?? auto);
  };
  return form;
}
