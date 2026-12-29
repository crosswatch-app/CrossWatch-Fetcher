/* test/unit/services.test.mjs */
/* CrossWatch Fetcher - Beta services through their vendored files */
/* Copyright (c) 2025-2026 CrossWatch / Cenodude (https://github.com/cenodude/CrossWatch) */
import assert from "node:assert/strict";
import {mkdtempSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import test, {before} from "node:test";
import {build} from "esbuild";
import {bundling} from "../../build.mjs";
import {createGate} from "../../src/gate.js";
import {SERVICES} from "../../src/services.js";

let lib;
const NOW = 1_800_000_000, DAY = 86400, iso = seconds => new Date(seconds * 1000).toISOString();
globalThis.chrome = {i18n:{getUILanguage:() => "en-US"}, runtime:{getManifest:() => ({version:"0.0.0"})}};

before(async () => {
  const file = join(mkdtempSync(join(tmpdir(), "fetcher-services-")), "lib.mjs");
  await build({stdin:{resolveDir:process.cwd(), contents:'import "@/vendored"; export * from "./src/uts/history.js"; export {useHost} from "./src/uts/host.js"; export {getServiceApi} from "./src/uts/service-api.js"; export {Shared} from "./src/uts/shared.js";'},
    outfile:file, bundle:true, format:"esm", platform:"node", target:"node22", tsconfigRaw:{compilerOptions:{useDefineForClassFields:false}}, plugins:[bundling]});
  lib = await import(pathToFileURL(file));
});

function run(service, answers, {profile, plan = {mode:"full", page:0, until:0}, saved = {}, stopAfter = Infinity} = {}) {
  const calls = [], sent = [];
  const gate = createGate({pace:0, get:async (url, options) => {
    calls.push(url);
    if (calls.length > stopAfter) return {status:429, url, text:async () => ""};
    const [status, body] = answers(url, options) || [404, "{}"];
    return {status, url, text:async () => typeof body === "string" ? body : JSON.stringify(body)};
  }});
  lib.useHost({request:gate.request, inject:async () => null, load:async () => ({}), save:async () => {}});
  const ctx = {profile:{id:profile}, request:gate.request, check:gate.check, progress() {}, load:async (key, fallback) => structuredClone(saved[key] ?? fallback),
    save:async (key, value) => { saved[key] = structuredClone(value); }, send:async (path, body) => { sent.push(structuredClone(body)); return {}; }};
  return {calls, sent, saved, done:lib.readService(ctx, service, SERVICES[service], plan)};
}

test("every service in the list has its vendored file and page scripts", () => {
  for (const id of Object.keys(SERVICES)) if (id !== "netflix") assert.ok(lib.getServiceApi(id), id);
  for (const key of ["hbo-max-session", "crave-session", "adn-session", "nrk-auth", "tv2-play-session"]) assert.equal(typeof lib.Shared.functionsToInject[key], "function", key);
});

const crunchyroll = (count, name = "sam") => url => {
  if (url.includes("/auth/v1/token")) return [200, {access_token:"a", account_id:"acc", expires_in:300}];
  if (url.includes("/me/profile")) return [200, {username:name}];
  const page = Number(new URL(url).searchParams.get("page")), pages = Math.ceil(count / 20);
  return [200, {next_page:page < pages ? `/content/v1/watch-history/acc?page=${page + 1}&page_size=20` : "", items:Array.from({length:Math.min(20, count - (page - 1) * 20)}, (_, index) => {
    const at = (page - 1) * 20 + index;
    return {id:`v${at}`, date_played:iso(NOW - at * DAY), fully_watched:at !== 1, playhead:300000, panel:{title:`Ep ${at}`, episode_metadata:{series_id:"s1", series_title:"Show", series_slug_title:"show", season_title:"Show",
      season_slug_title:"show-season-2", season_number:5, episode:String(at + 1), episode_number:at + 1, sequence_number:at + 1, episode_air_date:"2020-01-01", duration_ms:1200000}}};
  })}];
};

test("reads all pages and keeps ids, numbers and progress", async () => {
  const reading = run("crunchyroll", crunchyroll(45), {profile:"sam"});
  await reading.done;
  const items = reading.sent.flatMap(row => row.items);
  assert.equal(items.length, 45);
  assert.deepEqual(items[1], {id:"v1", title_id:"s1", kind:"episode", title:"Ep 1", show_title:"Show", season:2, number:2, year:null, started_at:(NOW - DAY) * 1000, progress:25});
  assert.deepEqual(reading.sent.map(row => row.done), [false, false, true]);
});

test("another profile is not read", async () => {
  const reading = run("crunchyroll", crunchyroll(5, "kim"), {profile:"sam"});
  await assert.rejects(reading.done, {kind:"profile"});
  assert.equal(reading.sent.length, 0);
});

test("goes on after a refusal where it stopped", async () => {
  const saved = {}, first = run("crunchyroll", crunchyroll(45), {profile:"sam", saved, stopAfter:5});
  await assert.rejects(first.done, {kind:"refused"});
  assert.equal(first.sent.length, 1);
  const second = run("crunchyroll", crunchyroll(45), {profile:"sam", saved, plan:{mode:"full", page:1, until:0}});
  await second.done;
  const ids = [...first.sent, ...second.sent].flatMap(row => row.items).map(item => item.id);
  assert.equal(new Set(ids).size, 45);
  assert.equal(ids.length, 45);
  assert.deepEqual([second.sent.at(-1).done, second.sent[0].page, saved.resume], [true, 1, null]);
});

test("a later check reads only what is new", async () => {
  const reading = run("crunchyroll", crunchyroll(45), {profile:"sam", plan:{mode:"recent", page:0, until:(NOW - 7 * DAY) * 1000}});
  await reading.done;
  assert.deepEqual(reading.sent.map(row => [row.items.length, row.done]), [[7, true]]);
});

test("a signed-out or changed service is named as such", async () => {
  await assert.rejects(run("crunchyroll", () => [401, "{}"], {profile:"sam"}).done, {kind:"login"});
  const changed = url => url.includes("watch-history") ? [200, {rows:[]}] : crunchyroll(5)(url);
  await assert.rejects(run("crunchyroll", changed, {profile:"sam"}).done, {kind:"changed"});
});

const prime = (progress = {}) => url => {
  if (url.includes("GetAppStartupConfig")) return [200, {customerConfig:{homeRegion:"EU"}, territoryConfig:{defaultVideoWebsite:"https://www.primevideo.com"}}];
  if (url.includes("getProfiles")) return [200, {profiles:[{id:"1", name:"Sam", isSelected:true}]}];
  if (url.includes("getWatchHistory")) return [200, {widgets:[{widgetType:"watch-history", content:{content:{titles:[{titles:[{gti:"m1", time:NOW * 1000, children:[]}, {gti:"gone", time:(NOW - 9) * 1000, children:[]}]}]}}}]}];
  if (url.includes("enrichItemMetadata")) return [200, {enrichments:{m1:{progress:{percentage:progress.m1 ?? 40}}}}];
  if (url.includes("asin=m1")) return [200, {catalogMetadata:{catalog:{id:"m1", entityType:"Movie", title:"Heat"}}}];
  return [404, "{}"];
};

test("a title is looked up once and its progress stays fresh", async () => {
  const saved = {}, first = run("amazon-prime", prime(), {profile:"Sam", saved});
  await first.done;
  assert.deepEqual(first.sent.flatMap(row => row.items).map(item => [item.id, item.progress]), [["m1", 40]]);
  const second = run("amazon-prime", prime({m1:95}), {profile:"Sam", saved, plan:{mode:"recent", page:0, until:0}});
  await second.done;
  assert.deepEqual(second.sent.flatMap(row => row.items).map(item => [item.title, item.progress]), [["Heat", 95]]);
  assert.ok(!second.calls.some(url => url.includes("asin=m1")));
});
