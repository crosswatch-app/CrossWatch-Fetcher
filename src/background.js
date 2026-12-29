/* src/background.js */
/* CrossWatch Fetcher - Connection, reading and live playback */
/* Copyright (c) 2025-2026 CrossWatch / Cenodude (https://github.com/cenodude/CrossWatch) */
import "@/vendored";
import {allowed, api, change, load, save, VERSION} from "./browser.js";
import {callCrossWatch, cleanAddress, CrossWatchError, olderThan} from "./crosswatch.js";
import {createGate, Problem} from "./gate.js";
import {createLive} from "./live.js";
import {netflixItem, readNetflix, readSession} from "./netflix.js";
import {addressKind, createReport, reportOf} from "./report.js";
import {createRunner} from "./runner.js";
import {belongsTo, originsOf, SERVICES} from "./services.js";
import {forgetConnectPage, forgetSession, injectAgain, markConnectPage, onResult, openTab, runInPage, runInTab, saveSessionValues, sessionValues, syncScripts} from "./tabs.js";
import {createToolbar} from "./toolbar.js";
import {readProfile, readService} from "./uts/history.js";
import {useHost} from "./uts/host.js";
import {Shared} from "./uts/shared.js";
import {CrunchyrollApi} from "@/crunchyroll/CrunchyrollApi";
import words from "@/words";

const PLAN_MINUTES = 5;
const ASK_MINUTES = 1;
const POLL = 2000;
const TITLES = 10;
const store = {load, save, change};
const gates = new Map();
const page = () => api.runtime.getURL("popup.html");
const serviceOf = url => Object.keys(SERVICES).find(id => belongsTo(id, url)) || "";
const report = createReport({store, serviceOf, words});
const direct = async ({url, method = "GET", headers, body}) => {
  const answer = await report.fetch(url, {method, headers, body, credentials:"include", signal:AbortSignal.timeout(30_000)});
  return {status:answer.status, url:answer.url, text:await answer.text()};
};
const quietly = work => work.catch(() => {});

async function server(path, body = {}) {
  const link = await load("server");
  if (!link?.token) throw new CrossWatchError("not_connected", 401);
  try {
    const answer = await callCrossWatch(link.url, path, {token:link.token, body});
    if (path === "history") await report.note(body.service, "sent to CrossWatch", {entries:body.items.length, page:body.page, last:body.done});
    if (path === "live") await report.changed(body.service, "live", {state:body.state, result:answer.live, kind:body.kind, numbered:body.number != null, length:body.duration != null});
    return answer;
  } catch (error) {
    await report.changed(body.service || "", "CrossWatch refused", {call:path, reason:error.code || "", status:error.status || 0});
    throw error;
  }
}

const running = () => [...gates.keys()].at(-1) || "";
Shared.errors.error = Shared.errors.log = Shared.errors.warning = (_, error) => { report.problem(running(), "service file", error); };
onResult((service, key, value) => report.result(service, `page script: ${key}`, value));

useHost({
  async request(details) {
    const service = [...gates.keys()].find(id => belongsTo(id, details.url));
    return service ? gates.get(service).request(details) : {status:0, text:""};
  },
  inject:(service, key, url, params) => url ? runInPage(service, key, url, params) : null,
  load:sessionValues,
  save:saveSessionValues,
});

async function crunchyrollDevice() {
  const device = await load("device") || crypto.randomUUID();
  await save("device", device);
  Object.assign(CrunchyrollApi, {DEVICE_ID:device, DEVICE_NAME:"CrossWatch Fetcher"});
}

async function withGate(service, gate, work) {
  gates.set(service, gate);
  try {
    await forgetSession(service);
    if (service === "crunchyroll") await crunchyrollDevice();
    return await work();
  } finally { gates.delete(service); }
}

const runner = createRunner({
  services:SERVICES, store, server,
  readers:{
    netflix:(ctx, _, __, plan) => readNetflix(ctx, plan),
    service:(ctx, service, about, plan) => withGate(service, ctx, () => readService(ctx, service, about, plan)),
  },
  allowed:service => allowed(originsOf(service)),
  hasTab:async service => !!await openTab(service),
  keepAlive:() => api.alarms.create("continue", {delayInMinutes:1}),
  get:report.fetch,
  failed:(service, error) => report.problem(service, `reading stopped: ${error.kind}`, error.cause || error),
});

const live = createLive({
  store, server,
  async enabled(service) {
    const row = (await load("plan"))?.services[service];
    return row?.live ? row.profile || {id:"default", name:""} : null;
  },
  async lookup(service, id) {
    if (service !== "netflix") return null;
    const titles = await load("titles", {}, "session");
    if (titles[id]) return titles[id];
    const item = await quietly(netflixItem(direct, id));
    if (item) await save("titles", Object.fromEntries([[id, item], ...Object.entries(titles)].slice(0, TITLES)), "session");
    return item || null;
  },
});

const toolbar = createToolbar({load, reading:() => runner.busy()});

async function trouble(error) {
  if (error instanceof CrossWatchError) {
    if (error.code === "invalid_token") {
      const link = await load("server");
      if (link) await save("server", {url:link.url});
      await save("plan", null);
      await syncScripts([]);
    }
    if (error.code !== "not_connected") await save("link", {state:{invalid_token:"removed", update_needed:"update"}[error.code] || "unreachable", at:Date.now()});
  }
}

async function refresh() {
  const plan = await server("plan"), before = (await load("plan"))?.services || {};
  for (const id of Object.keys(SERVICES)) plan.services[id] ? runner.allow(id) : runner.stop(id);
  await save("plan", plan);
  await save("link", {state:olderThan(VERSION, plan.min_version) ? "update" : "ok", at:Date.now()});
  await syncScripts(Object.keys(plan.services));
  for (const id of Object.keys(before)) if (!plan.services[id]) await forgetService(id);
  return plan;
}

async function forgetService(id) {
  await change("status", status => { delete status[id]; });
  await Promise.all([save(`resume:${id}`, null), save(`known:${id}`, null)]);
}

async function tick() {
  if (!(await load("server"))?.token) return;
  try {
    const plan = await refresh();
    if (olderThan(VERSION, plan.min_version)) return;
    await live.flush();
    if (await runner.run(plan)) await refresh();
  } catch (error) { await trouble(error); }
  finally {
    if (!runner.busy()) await api.alarms.clear("continue");
    await toolbar.paint();
  }
}

async function ask() {
  if (runner.busy() || !(await load("server"))?.token) return;
  const answer = await server("asked").catch(() => null);
  if (!answer?.asked_at || answer.asked_at <= await load("asked", 0)) return;
  await save("asked", answer.asked_at);
  await tick();
}

let polling = false;
async function poll() {
  if (polling) return;
  polling = true;
  try {
    for (;;) {
      const pending = await load("pending");
      if (!pending) return;
      if (pending.until < Date.now()) return await stopConnecting();
      let answer;
      try { answer = await callCrossWatch(pending.server, "connect/poll", {body:{id:pending.id, secret:pending.secret}}); }
      catch (error) { answer = {state:error.status === 404 || error.status === 403 ? "expired" : "waiting"}; }
      if (answer.state !== "waiting") await report.note("", `connect ${answer.state}`);
      if (answer.state === "approved") {
        await save("server", {url:pending.server, token:answer.token, instance:answer.instance});
        await save("pending", null);
        await quietly(refresh().catch(trouble));
        const tab = pending.tab && await api.tabs.get(pending.tab).catch(() => null);
        if (tab) await api.tabs.update(tab.id, {url:page()});
        return;
      }
      if (answer.state !== "waiting") {
        await stopConnecting();
        await save("notice", answer.state === "denied" ? "denied" : "expired", "session");
        return;
      }
      await api.alarms.create("connect", {delayInMinutes:0.5});
      await new Promise(done => setTimeout(done, POLL));
    }
  } finally { polling = false; }
}

async function stopConnecting() {
  await save("pending", null);
  await forgetConnectPage();
}

async function connect(address) {
  await Promise.all([save("notice", null, "session"), save("connecting", true, "session")]);
  try {
    const url = cleanAddress(address);
    await report.note("", "connect", {address:addressKind(url)});
    const hello = await callCrossWatch(url, "hello");
    if (hello.app !== "crosswatch") throw new CrossWatchError("not_crosswatch");
    if (olderThan(VERSION, hello.min_version)) throw new CrossWatchError("update_needed");
    const {os} = await api.runtime.getPlatformInfo();
    const name = `${api.runtime.getURL("").startsWith("moz") ? "Firefox" : /Edg\//.test(navigator.userAgent) ? "Edge" : "Chrome"} · ${{win:"Windows", mac:"macOS", linux:"Linux", android:"Android", cros:"ChromeOS"}[os] || os}`;
    const start = await callCrossWatch(url, "connect/start", {body:{name, version:VERSION}});
    const pending = {server:url, id:start.id, secret:start.secret, code:start.code, until:Date.now() + start.expires_in * 1000};
    await save("pending", pending);
    await quietly(markConnectPage(url));
    const tab = await api.tabs.create({url:`${url}/fetcher/connect?id=${encodeURIComponent(start.id)}`});
    await save("pending", {...pending, tab:tab.id});
    poll();
  } catch (error) {
    await report.note("", "connect failed", {reason:error.code || error.name || "", status:error.status || 0});
    await save("notice", error.code || "unreachable", "session");
  } finally { await save("connecting", null, "session"); }
}

async function setup(service) {
  const about = SERVICES[service];
  await save("setup", {service, state:"checking"}, "session");
  let next;
  try {
    let profile = {id:"default", name:""};
    if (service === "netflix") {
      profile = await readSession(direct);
      if (!profile) throw new Problem("login");
    } else if (about.history) {
      const gate = createGate({pace:0, get:report.fetch});
      profile = await withGate(service, gate, () => readProfile(service, gate.check));
    }
    next = {service, state:"confirm", profile};
    await report.note(service, "profile found", {named:!!profile.name});
  } catch (error) {
    await report.problem(service, `profile not found: ${error.kind || "failed"}`, error.cause || error);
    next = {service, state:error.kind === "login" ? "login" : "failed"};
  }
  if ((await load("setup", null, "session"))?.service === service) await save("setup", next, "session");
}

async function enable() {
  const current = await load("setup", null, "session");
  if (current?.state !== "confirm") return;
  try {
    await server("service", {service:current.service, enabled:true, accepted:true, profile:current.profile});
    await forgetService(current.service);
    await save("setup", null, "session");
    tick();
  } catch (error) {
    await trouble(error);
    await save("setup", {...current, error:true}, "session");
  }
}

async function disable(service) {
  runner.stop(service);
  await server("service", {service, enabled:false});
  await quietly(refresh().catch(trouble));
  const origins = originsOf(service);
  await quietly(api.permissions.remove({origins}));
}

async function check(service) {
  await change("status", status => { status[service] = {...status[service], asked_at:Date.now()}; });
  tick();
}

async function disconnect() {
  await quietly(server("disconnect"));
  for (const id of Object.keys(SERVICES)) runner.stop(id);
  await syncScripts([]);
  await api.storage.local.clear();
  await api.storage.session.clear();
  const {origins = []} = await api.permissions.getAll();
  if (origins.length) await quietly(api.permissions.remove({origins}));
}

async function saveReport() {
  const plan = await load("plan"), formats = await load("formats", {}), access = {};
  for (const id of Object.keys(SERVICES)) access[id] = await allowed(originsOf(id));
  const agent = navigator.userAgent.match(/(Firefox|Edg|OPR|Chrome)\/[\d]+/g) || [], {os, arch} = await api.runtime.getPlatformInfo();
  return reportOf({version:VERSION, browser:`${(agent.at(-1) || "").replace("/", " ")}, ${os} ${arch}`, language:api.i18n.getUILanguage(), server:await load("server"), link:await load("link", {}), plan,
    status:await load("status", {}), formats, steps:await load("steps", []), services:SERVICES, access});
}

async function proceed() {
  let intent = null;
  await change("intent", value => {
    intent = value?.type ? value : null;
    return null;
  }, {}, "session");
  if (intent?.type === "connect") await connect(intent.address);
  if (intent?.type === "setup") await setup(intent.service);
  if (intent?.type === "access") tick();
}

const fromUi = {
  proceed, enable, disconnect,
  report:saveReport,
  refresh:() => refresh().catch(trouble),
  disable:message => disable(message.service).catch(trouble),
  check:message => check(message.service),
  cancel:stopConnecting,
  closeSetup:() => save("setup", null, "session"),
};
const PAGE_STEPS = new Set(["no player", "no progress", "no title id", "title not found", "title not usable", "player found", "player not read"]);
const fromPage = {
  note:message => PAGE_STEPS.has(message.step) ? report.changed(message.service, message.step, message.reason ? {reason:String(message.reason).slice(0, 160)} : {}) : null,
  live:(message, sender) => live.message(sender.tab.id, message),
  request:message => belongsTo(message.service, message.request?.url) ? direct(message.request).catch(() => ({status:0, text:""})) : {status:0, text:""},
  inject:(message, sender) => runInTab({tabId:sender.tab.id, frameIds:[sender.frameId || 0]}, message.service, message.key, message.params),
};

async function ownRequest(message, sender) {
  const pending = await load("pending");
  return !!pending && new URL(sender.url).searchParams.get("id") === pending.id;
}

api.storage.local.setAccessLevel?.({accessLevel:"TRUSTED_CONTEXTS"}).catch(() => {});
api.runtime.onMessage.addListener((message, sender, answer) => {
  const ui = sender.id === api.runtime.id && sender.url?.startsWith(api.runtime.getURL(""));
  const known = !ui && sender.id === api.runtime.id && sender.tab && !sender.tab.incognito && belongsTo(message?.service, sender.url);
  const work = ui && Object.hasOwn(fromUi, message?.type) ? fromUi[message.type] : known && Object.hasOwn(fromPage, message.type) ? fromPage[message.type] : message?.type === "own" && sender.id === api.runtime.id ? ownRequest : null;
  if (!work) return false;
  Promise.resolve().then(() => work(message, sender)).then(value => answer(value ?? null), () => answer(null));
  return true;
});
api.alarms.onAlarm.addListener(alarm => ({connect:poll, asked:ask}[alarm.name] || tick)());
api.storage.onChanged.addListener(changes => { if (["status", "live", "link", "plan"].some(key => key in changes)) toolbar.paint(); });
api.tabs.onRemoved.addListener(tab => { quietly(live.closed(tab)); });
api.permissions.onAdded.addListener(() => { proceed(); });
api.permissions.onRemoved.addListener(async () => { await quietly(syncScripts(Object.keys((await load("plan"))?.services || {}))); });
api.runtime.onStartup.addListener(() => { start(); });
api.runtime.onInstalled.addListener(async ({reason}) => {
  await start();
  if (reason === "update") await quietly(injectAgain());
});

async function start() {
  await Promise.all([api.alarms.create("plan", {periodInMinutes:PLAN_MINUTES}), api.alarms.create("asked", {periodInMinutes:ASK_MINUTES})]);
  await tick();
}
