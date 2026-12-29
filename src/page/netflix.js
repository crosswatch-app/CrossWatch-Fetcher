/* src/page/netflix.js */
/* CrossWatch Fetcher - Live playback on Netflix */
/* Copyright (c) 2025-2026 CrossWatch / Cenodude (https://github.com/cenodude/CrossWatch) */
import {watch} from "./watch.js";

const STALE = 5000;
let reading = null, at = 0;

addEventListener("message", event => {
  if (event.source !== window || !event.data || !("crosswatchFetcher" in event.data)) return;
  reading = event.data.crosswatchFetcher;
  at = Date.now();
});

const number = value => Number.isFinite(value) && value >= 0 ? value : null;

watch("netflix", say => {
  if (!/\/watch\//.test(location.pathname)) return null;
  if (!reading) {
    say("no player");
    return null;
  }
  if (Date.now() - at > STALE && !reading.paused && !document.hidden) return null;
  return {key:String(reading.key).slice(0, 40), paused:!!reading.paused, position:number(reading.position), duration:number(reading.duration), profile:String(reading.profile || "").slice(0, 120)};
});
