/* src/report.js */
/* CrossWatch Fetcher - Keeps what happened and the format of every answer for a report */
/* Copyright (c) 2025-2026 CrossWatch / Cenodude (https://github.com/cenodude/CrossWatch) */
import {formatOf, nameOf, shapeOf} from "./shape.js";

const STEPS = 200;
const FORMATS = 40;
const VARIANTS = 4;
const FRAMES = 4;

export function reasonOf(error) {
  if (!error) return "";
  if (typeof error.status === "number" && error.request) return `answer ${error.status}`;
  if (error instanceof SyntaxError) return "SyntaxError: the answer is not JSON";
  const native = error instanceof TypeError || error instanceof ReferenceError || error instanceof RangeError;
  const text = String(error.message || error.name || "").replace(/https?:\S+/g, "<address>").replace(/"[^"]*"/g, "<text>")
    .replace(/'([^']*)'/g, (_, name) => `'${nameOf(name)}'`).replace(/\d{3,}/g, "<number>");
  return `${error.name || "Error"}: ${native ? text : text.split(/: | \(|\/|</)[0]}`.slice(0, 160);
}

export const placeOf = error => [...String(error?.stack || "").matchAll(/^\s*at (?:async )?(?:new )?([\w.$#<>]+) \(|^([\w.$#/<>]+)@/gm)]
  .map(match => match[1] || match[2]).filter(name => !/^(Object|Array|Promise|JSON)\./.test(name)).slice(0, FRAMES).join(" < ");

export function endpointOf(url, method, body, words) {
  const {hostname, pathname, searchParams} = new URL(url);
  const known = new Set(words), path = pathname.split("/").map(part => !part || known.has(part) ? part : "*").join("/");
  let operation = searchParams.get("operationName");
  try { operation ||= typeof body === "string" ? JSON.parse(body).operationName : ""; } catch {}
  const names = [...new Set([...searchParams.keys()].map(nameOf))];
  return `${method} ${hostname}${path}${names.length ? `?${names.join("&")}` : ""}${operation ? ` ${nameOf(operation)}` : ""}`;
}

export function createReport({store, serviceOf, words = [], now = Date.now}) {
  const quietly = work => work.catch(() => {});
  const last = new Map();

  const note = (service, what, more = {}) => quietly(store.change("steps", rows => [...rows, {at:new Date(now()).toISOString(), service, what, ...more}].slice(-STEPS), []));

  const format = (service, name, value) => quietly(store.change("formats", all => {
    const rows = all[service] ||= {}, same = row => row.status === value.status && JSON.stringify(row.format) === JSON.stringify(value.format);
    const others = (rows[name] || []).filter(row => !same(row));
    delete rows[name];
    rows[name] = [...others, value].slice(-VARIANTS);
    for (const old of Object.keys(rows).slice(0, -FORMATS)) delete rows[old];
  }, {}));

  const requested = (service, row) => quietly(store.change("steps", rows => {
    const before = rows.at(-1);
    if (before?.what === "request" && before.request === row.request && before.status === row.status) {
      Object.assign(before, {times:(before.times || 1) + 1, until:new Date(now()).toISOString()});
      return rows;
    }
    return [...rows, {at:new Date(now()).toISOString(), service, what:"request", ...row}].slice(-STEPS);
  }, []));

  return {
    note,
    problem:(service, what, error) => note(service, what, {reason:reasonOf(error), place:placeOf(error)}),
    changed(service, what, more = {}) {
      const value = JSON.stringify([what, more]);
      if (last.get(service) === value) return Promise.resolve();
      last.set(service, value);
      return note(service, what, more);
    },
    result:(service, name, value) => format(service, name, {at:new Date(now()).toISOString(), format:value === null || value === undefined ? "nothing" : shapeOf(value)}),
    async fetch(url, options = {}) {
      const service = serviceOf(url), name = endpointOf(url, options.method || "GET", options.body, words), started = now();
      let answer, text;
      try {
        answer = await fetch(url, options);
        text = await answer.text();
      } catch (error) {
        await requested(service, {request:name, status:0, reason:error?.name || "Error"});
        throw error;
      }
      const target = answer.redirected && answer.url ? endpointOf(answer.url, "GET", null, words) : "";
      await requested(service, {request:name, status:answer.status, ms:now() - started, ...(target ? {redirected:target} : {})});
      await format(service, name, {at:new Date(now()).toISOString(), status:answer.status, format:formatOf(text)});
      return {status:answer.status, url:answer.url, text:async () => text};
    },
  };
}

const PRIVATE = /^(localhost|.*\.(local|lan|home|internal)|[^.]+)$/i;
export function addressKind(url) {
  if (!url) return null;
  const {protocol, hostname, port, pathname} = new URL(url);
  return `${protocol.slice(0, -1)}, ${/^[\d.]+$|^\[/.test(hostname) ? "IP address" : PRIVATE.test(hostname) ? "local name" : "domain"}${port ? ", own port" : ""}${pathname.length > 1 ? ", in a folder" : ""}`;
}

const when = moment => moment ? new Date(moment).toISOString() : null;

export function reportOf({version, browser, language, server, link, plan, status, formats, steps, services, access, now = Date.now()}) {
  const ids = [...new Set([...Object.keys(plan?.services || {}), ...Object.keys(formats)])].filter(id => services[id]);
  return {
    about:"CrossWatch Fetcher report. It holds formats and steps, but no titles, profile names, CrossWatch address, cookies or tokens.",
    made_at:when(now), extension:version, browser, language,
    crosswatch:{connected:!!server?.token, address:addressKind(server?.url), version:plan?.server || null, state:link.state || null},
    services:Object.fromEntries(ids.map(id => {
      const row = plan?.services?.[id], state = status[id] || {};
      return [id, {on:!!row, access:!!access[id], history:row?.history ? {mode:row.history.mode, checked_at:when((row.history.checked_at || 0) * 1000)} : null, live:!!row?.live,
        problem:state.problem || null, tried_at:when(state.tried_at), retry_at:when(state.retry_at), formats:formats[id] || {}}];
    })),
    steps,
  };
}
