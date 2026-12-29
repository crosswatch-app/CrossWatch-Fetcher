/* src/ui/popup.js */
/* CrossWatch Fetcher - Window of the extension */
/* Copyright (c) 2025-2026 CrossWatch / Cenodude (https://github.com/cenodude/CrossWatch) */
import {allowed, api, load, save} from "../browser.js";
import {cleanAddress, originOf} from "../crosswatch.js";
import {originsOf, SERVICES} from "../services.js";
import {createArt} from "./art.js";
import {patch} from "./patch.js";
import * as views from "./views.js";

const app = document.getElementById("app");
const tell = (type, extra = {}) => api.runtime.sendMessage({type, ...extra});
const RENEW = 15_000;
const ENTER = 700;
const DEPTH = {main:0, add:1, service:1, settings:1, setup:2, leave:2};
let view = {name:"main"}, suggested = "", query = "", shown = "";
const art = createArt(() => draw());

async function read() {
  const [server, pending, plan, status, link, setup, notice, connecting, live] = await Promise.all([
    load("server"), load("pending"), load("plan"), load("status", {}), load("link", {}), load("setup", null, "session"), load("notice", null, "session"), load("connecting", false, "session"), load("live", {}, "session")]);
  const access = {};
  for (const id of Object.keys(plan?.services || {})) access[id] = await allowed(originsOf(id));
  return {server, pending, plan:plan || {services:{}}, status, link, setup, notice, connecting, live, access};
}

function choose(state) {
  const {services} = state.plan;
  if (!state.server?.token) return {name:"main"};
  if (state.setup && view.name !== "setup") return {name:"setup", id:state.setup.service};
  if (view.name === "service" && !services[view.id]) return {name:"main"};
  if (view.name === "setup" && view.sent && !state.setup && services[view.id]) return {name:"main"};
  return view;
}

function render(state) {
  if (state.pending) return views.waiting(state);
  if (!state.server?.token) return views.connect(state, suggested);
  if (view.name === "add") return views.add(state, query);
  if (view.name === "setup") return views.setup(view.id, state);
  if (view.name === "service") return views.service(view.id, state, art);
  if (view.name === "settings") return views.settings(state);
  if (view.name === "leave") return views.leave();
  return Object.keys(state.plan.services).some(id => SERVICES[id]) ? views.main(state, art) : views.firstService(state, query);
}

async function draw() {
  const state = await read(), next = choose(state);
  if (next !== view) move(next);
  if (view.name === "setup" && state.setup) view.sent = true;
  patch(app, render(state));
  for (const element of app.querySelectorAll("[data-enter]")) setTimeout(() => element.removeAttribute("data-enter"), ENTER);
  const place = app.firstElementChild.dataset.key;
  if (shown && shown !== place) {
    scrollTo(0, 0);
    if (document.activeElement === document.body) app.querySelector("[name=search], [data-do=back]")?.focus({preventScroll:true});
  }
  shown = place;
}

function move(next) {
  app.dataset.way = DEPTH[next.name] < DEPTH[view.name] ? "back" : "on";
  if (next.name !== view.name) query = "";
  view = next;
}

function request(origins, intent) {
  save("intent", intent, "session");
  api.permissions.request({origins}).then(granted => granted ? tell("proceed") : save("intent", null, "session"), () => save("notice", "bad_address", "session"));
}

const go = next => { move(next); draw(); };
const open = url => api.tabs.create({url});
const actions = {
  back() {
    if (view.name === "setup") tell("closeSetup").then(() => go({name:"main"}));
    else go({name:view.name === "leave" ? "settings" : "main"});
  },
  add:() => go({name:"add"}),
  settings:() => go({name:"settings"}),
  leave:() => go({name:"leave"}),
  open:id => go({name:"service", id}),
  setup:id => go({name:"setup", id}),
  accept(id) {
    move({name:"setup", id});
    request(originsOf(id), {type:"setup", service:id});
  },
  access:id => request(originsOf(id), {type:"access"}),
  enable:() => tell("enable"),
  check:id => tell("check", {service:id}),
  off:id => tell("disable", {service:id}),
  visit:id => open(SERVICES[id].open),
  cancel:() => tell("cancel"),
  async approval() {
    const {server, id} = await load("pending");
    open(`${server}/fetcher/connect?id=${encodeURIComponent(id)}`);
  },
  home:async () => open((await load("server")).url),
  disconnect:() => tell("disconnect"),
  async report() {
    const data = await tell("report");
    if (!data) return;
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([`${JSON.stringify(data, null, 2)}\n`], {type:"application/json"}));
    link.download = `crosswatch-fetcher-report-${data.made_at.slice(0, 10)}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
  },
};

app.addEventListener("click", event => {
  const button = event.target.closest("[data-do]");
  if (button && !button.disabled) actions[button.dataset.do](button.dataset.id);
});
app.addEventListener("input", event => {
  if (event.target.name !== "search") return;
  query = event.target.value;
  draw();
});
app.addEventListener("submit", event => {
  event.preventDefault();
  const address = cleanAddress(new FormData(event.target).get("address"));
  if (!address) return save("notice", "bad_address", "session");
  request([originOf(address)], {type:"connect", address});
});
api.storage.onChanged.addListener(draw);
document.documentElement.lang = api.i18n.getUILanguage();
document.documentElement.classList.toggle("tab", innerWidth > 460);
save("still", matchMedia("(prefers-reduced-motion: reduce)").matches);

api.tabs.query({active:true, currentWindow:true}).then(async ([tab]) => {
  if (tab?.url && /^https?:/.test(tab.url) && /crosswatch/i.test(tab.title || "") && !/crosswatch\.app$|github\.com$/.test(new URL(tab.url).hostname)) suggested = cleanAddress(tab.url.split(/[?#]/)[0]);
}).catch(() => {}).then(async () => {
  await draw();
  const renew = async () => {
    if (document.hidden) return;
    draw();
    if ((await load("server"))?.token) tell("refresh").catch(() => {});
  };
  renew();
  setInterval(renew, RENEW);
});
