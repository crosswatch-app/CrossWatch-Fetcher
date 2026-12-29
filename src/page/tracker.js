/* src/page/tracker.js */
/* CrossWatch Fetcher - Turns player readings into start, pause and stop */
/* Copyright (c) 2025-2026 CrossWatch / Cenodude (https://github.com/cenodude/CrossWatch) */
const HEARTBEAT = 60_000;
const PAUSED_HEARTBEAT = 300_000;
const PAUSED_END = 3_600_000;
const JUMP = 30;

export function createTracker(emit) {
  let current = null;
  const put = (state, now) => {
    Object.assign(current, {state, sent:now, sentPosition:current.position});
    emit({key:current.key, state, position:current.position, duration:current.duration, progress:current.progress, item:current.item, profile:current.profile});
  };
  const stop = now => {
    if (current?.state && current.state !== "stopped") put("stopped", now);
    current = null;
  };
  return {
    sample(reading, now = Date.now()) {
      if (!reading) return stop(now);
      if (current && current.key !== reading.key) stop(now);
      if (!current) {
        if (reading.paused) return;
        current = {key:reading.key, state:"", sent:0, sentPosition:null, pausedAt:0};
      }
      Object.assign(current, {position:reading.position ?? null, duration:reading.duration ?? null, progress:reading.progress ?? null, item:reading.item ?? null, profile:reading.profile ?? null});
      const state = reading.paused ? "paused" : "playing", passed = now - current.sent;
      if (state === "playing") current.pausedAt = 0;
      else current.pausedAt ||= now;
      if (current.state === "stopped" && state === "paused") return;
      if (state === "paused" && now - current.pausedAt >= PAUSED_END) return put("stopped", now);
      const expected = current.sentPosition === null ? null : current.sentPosition + (state === "playing" ? passed / 1000 : 0);
      const jumped = expected !== null && current.position !== null && Math.abs(current.position - expected) > JUMP;
      if (state !== current.state || jumped || passed >= (state === "playing" ? HEARTBEAT : PAUSED_HEARTBEAT)) put(state, now);
    },
    stop:(now = Date.now()) => stop(now),
  };
}
