/* src/live.js */
/* CrossWatch Fetcher - Sends what is playing to CrossWatch */
/* Copyright (c) 2025-2026 CrossWatch / Cenodude (https://github.com/cenodude/CrossWatch) */
const SAME_WATCH = 30 * 60_000;
const BACK = 300;
const KEEP_ENDED = 20;
const OUTBOX = 200;
const MIN_PROGRESS = 3;
const LATE = 80_000;
export const isSameWatch = (ended, id, position, now) => ended.id === id && now - ended.at < SAME_WATCH && (position ?? 0) >= (ended.position ?? 0) - BACK;

export function createLive({store, server, enabled, lookup, now = Date.now}) {
  const queues = new Map();
  const share = playing => playing.progress ?? (playing.duration ? playing.position / playing.duration * 100 : null);

  async function deliver(body) {
    try { await server("live", body); }
    catch (error) {
      if (error.status || body.state !== "stopped" || (share(body) ?? 0) < MIN_PROGRESS) return;
      await store.change("outbox", rows => [...rows, body].slice(-OUTBOX), []);
    }
  }

  const bodyOf = (open, state) => ({service:open.service, profile:open.profile, ...open.item, started_at:open.started_at, state,
    position:open.position, duration:open.duration, progress:open.progress, at:open.at});

  async function finish(tab, open) {
    await store.change("live", rows => {
      delete rows.open[tab];
      rows.ended = [{service:open.service, id:open.item.id, started_at:open.started_at, at:open.at, position:open.position}, ...rows.ended.filter(row => row.id !== open.item.id)].slice(0, KEEP_ENDED);
    }, {open:{}, ended:[]}, "session");
    await deliver(bodyOf(open, "stopped"));
  }

  async function handle(tab, message) {
    const rows = await store.load("live", {open:{}, ended:[]}, "session");
    let open = rows.open[tab] || null;
    if (open && (open.service !== message.service || open.key !== message.key)) {
      await finish(tab, open);
      open = null;
    }
    const about = await enabled(message.service);
    if (!about || (message.profile && about.id !== "default" && message.profile !== about.id)) {
      if (open) await finish(tab, open);
      return;
    }
    if (!open) {
      if (message.state === "stopped") return;
      const item = message.item || await lookup(message.service, message.key);
      if (!item) return;
      const again = rows.ended.find(row => row.service === message.service && isSameWatch(row, item.id, message.position, now()));
      open = {service:message.service, key:message.key, profile:about, item, started_at:again ? again.started_at : now()};
    }
    Object.assign(open, {position:message.position, duration:message.duration, progress:message.progress ?? null, state:message.state, at:now()});
    if (message.state === "stopped") return finish(tab, open);
    await store.change("live", next => { next.open[tab] = open; }, {open:{}, ended:[]}, "session");
    await deliver(bodyOf(open, message.state));
  }

  const queued = (tab, work) => {
    const next = (queues.get(tab) || Promise.resolve()).then(work, work);
    queues.set(tab, next);
    next.catch(() => {}).finally(() => { if (queues.get(tab) === next) queues.delete(tab); });
    return next;
  };

  return {
    message:(tab, message) => queued(tab, () => handle(tab, message)),
    closed:tab => queued(tab, async () => {
      const open = (await store.load("live", {open:{}, ended:[]}, "session")).open[tab];
      if (!open) return;
      const passed = now() - open.at;
      if (open.state === "playing" && passed < LATE && open.position !== null) {
        open.position = Math.min(open.duration || Infinity, open.position + passed / 1000);
        if (open.duration) open.progress = null;
      }
      open.at = now();
      await finish(tab, open);
    }),
    async flush() {
      const rows = await store.load("outbox", []);
      for (const body of rows) {
        try { await server("live", body); }
        catch (error) { if (!error.status) return; }
        await store.change("outbox", left => left.filter(row => row.started_at !== body.started_at || row.id !== body.id), []);
      }
    },
  };
}
