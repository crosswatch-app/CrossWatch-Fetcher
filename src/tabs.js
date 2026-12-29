/* src/tabs.js */
/* CrossWatch Fetcher - Page scripts and tabs of the streaming services */
/* Copyright (c) 2025-2026 CrossWatch / Cenodude (https://github.com/cenodude/CrossWatch) */
import {allowed, api, load, save} from "./browser.js";
import {originOf} from "./crosswatch.js";
import {originsOf, SERVICES} from "./services.js";
import {Shared} from "./uts/shared.js";

let noted = () => {};
export const onResult = work => { noted = work; };

const OPEN_LIMIT = 60_000;
const filesOf = service => service === "netflix" ? [{id:"netflix", js:["page/netflix.js"]}, {id:"netflix-player", js:["page/netflix-player.js"], world:"MAIN"}] : [{id:service, js:[`page/${service}.js`]}];

export async function syncScripts(services) {
  const wanted = new Map();
  for (const service of services) {
    if (SERVICES[service]?.live && await allowed(originsOf(service))) filesOf(service).forEach(file => wanted.set(file.id, {...file, service}));
  }
  const known = new Set((await api.scripting.getRegisteredContentScripts()).map(row => row.id));
  const gone = [...known].filter(id => !wanted.has(id)), fresh = [...wanted.values()].filter(row => !known.has(row.id));
  if (gone.length) await api.scripting.unregisterContentScripts({ids:gone});
  if (fresh.length) {
    await api.scripting.registerContentScripts(fresh.map(({service, ...row}) => ({...row, matches:SERVICES[service].pages, runAt:"document_idle", persistAcrossSessions:true})));
    await injectOpen(fresh);
  }
}

export const forgetConnectPage = () => api.scripting.unregisterContentScripts({ids:["connect"]}).catch(() => {});
export async function markConnectPage(server) {
  await forgetConnectPage();
  await api.scripting.registerContentScripts([{id:"connect", js:["page/connect.js"], matches:[originOf(server).replace(/\*$/, "*fetcher/connect*")], runAt:"document_start", persistAcrossSessions:false}]);
}

export async function injectOpen(rows) {
  for (const {service, js, world} of rows) {
    for (const tab of await api.tabs.query({url:SERVICES[service].pages})) {
      await api.scripting.executeScript({target:{tabId:tab.id}, files:js, ...(world ? {world} : {})}).catch(() => {});
    }
  }
}

export async function injectAgain() {
  const known = new Set((await api.scripting.getRegisteredContentScripts()).map(row => row.id));
  await injectOpen(Object.keys(SERVICES).flatMap(service => filesOf(service).map(file => ({...file, service}))).filter(row => known.has(row.id)));
}

export const openTab = async service => (await api.tabs.query({url:`${new URL(SERVICES[service].open).origin}/*`}))[0] || null;

export async function runInTab(target, service, key, params = {}) {
  const work = Shared.functionsToInject[`${service}-${key}`];
  if (!work) return null;
  const answer = await api.scripting.executeScript({target, func:work, args:[params], world:"MAIN"}).catch(() => null);
  const value = answer?.[0]?.result ?? null;
  noted(service, key, value);
  return value;
}

export async function runInPage(service, key, url, params) {
  const origin = new URL(url).origin;
  const open = (await api.tabs.query({url:`${origin}/*`})).find(tab => tab.status === "complete" && !tab.discarded && !tab.incognito);
  if (open) {
    const value = await runInTab({tabId:open.id}, service, key, params);
    if (value) return value;
  }
  const tab = await api.tabs.create({url, active:false});
  try {
    const until = Date.now() + OPEN_LIMIT;
    while (Date.now() < until) {
      await new Promise(done => setTimeout(done, 500));
      const now = await api.tabs.get(tab.id).catch(() => null);
      if (!now) return null;
      if (now.status === "complete") return await runInTab({tabId:tab.id}, service, key, params);
    }
    return null;
  } finally { await api.tabs.remove(tab.id).catch(() => {}); }
}

export const sessionValues = () => load("sessions", {}, "session");
export const saveSessionValues = async values => save("sessions", {...await sessionValues(), ...values}, "session");
export async function forgetSession(service) {
  const values = await sessionValues();
  delete values[service];
  await save("sessions", values, "session");
}
