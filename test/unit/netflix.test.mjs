/* test/unit/netflix.test.mjs */
/* CrossWatch Fetcher - Netflix reading, pace and refusals */
/* Copyright (c) 2025-2026 CrossWatch / Cenodude (https://github.com/cenodude/CrossWatch) */
import assert from "node:assert/strict";
import test from "node:test";
import {createGate, Problem} from "../../src/gate.js";
import {detailsOf, historyEntry, netflixItem, readNetflix, sessionOf} from "../../src/netflix.js";
import {details, history} from "../fixtures/library.mjs";

const NOW = 1_800_000_000_000;
const page = (id = "GUID1", name = "Sam \\x26 Co") => `<script>netflix.reactContext = JSON.parse('x');{"userInfo":{"data":{"name":"${name}","userGuid":"${id}","authURL":"1\\x3D"}}}</script>`;

function account({viewed = history(NOW), profile = () => "GUID1", answer = null} = {}) {
  const calls = [];
  const get = async (url, options) => {
    calls.push({url, ...options});
    const reply = (status, body) => ({status, url, text:async () => typeof body === "string" ? body : JSON.stringify(body)});
    const special = answer?.(url, calls.length);
    if (special) return reply(...special);
    if (url.endsWith("/settings/viewed/")) return reply(200, page(profile(calls.length)));
    if (url.includes("/metadata?")) return reply(200, details(Number(new URL(url).searchParams.get("movieid")), viewed) || {});
    const [, , number, size] = JSON.parse(new URL(url).searchParams.get("callPath"));
    return reply(200, {jsonGraph:{aui:{viewingActivity:{value:{page:number, vhSize:viewed.length, viewedItems:viewed.slice(number * size, (number + 1) * size)}}}}});
  };
  return {calls, get, viewed};
}

function context(source, wants = () => ({})) {
  const sent = [], gate = createGate({pace:0, get:source.get});
  return {sent, ctx:{profile:{id:"GUID1"}, request:gate.request, check:gate.check, progress() {}, send:async (path, body) => {
    sent.push({path, ...body});
    return path === "history" && body.done ? {wants:wants(sent)} : {};
  }}};
}
const titlesOf = sent => {
  const wants = {};
  for (const batch of sent) for (const item of batch.items || []) (wants[item.title_id] ||= []).push(item.id);
  return wants;
};

test("reads the open profile from the page", () => {
  assert.deepEqual(sessionOf(page()), {id:"GUID1", name:"Sam & Co"});
  assert.equal(sessionOf("<html>Sign in</html>"), null);
});

test("keeps the start time and the service's own ids", () => {
  assert.deepEqual(historyEntry({movieID:5, date:NOW, title:"Show: Season 1: \"Pilot\"", episodeTitle:"Pilot", series:9, seasonDescriptor:"Season 1"}),
    {id:"5", title_id:"9", kind:"episode", title:"Pilot", show_title:"Show", season_label:"Season 1", started_at:NOW});
  assert.equal(historyEntry({movieID:5}), null);
});

test("reads everything once, then the details of every title", async () => {
  const source = account(), {sent, ctx} = context(source, titlesOf);
  await readNetflix(ctx, {mode:"full", page:0, until:0});
  const batches = sent.filter(row => row.path === "history"), titles = sent.filter(row => row.path === "details").flatMap(row => row.titles);
  assert.deepEqual(batches.map(row => [row.page, row.done]), [[0, false], [1, false], [2, true]]);
  assert.equal(batches.flatMap(row => row.items).length, source.viewed.length);
  assert.equal(titles.length, 13);
  assert.equal(titles.find(row => row.id === "80300001").state, "extra");
  assert.ok(titles.find(row => row.id === "80100001").videos.every(video => video.saved_at > 0 && video.number > 0));
});

test("continues at the page where it stopped", async () => {
  const source = account(), {sent, ctx} = context(source);
  await readNetflix(ctx, {mode:"full", page:2, until:0});
  assert.deepEqual(sent.map(row => row.page), [2]);
});

test("a later check stops at what is already known", async () => {
  const source = account(), {sent, ctx} = context(source);
  await readNetflix(ctx, {mode:"recent", page:0, until:NOW - 7 * 86_400_000});
  assert.deepEqual(sent.map(row => [row.page, row.done]), [[0, true]]);
  assert.equal(source.calls.length, 3);
});

test("sends nothing when the profile changed during the reading", async () => {
  const source = account({profile:call => call > 1 ? "GUID2" : "GUID1"}), {sent, ctx} = context(source);
  await assert.rejects(readNetflix(ctx, {mode:"full", page:0, until:0}), {kind:"profile"});
  assert.equal(sent.length, 0);
});

test("stops at the first refusal and sends no more requests", async () => {
  const source = account({answer:(url, call) => call >= 3 ? [429, "slow down"] : null}), {sent, ctx} = context(source);
  await assert.rejects(readNetflix(ctx, {mode:"full", page:0, until:0}), {kind:"refused"});
  assert.equal(source.calls.length, 3);
  assert.equal(sent.length, 0);
});

test("says so when an answer has another shape", async () => {
  const source = account({answer:url => url.includes("viewingActivity") ? [200, {jsonGraph:{}}] : null}), {ctx} = context(source);
  await assert.rejects(readNetflix(ctx, {mode:"full", page:0, until:0}), {kind:"changed"});
  assert.throws(() => detailsOf({video:{id:1, type:"show", title:"A"}}), {kind:"changed"});
});

test("hidden episode numbers are not sent", () => {
  const found = detailsOf({video:{id:1, type:"show", title:"A", hiddenEpisodeNumbers:true, seasons:[{seq:1, episodes:[{id:2, seq:4, title:"B", runtime:10}]}]}});
  assert.deepEqual([found.seasons, found.videos[0].number, found.videos[0].season], [[], null, null]);
});

test("waits between requests", async () => {
  let clock = 0;
  const waits = [], gate = createGate({now:() => clock, wait:async ms => { waits.push(ms); clock += ms; }, get:async url => ({status:200, url, text:async () => ""})});
  await Promise.all([1, 2, 3].map(() => gate.request({url:"https://x.test/"})));
  assert.deepEqual(waits, [3000, 3000]);
});

test("a sign-in answer counts only when nothing works after it", async () => {
  const answers = [401, 200, 401], gate = createGate({pace:0, get:async url => ({status:answers.shift(), url, text:async () => ""})});
  await gate.request({url:"https://x.test/"});
  assert.throws(gate.check, {kind:"login"});
  await gate.request({url:"https://x.test/"});
  gate.check();
  await gate.request({url:"https://x.test/"});
  assert.throws(gate.check, Problem);
});

test("finds the title that is playing", async () => {
  const source = account(), ask = createGate({pace:0, get:source.get}).request;
  const episode = await netflixItem(ask, "8010000121");
  assert.deepEqual([episode.kind, episode.title_id, episode.show_title, episode.season, episode.number], ["episode", "80100001", "Northern Static", 2, 2]);
  assert.equal((await netflixItem(ask, "80200001")).kind, "movie");
  assert.equal(await netflixItem(ask, "80300001"), null);
});
