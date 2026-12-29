/* src/uts/history.js */
/* CrossWatch Fetcher - Reads the history of a service through its vendored file */
/* Copyright (c) 2025-2026 CrossWatch / Cenodude (https://github.com/cenodude/CrossWatch) */
import {historyEntryOf} from "../entries.js";
import {Problem} from "../gate.js";
import {createScrobbleItem} from "./item.js";
import {getServiceApi} from "./service-api.js";

const CURSOR = ["nextHistoryPage", "nextHistoryUrl", "nextToken", "pageCursor"];
const CHUNK = 20;
const EMPTY_PAGES = 3;
const REMEMBER = 300;
const starts = new Map();

const cursorOf = api => Object.fromEntries(CURSOR.filter(name => name in api).map(name => [name, api[name]]));

export function fresh(service) {
  const api = getServiceApi(service);
  if (!starts.has(service)) starts.set(service, {...cursorOf(api), session:api.session});
  api.reset();
  Object.assign(api, starts.get(service), {isActivated:false});
  return api;
}

export async function readProfile(service, check) {
  const api = fresh(service);
  let open = false;
  let cause;
  try { open = await api.checkLogin(); } catch (error) { cause = error; }
  check();
  if (!open) throw new Problem("login", cause);
  const name = String(api.session?.profileName || "").trim();
  return {id:name || "default", name};
}

async function convert(api, items, known, lookup) {
  const rows = await api.prepareHistoryItems(items);
  if (!lookup) return api.convertHistoryItems(rows);
  const out = [];
  for (const row of rows) {
    const id = String(api.getHistoryItemId(row) || "");
    let item = known[id] ? createScrobbleItem(known[id]) : null;
    if (item) await api.updateItemFromHistory(item, row);
    else {
      item = (await api.convertHistoryItems([row]))[0];
      if (item?.title) known[id] = item.save();
    }
    if (item) out.push(item);
  }
  return out;
}

export async function readService(ctx, service, about, plan) {
  const profile = await readProfile(service, ctx.check);
  if (profile.id !== ctx.profile.id) throw new Problem("profile");
  const api = getServiceApi(service), full = plan.mode === "full", since = Math.trunc((plan.until || 0) / 1000);
  const known = await ctx.load("known", {});
  const resume = full ? await ctx.load("resume", null) : null;
  let batch = 0, skipTo = "", empty = 0, count = 0;
  if (resume && plan.page > 0) {
    Object.assign(api, resume.cursor);
    ({batch, count} = resume);
    skipTo = resume.after;
  }
  for (;;) {
    const cursor = cursorOf(api);
    let rows;
    try { rows = await api.loadHistoryItems(); }
    catch (error) {
      ctx.check();
      throw error instanceof SyntaxError || error instanceof TypeError ? new Problem("changed", error) : new Problem("failed", error);
    }
    ctx.check();
    const ids = rows.map(row => String(api.getHistoryItemId(row) || ""));
    const from = skipTo ? ids.indexOf(skipTo) + 1 : 0;
    skipTo = "";
    const wanted = full ? rows.slice(from) : rows.filter(row => api.isNewHistoryItem(row, since, ""));
    empty = rows.length ? 0 : empty + 1;
    const end = about.single || api.hasReachedHistoryEnd || empty >= EMPTY_PAGES || (!full && wanted.length < rows.length);
    for (let at = 0; at === 0 || at < wanted.length; at += CHUNK) {
      const part = wanted.slice(at, at + CHUNK), last = end && at + CHUNK >= wanted.length;
      if (!part.length && !last) break;
      let items;
      try { items = part.length ? await convert(api, part, known, about.lookup) : []; }
      catch (error) {
        ctx.check();
        throw new Problem("changed", error);
      }
      ctx.check();
      count += part.length;
      const total = about.single || (api.hasReachedHistoryEnd && at + CHUNK >= wanted.length) ? Math.max(count, wanted.length) : null;
      await ctx.send("history", {page:batch, total, mode:plan.mode, done:last, items:items.map(historyEntryOf).filter(Boolean)});
      batch++;
      ctx.progress({step:"history", done:count, total});
      if (full) await ctx.save("resume", last ? null : {cursor, after:String(api.getHistoryItemId(part.at(-1)) || ""), batch, count});
      if (about.lookup) {
        const rowsKnown = Object.entries(known).sort((left, right) => (right[1].watchedAt || 0) - (left[1].watchedAt || 0)).slice(0, REMEMBER);
        await ctx.save("known", Object.fromEntries(rowsKnown));
      }
    }
    if (end) return;
  }
}
