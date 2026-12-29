/* src/runner.js */
/* CrossWatch Fetcher - Decides what to read, reads it, and keeps the state of every service */
/* Copyright (c) 2025-2026 CrossWatch / Cenodude (https://github.com/cenodude/CrossWatch) */
import {createGate, Problem} from "./gate.js";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const PAUSES = {refused:HOUR, changed:6 * HOUR, login:HOUR, profile:HOUR, failed:HOUR / 6};
export const pauseOf = (kind, strikes) => Math.min(23 * HOUR, (PAUSES[kind] || HOUR) * (kind === "refused" ? 2 ** Math.max(0, strikes - 1) : 1));

export function due(row, state, {now, every, about, hasTab}) {
  if (!row?.history) return false;
  const checked = (row.history.checked_at || 0) * 1000, asked = Math.max((row.history.asked_at || 0) * 1000, state.asked_at || 0);
  const wanted = asked > Math.max(checked, state.tried_at || 0);
  if ((state.retry_at || 0) > now && (state.problem === "refused" || !wanted)) return false;
  if (row.history.mode === "full" || wanted) return true;
  const wait = about.tab && !hasTab ? Math.max(every * 1000, DAY) : every * 1000;
  return now - checked >= wait;
}

export function createRunner({services, readers, store, server, allowed, hasTab, keepAlive, wait, now = Date.now, get, pace, failed = () => {}}) {
  let running = null;
  const stopped = new Set();
  const update = (service, work) => store.change("status", status => {
    status[service] = {...status[service], ...work(status[service] || {})};
  });

  async function readOne(service, row) {
    const about = services[service], profile = row.profile;
    const gate = createGate({pace, wait, now, get, before:async () => {
      if (stopped.has(service)) throw new Problem("stopped");
      await keepAlive();
    }});
    const ctx = {
      profile, request:gate.request, check:gate.check,
      send:(path, body) => server(path, {service, profile, ...body}),
      progress:reading => update(service, () => ({reading})),
      load:(name, fallback) => store.load(`${name}:${service}`, fallback),
      save:(name, value) => store.save(`${name}:${service}`, value),
    };
    await update(service, () => ({reading:{step:"history", done:null, total:null}}));
    try {
      await readers[service === "netflix" ? "netflix" : "service"](ctx, service, about, row.history);
      await update(service, () => ({reading:null, problem:"", retry_at:0, strikes:0, read_at:now()}));
    } catch (error) {
      if (!(error instanceof Problem)) {
        await update(service, () => ({reading:null}));
        throw error;
      }
      if (error.kind === "stopped") return update(service, () => ({reading:null}));
      failed(service, error);
      await update(service, before => {
        const strikes = error.kind === "refused" ? (before.strikes || 0) + 1 : 0;
        return {reading:null, problem:error.kind, strikes, tried_at:now(), retry_at:now() + pauseOf(error.kind, strikes)};
      });
      const state = (await store.load("status", {}))[service];
      await server("report", {service, problem:error.kind, retry_at:state.retry_at});
    }
  }

  async function loop(plan) {
    let read = false;
    for (const [service, row] of Object.entries(plan.services)) {
      if (!services[service]?.history || !await allowed(service)) continue;
      const state = (await store.load("status", {}))[service] || {};
      if (!due(row, state, {now:now(), every:plan.every, about:services[service], hasTab:await hasTab(service)})) continue;
      stopped.delete(service);
      read = true;
      try { await readOne(service, row); }
      catch (error) {
        if (!["service_off", "profile_changed", "unreadable_items"].includes(error.code)) throw error;
        if (error.code === "unreadable_items") await server("report", {service, problem:"changed", retry_at:now() + pauseOf("changed", 1)});
        await update(service, () => error.code === "service_off" ? {problem:""} : {tried_at:now(), problem:error.code === "profile_changed" ? "profile" : "changed", retry_at:now() + pauseOf("changed", 1)});
      }
    }
    return read;
  }

  return {
    busy:() => !!running,
    run(plan) {
      running ||= loop(plan).finally(() => { running = null; });
      return running;
    },
    stop(service) { stopped.add(service); },
    allow(service) { stopped.delete(service); },
  };
}
