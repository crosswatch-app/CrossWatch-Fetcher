/* src/page/watch.js */
/* CrossWatch Fetcher - Watches the player of a page and tells the background */
/* Copyright (c) 2025-2026 CrossWatch / Cenodude (https://github.com/cenodude/CrossWatch) */
import {reasonOf} from "../report.js";
import {createTracker} from "./tracker.js";

const EVERY = 1000;
const api = globalThis.browser ?? globalThis.chrome;

export const ask = message => api.runtime.sendMessage(message);

export function watch(service, read) {
  if (globalThis.crosswatchFetcher) return;
  globalThis.crosswatchFetcher = true;
  let busy = false, timer = 0, said = "";
  const end = () => {
    clearInterval(timer);
    globalThis.crosswatchFetcher = false;
  };
  const tracker = createTracker(message => {
    try { Promise.resolve(ask({type:"live", service, ...message})).catch(() => {}); }
    catch { end(); }
  });
  const say = (step, reason = "") => {
    if (said === step + reason) return;
    said = step + reason;
    try { Promise.resolve(ask({type:"note", service, step, reason})).catch(() => {}); }
    catch { end(); }
  };
  timer = setInterval(async () => {
    if (!api.runtime?.id) return end();
    if (busy) return;
    busy = true;
    try {
      const reading = await read(say);
      if (reading) say("player found");
      tracker.sample(reading);
    }
    catch (error) { say("player not read", reasonOf(error)); }
    finally { busy = false; }
  }, EVERY);
  addEventListener("pagehide", () => tracker.stop());
}
