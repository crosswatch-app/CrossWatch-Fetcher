/* store/images.mjs */
/* CrossWatch Fetcher - Makes the store images from the real window and made-up titles */
/* Copyright (c) 2025-2026 CrossWatch / Cenodude (https://github.com/cenodude/CrossWatch) */
import {mkdirSync, readFileSync, rmSync, writeFileSync} from "node:fs";
import {dirname, extname, join} from "node:path";
import {fileURLToPath} from "node:url";
import {chromium} from "playwright";
import {drawing} from "./art.mjs";

const folder = dirname(fileURLToPath(import.meta.url)), root = join(folder, ".."), dist = join(root, "dist/chrome"), out = join(folder, "images");
const SITE = "https://crosswatch.example.com", TYPES = {".html":"text/html", ".css":"text/css", ".js":"text/javascript", ".svg":"image/svg+xml", ".png":"image/png", ".woff2":"font/woff2"};
const now = Date.now(), hours = value => Math.round(now / 1000 - value * 3600);
const card = (id, title, art, watched, extra = {}) => ({service:"mubi", id, kind:"episode", title, art, watched_at:hours(watched), season:null, episode:null, episode_title:"", ...extra});
const recent = [
  card("2", "Harbor Lights", "harbor-lights", 20, {season:2, episode:5, episode_title:"Low Tide"}),
  card("3", "The Glass Orchard", "the-glass-orchard", 45, {kind:"movie", year:2024}),
  card("4", "Slow Weather", "slow-weather", 70, {season:1, episode:8, episode_title:"Drizzle"}),
  card("5", "Paper Kingdom", "paper-kingdom", 94, {kind:"movie", year:2022}),
];
const playing = card("1", "Northern Static", "northern-static", 0, {season:1, episode:3, episode_title:"Dead Air"});
const services = {netflix:{live:true, history:{checked_at:hours(.2)}}};
const linked = {server:{url:SITE, token:"made-up"}, plan:{services, shown:{recent, playing:[playing]}}};
const open = {4:{service:"mubi", key:"1", state:"playing", at:now, position:1120, duration:2760, progress:null, item:{id:"1", kind:"episode", title:"Dead Air", show_title:"Northern Static", season:1, number:3}}};

const SHOTS = [
  {name:"1-playing", title:"Your streaming history, in your own CrossWatch", text:"What you play shows live. What you watched is added with the time you watched it.", local:linked, session:{live:{open}}, until:".services"},
  {name:"2-connect", title:"Connects to the CrossWatch you run yourself", text:"Your history goes from your browser to your own server and nowhere else.", local:{}, session:{}},
  {name:"3-services", title:"You choose what is read", text:"Turn on only the services you use. Nothing is read until you agree.", local:linked, session:{}, press:"[data-do=add]"},
];

function stub({texts, local, session}) {
  const area = data => ({get:async key => key in data ? {[key]:data[key]} : {}, set:async values => { Object.assign(data, values); }, remove:async key => { delete data[key]; }});
  globalThis.chrome = {
    storage:{local:area(local), session:area(session), onChanged:{addListener() {}}},
    i18n:{getUILanguage:() => "en", getMessage:(key, values = []) => (texts[key] || "").replace(/\$(\d)/g, (_, index) => values[index - 1] ?? "")},
    runtime:{getManifest:() => ({version:"0.1.0"}), sendMessage:async () => null, getURL:path => path, onMessage:{addListener() {}}},
    permissions:{contains:async () => true, request:async () => false}, tabs:{query:async () => [], create:async () => {}},
  };
}

async function serve(route) {
  const url = new URL(route.request().url()), art = url.pathname.match(/\/art\/([\w-]+)$/);
  if (art) return route.fulfill({contentType:"image/svg+xml", body:drawing(art[1], url.searchParams.get("view"))});
  return route.fulfill({contentType:TYPES[extname(url.pathname)], body:readFileSync(join(dist, url.pathname))});
}

const font = readFileSync(join(root, "assets/fonts/geist-latin-wght-normal.woff2")).toString("base64"), logo = `data:image/svg+xml;base64,${readFileSync(join(root, "assets/logo.svg")).toString("base64")}`;
const base = `@font-face{font-family:Geist;font-weight:100 900;src:url(data:font/woff2;base64,${font})}*{box-sizing:border-box;margin:0}body{font-family:Geist;overflow:hidden}`;
const sheet = (shot, picture) => `<style>${base}
  body{width:1280px;height:800px;display:grid;grid-template-columns:1fr 470px;gap:76px;align-items:center;padding:0 96px;background:#0b0d14;color:#f4f5fa}
  header{display:flex;align-items:center;gap:14px;font-size:22px;font-weight:560;margin-bottom:44px}header img{width:44px}
  h1{font-size:54px;line-height:1.08;letter-spacing:-.03em;font-weight:640;text-wrap:balance}p{margin-top:24px;font-size:23px;line-height:1.45;color:#a9aec0;text-wrap:pretty}
  figure img{display:block;width:470px;max-height:752px;object-fit:cover;object-position:top;border-radius:20px;border:1px solid #2a2e3d;box-shadow:0 30px 70px rgb(0 0 0/.55)}
  </style><div><header><img src="${logo}" alt="">CrossWatch Fetcher</header><h1>${shot.title}</h1><p>${shot.text}</p></div><figure><img src="data:image/png;base64,${picture.toString("base64")}"></figure>`;
const tile = `<style>${base}body{width:440px;height:280px;display:grid;place-content:center;justify-items:center;gap:14px;background:#0b0d14;color:#f4f5fa;text-align:center}img{width:104px}h1{font-size:32px;letter-spacing:-.025em;font-weight:640}p{font-size:17px;color:#b4b9ca}</style><img src="${logo}"><h1>CrossWatch Fetcher</h1><p>Your streaming history, in your own CrossWatch</p>`;
const mark = `<style>*{margin:0}body{width:128px;height:128px;display:grid;place-items:center;background:transparent}img{width:100px}</style><img src="${logo}">`;

rmSync(out, {recursive:true, force:true});
mkdirSync(out, {recursive:true});
const browser = await chromium.launch();
const texts = JSON.parse(readFileSync(join(root, "locales/en.json"), "utf8"));
async function draw(name, html, width, height, extra = {}) {
  const page = await browser.newPage({viewport:{width, height}});
  await page.setContent(html, {waitUntil:"load"});
  await page.evaluate(() => document.fonts.ready);
  writeFileSync(join(out, `${name}.png`), await page.screenshot(extra));
  await page.close();
}
await Promise.all(SHOTS.map(async shot => {
  const context = await browser.newContext({viewport:{width:372, height:600}, deviceScaleFactor:3, colorScheme:"dark", reducedMotion:"reduce"}), page = await context.newPage();
  await context.route(`${SITE}/**`, serve);
  await page.addInitScript(stub, {texts, local:shot.local, session:shot.session});
  await page.goto(`${SITE}/popup.html`);
  await page.waitForSelector("#app > *");
  if (shot.press) await page.click(shot.press);
  await page.waitForTimeout(1500);
  const height = await page.evaluate(end => Math.min(600, Math.ceil(end ? document.querySelector(end).closest(".group").getBoundingClientRect().top : document.querySelector("main").getBoundingClientRect().height)), shot.until);
  await draw(shot.name, sheet(shot, await page.screenshot({clip:{x:0, y:0, width:372, height}})), 1280, 800);
  await context.close();
}));
await draw("promo-440x280", tile, 440, 280);
await draw("../../assets/icons/128", mark, 128, 128, {omitBackground:true});
await browser.close();
