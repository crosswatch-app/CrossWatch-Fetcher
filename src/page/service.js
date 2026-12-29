/* src/page/service.js */
/* CrossWatch Fetcher - Live playback through a vendored service file */
/* Copyright (c) 2025-2026 CrossWatch / Cenodude (https://github.com/cenodude/CrossWatch) */
import {entryOf} from "../entries.js";
import {useHost} from "../uts/host.js";
import {getScrobbleParser} from "../uts/scrobble-parser.js";
import {ask, watch} from "./watch.js";

const number = value => Number.isFinite(value) && value >= 0 ? value : null;

export function start(service) {
  const parser = getScrobbleParser(service), values = {};
  useHost({
    request:request => ask({type:"request", service, request}),
    inject:(_, key, url, params) => ask({type:"inject", service, key, params}),
    load:async () => values,
    save:async next => { Object.assign(values, next); },
  });
  if (parser.onClick) document.addEventListener("click", parser.onClick, true);
  let address = "";
  watch(service, async say => {
    const pattern = parser.options.watchingUrlRegex, now = location.href;
    const left = address !== now && pattern && pattern.test(address);
    address = now;
    if (left) {
      parser.clearItem();
      return null;
    }
    const playback = await parser.parsePlayback();
    const item = playback && entryOf(parser.getItem());
    if (!item) {
      if (!pattern || pattern.test(now)) say(parser.step || "title not usable");
      parser.clearItem();
      return null;
    }
    return {key:item.id, paused:playback.isPaused, position:number(playback.currentTime), duration:number(playback.duration), progress:Math.min(100, playback.progress),
      item, profile:String(parser.api.session?.profileName || "")};
  });
}
