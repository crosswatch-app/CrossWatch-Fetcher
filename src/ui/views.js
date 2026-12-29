/* src/ui/views.js */
/* CrossWatch Fetcher - What the window shows */
/* Copyright (c) 2025-2026 CrossWatch / Cenodude (https://github.com/cenodude/CrossWatch) */
import {api, t, VERSION} from "../browser.js";
import {SERVICES} from "../services.js";
import {count, number, playingNow, problemText, readingText, shareOf} from "../state.js";
import {icon, serviceIcon} from "./icons.js";

const language = api.i18n.getUILanguage();
const esc = value => String(value ?? "").replace(/[&<>"']/g, char => `&#${char.charCodeAt(0)};`);
const T = (key, ...values) => esc(t(key, ...values));
const NOTES = {unreachable:"noteUnreachable", not_crosswatch:"noteNotCrossWatch", update_needed:"noteUpdate", denied:"noteDenied", expired:"noteExpired", bad_address:"noteAddress", too_many_requests:"noteBusy"};
const RECHECK = new Set(["login", "profile", "changed", "failed"]);
const RECENT = 4;

function ago(seconds, style = "short") {
  const minutes = Math.max(0, Math.round((Date.now() / 1000 - seconds) / 60)), format = new Intl.RelativeTimeFormat(language, {numeric:"auto", style});
  if (minutes < 60) return format.format(-minutes, "minute");
  if (minutes < 24 * 60) return format.format(-Math.round(minutes / 60), "hour");
  const days = Math.round(minutes / 1440);
  return days < 60 ? format.format(-days, "day") : days < 730 ? format.format(-Math.round(days / 30.4), "month") : format.format(-Math.round(days / 365), "year");
}
const label = id => esc(SERVICES[id].label);
const beta = id => SERVICES[id].tested ? "" : `<span class="tag">Beta</span>`;
const bar = share => `<progress ${share === null ? "" : `value="${share.toFixed(3)}" max="1"`}></progress>`;
const note = (key, ...values) => `<p class="note" role="alert">${T(key, ...values)}</p>`;
const view = (key, body) => `<div class="view" data-key="${key}">${body}</div>`;
const panel = (key, body) => `<section class="panel" data-key="${key}">${body}</section>`;
const back = title => `<header class="sub"><button type="button" class="round" data-do="back" aria-label="${T("back")}">${icon("back")}</button><h1>${title}</h1></header>`;
const report = () => `<button type="button" class="link" data-do="report">${T("saveReport")}</button>`;
const logo = `<span class="end"><img src="logo.svg" alt=""></span>`;
const bridge = (from, state) => `<div class="bridge" data-state="${state}" aria-hidden="true"><span class="end">${from}</span><span class="wire"><i></i><i></i><i></i><b>${icon("done", 14)}</b></span>${logo}</div>`;
const steps = now => `<ol class="steps">${["stepAddress", "stepApprove", "stepService"].map((key, index) => `<li data-state="${index < now ? "done" : index === now ? "now" : "next"}"${index === now ? ` aria-current="step"` : ""}><span>${T(key)}</span></li>`).join("")}</ol>`;
const flow = (step, state, body) => view("flow", `${steps(step)}${bridge(`<span class="plate">${icon("browser", 26)}</span>`, state)}${body}`);

export function line(id, state) {
  const status = state.status[id] || {}, row = state.plan.services[id];
  if (!state.access[id]) return {text:T("noAccess"), warn:true};
  if (status.reading) return {text:esc(readingText(status.reading)), share:shareOf(status.reading)};
  if (status.problem) return {text:esc(problemText(id, status)), warn:true};
  if (!row.history) return {text:T("liveOnly")};
  return row.history.checked_at ? {text:T("checked", ago(row.history.checked_at, "long")), short:esc(ago(row.history.checked_at))} : {text:T("startsSoon")};
}

const picture = (address, blank) => address ? `<img src="${address}" alt="">` : blank;
const poster = (card, art, extra = "") => `<span class="poster" style="${colours(card.service)}">${picture(art(card.art), `<span class="blank">${icon("film", 24)}</span>`)}${extra}</span>`;
const colours = id => serviceIcon(id).match(/style="([^"]*)"/)[1];

function hero(card, art, playing) {
  const place = [number(card), esc(card.episode_title)].filter(Boolean).join(" · ");
  const eyebrow = playing ? `<span>${T(card.paused ? "paused" : "playing")}</span>${card.paused ? "" : `<span class="beat" aria-hidden="true"><i></i><i></i><i></i></span>`}` : `<span>${T("recent")}</span>`;
  return `<div class="scene" style="${colours(card.service)}">${picture(art(card.art, "backdrop"), "")}</div><div class="feature">${poster(card, art)}<div class="about"><p class="eyebrow">${serviceIcon(card.service)}${eyebrow}</p>
    <h2>${esc(card.title)}</h2>${place ? `<p class="place">${place}</p>` : ""}${playing ? card.share === null ? "" : `${bar(card.share)}${card.left === null ? "" : `<p class="left">${T("minutesLeft", count(card.left))}</p>`}` : `<p class="left">${esc(ago(card.watched_at, "long"))}</p>`}</div></div>`;
}

const strip = (cards, art, badges) => `<div class="strip">${cards.map(card => `<figure title="${esc([card.title, number(card), card.episode_title, ago(card.watched_at, "long")].filter(Boolean).join(" · "))}">${poster(card, art, badges ? serviceIcon(card.service) : "")}<figcaption><strong>${esc(card.title)}</strong><span>${number(card) || esc(card.year || "")}</span></figcaption></figure>`).join("")}</div>`;

function serviceCards(ids, state) {
  const rows = ids.map(id => ({id, now:line(id, state)})), wide = rows.filter(row => row.now.warn || row.now.share !== undefined), small = rows.filter(row => !wide.includes(row));
  return [...wide, ...small].map((row, index, all) => serviceCard(row, index < wide.length || small.length % 2 && index === all.length - 1)).join("");
}

function serviceCard({id, now}, wide) {
  const busy = now.share !== undefined;
  return `<button type="button" class="service${wide ? " wide" : ""}" data-do="open" data-id="${id}" data-key="${id}" title="${now.text}">${serviceIcon(id)}<span class="name"><strong>${label(id)}</strong><span${now.warn ? ` class="warn"` : ""}>${!wide && now.short || now.text}</span>${busy ? bar(now.share) : ""}</span>${wide ? icon("next", 16) : ""}</button>`;
}

export function connect(state, suggested) {
  const problem = state.notice ? NOTES[state.notice] || "noteUnreachable" : state.link.state === "removed" ? "noteRemoved" : "";
  return flow(0, state.connecting ? "busy" : problem ? "stop" : "idle", panel("connect", `<h1>${T("connectTitle")}</h1><p>${T("connectText")}</p>
    <form data-form="connect"><label><span>${T("address")}</span><input name="address" type="text" inputmode="url" autocomplete="off" spellcheck="false" placeholder="https://crosswatch.example.com" value="${esc(suggested || state.server?.url || "")}"></label>
    ${problem && !state.connecting ? note(problem) : ""}<button class="primary"${state.connecting ? " disabled" : ""}>${T("connect")}</button></form>${report()}`));
}

export const waiting = state => flow(1, "busy", panel("waiting", `<h1>${T("approveTitle")}</h1><p>${T("approveText")}</p>
  <div class="pair"><button type="button" data-do="cancel">${T("cancel")}</button><button type="button" class="primary" data-do="approval">${T("openAgain")}</button></div><p class="foot">${T("codeText", "\u0001").replace("\u0001", `<strong class="code">${esc(state.pending.code)}</strong>`)}</p>${report()}`));

function picker(state, query) {
  const on = state.plan?.services || {}, wanted = query.trim().toLocaleLowerCase(language);
  const ids = Object.keys(SERVICES).filter(id => !on[id] && SERVICES[id].label.toLocaleLowerCase(language).includes(wanted));
  const group = (title, rows) => rows.length ? `<section class="group" data-key="${title}"><h2>${T(title)}</h2><div class="tiles">${rows.map(id => `<button type="button" class="tile" data-do="setup" data-id="${id}">${serviceIcon(id)}<span>${label(id)}</span></button>`).join("")}</div></section>` : "";
  const tested = ids.filter(id => SERVICES[id].tested);
  return `<div class="search">${icon("search", 18)}<input name="search" type="text" autocomplete="off" spellcheck="false" placeholder="${T("search")}" aria-label="${T("search")}"></div>
    ${tested.map(id => `<button type="button" class="service first" data-do="setup" data-id="${id}">${serviceIcon(id)}<span class="name"><strong>${label(id)}</strong><span>${T("historyAndLive")}</span></span><span class="tag">${T("groupTested")}</span>${icon("next", 16)}</button>`).join("")}
    ${group("groupBoth", ids.filter(id => !SERVICES[id].tested && SERVICES[id].history))}${group("groupLive", ids.filter(id => !SERVICES[id].history))}${ids.length ? "" : `<p class="empty">${T("noMatch")}</p>`}<p class="foot">${T("notAffiliated")}</p>`;
}

export const firstService = (state, query) => flow(2, "done", panel("first", `<h1>${T("chooseFirst")}</h1>${picker(state, query)}`));
export const add = (state, query) => view("add", `${back(T("addService"))}${picker(state, query)}`);

export function main(state, art) {
  const {plan} = state, ids = Object.keys(plan.services).filter(id => SERVICES[id]), now = playingNow(state.live, plan.shown);
  const recent = (plan.shown?.recent || []).filter(card => SERVICES[card.service]), first = now || recent[0], rest = recent.filter(card => card !== first).slice(0, RECENT);
  const problem = state.link.state === "update" ? "noteUpdate" : state.link.state === "unreachable" ? "noteUnreachable" : "";
  return view("main", `<div class="stage${first ? " filled" : ""}"><header class="top"><img src="logo.svg" alt="" width="30" height="30"><div><h1>CrossWatch Fetcher</h1><span>${esc(state.server.url.replace(/^https?:\/\//, ""))}</span></div>
      <button type="button" class="round" data-do="home" aria-label="${T("openCrossWatch")}" title="${T("openCrossWatch")}">${icon("open", 18)}</button><button type="button" class="round" data-do="settings" aria-label="${T("settings")}" title="${T("settings")}">${icon("more", 18)}</button></header>
      ${first ? hero(first, art, !!now) : ""}</div>
    ${problem ? note(problem) : ""}
    ${rest.length ? `<section class="group"><h2>${T(now ? "recent" : "before")}</h2>${strip(rest, art, ids.length > 1)}</section>` : ""}
    <section class="group"><header><h2>${T("services")}</h2><button type="button" class="link" data-do="add">${icon("add", 15)}${T("addService")}</button></header><div class="services">${serviceCards(ids, state)}</div></section>`);
}

export function setup(id, state) {
  const about = SERVICES[id], name = about.label, step = state.setup?.service === id ? state.setup : null;
  const show = (wire, key, body) => view(`setup-${id}`, `${back(`${label(id)}${beta(id)}`)}${bridge(serviceIcon(id), wire)}${panel(key, body)}`);
  const again = `<button type="button" data-do="accept" data-id="${id}">${T("checkAgain")}</button>`;
  if (!step) return show("idle", "warning", `<h1>${T("warningTitle")}</h1><p class="note">${T(id === "netflix" ? "warningNetflix" : "warningOther", name)}</p>
    <p>${T(!about.history ? "whatLive" : about.live ? "whatBoth" : "whatHistory")}</p><p>${T("dataText", name)}</p>${about.tested ? "" : `<p>${T("betaText")}</p>`}<button type="button" class="primary" data-do="accept" data-id="${id}">${T("accept")}</button>`);
  if (step.state === "checking") return show("busy", "checking", `<h1>${T("checking", name)}</h1>`);
  if (step.state === "confirm") return show("idle", "confirm", `${!about.history ? `<p>${T("whatLive")}</p>` : step.profile.name ? `<h1>${T("profileTitle")}</h1><div class="person" style="${colours(id)}"><span aria-hidden="true">${esc([...step.profile.name][0].toLocaleUpperCase(language))}</span><strong class="profile">${esc(step.profile.name)}</strong></div><p>${T("profileText", name)}</p>` : `<p>${T("profileUnknown", name)}</p>`}
    ${step.error ? note("noteUnreachable") : ""}<button type="button" class="primary" data-do="enable">${T("turnOn")}</button>${about.history ? again : ""}`);
  return show("stop", step.state, `<h1>${T(step.state === "login" ? "loginTitle" : "failedTitle", name)}</h1><p>${T(step.state === "login" ? "loginText" : "failedText", name)}</p>
    <button type="button" class="primary" data-do="visit" data-id="${id}">${T("openService", name)}</button>${again}${report()}`);
}

export function service(id, state, art) {
  const about = SERVICES[id], row = state.plan.services[id], now = line(id, state), status = state.status[id] || {};
  const facts = [["factProfile", row.history && row.profile?.name ? esc(row.profile.name) : ""], ["factHistory", row.history ? "" : T("factNone")], ["factLive", T(row.live ? "factLiveOn" : "factNone")]].filter(fact => fact[1]);
  const action = !state.access[id] ? ["access", T("allowAccess")] : status.problem === "login" ? ["visit", T("openService", about.label)] : status.problem === "profile" ? ["accept", T("chooseProfile")] : null;
  const recent = (state.plan.shown?.recent || []).filter(card => card.service === id).slice(0, RECENT), check = row.history && (!now.warn || state.access[id] && RECHECK.has(status.problem));
  return view(`service-${id}`, `${back("")}<section class="head">${serviceIcon(id)}<h1>${label(id)}${beta(id)}</h1><p${now.warn ? ` class="warn"` : ""}>${now.text}</p>${now.share === undefined ? "" : bar(now.share)}</section>
    ${action ? `<button type="button" class="primary" data-do="${action[0]}" data-id="${id}">${action[1]}</button>` : ""}
    <dl>${facts.map(([key, value]) => `<div><dt>${T(key)}</dt><dd>${value}</dd></div>`).join("")}</dl>${recent.length ? `<section class="group"><h2>${T("recent")}</h2>${strip(recent, art, false)}</section>` : ""}
    <div class="pair">${check ? `<button type="button" data-do="check" data-id="${id}"${status.reading ? " disabled" : ""}>${T("checkNow")}</button>` : ""}<button type="button" class="quiet" data-do="off" data-id="${id}">${T("turnOff")}</button></div>${now.warn ? report() : ""}`);
}

export const settings = state => view("settings", `${back(T("settings"))}<dl><div><dt>${T("stepAddress")}</dt><dd>${esc(state.server.url.replace(/^https?:\/\//, ""))}</dd></div><div><dt>${T("version")}</dt><dd>${esc(VERSION)}</dd></div></dl>
  <div class="menu"><button type="button" data-do="home">${icon("open", 18)}<span>${T("openCrossWatch")}</span></button><button type="button" data-do="report">${icon("save", 18)}<span>${T("saveReport")}</span></button><button type="button" data-do="leave">${icon("leave", 18)}<span>${T("disconnect")}</span></button></div><p class="foot">${T("notAffiliated")}</p>`);

export const leave = () => view("leave", `${back(T("disconnect"))}${bridge(`<span class="plate">${icon("browser", 26)}</span>`, "stop")}<p class="centre">${T("disconnectText")}</p><button type="button" class="danger" data-do="disconnect">${T("disconnect")}</button>`);
