/* src/entries.js */
/* CrossWatch Fetcher - Turns a title of a vendored service file into an entry for CrossWatch */
/* Copyright (c) 2025-2026 CrossWatch / Cenodude (https://github.com/cenodude/CrossWatch) */
const whole = value => Number.isInteger(Number(value)) && Number(value) > 0 ? Number(value) : null;

export function entryOf(item) {
  if (!item?.id || !item.title && item.type !== "episode") return null;
  if (item.type !== "episode") return {id:String(item.id), title_id:String(item.id), kind:"movie", title:item.title, year:whole(item.year)};
  const number = whole(item.number);
  return {id:String(item.id), title_id:String(item.show?.id || ""), kind:"episode", title:item.title || "", show_title:item.show?.title || "",
    season:number && Number.isInteger(item.season) ? item.season : null, number, year:whole(item.show?.year)};
}

export function historyEntryOf(item) {
  const entry = entryOf(item), at = Number(item?.watchedAt);
  return entry && at > 0 ? {...entry, started_at:Math.trunc(at * 1000), progress:Number.isFinite(item.progress) ? Math.min(100, Math.max(0, item.progress)) : null} : null;
}
