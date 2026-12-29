/* test/unit/report.test.mjs */
/* CrossWatch Fetcher - The report shows formats and steps, never contents */
/* Copyright (c) 2025-2026 CrossWatch / Cenodude (https://github.com/cenodude/CrossWatch) */
import assert from "node:assert/strict";
import test from "node:test";
import {addressKind, createReport, endpointOf, placeOf, reasonOf, reportOf} from "../../src/report.js";
import {formatOf, shapeOf} from "../../src/shape.js";

const memory = () => {
  const data = {};
  return {data, load:async (key, fallback = null) => structuredClone(data[key] ?? fallback),
    async change(key, work, fallback = {}) { const value = structuredClone(data[key] ?? fallback), result = await work(value); data[key] = result === undefined ? value : result; }};
};

test("describes fields, optional fields and kinds of values, not the values", () => {
  const rows = [{id:"80100001", __typename:"Episode", title:"Dark", watchedAt:"2026-12-01T20:00:00Z", progress:0.96, season:1, at:1764619200000, link:"https://x.test/Dark"},
    {id:"80100002", __typename:"Movie", title:"Heat", watchedAt:null, progress:1, at:1764619200000, link:"https://x.test/Heat"}];
  assert.deepEqual(shapeOf({profile:{name:"Sam"}, rows}), {profile:{name:"text"}, rows:[{id:"digits as text", __typename:'"Episode" | "Movie"', title:"text", watchedAt:"date and time as text | null",
    progress:"number | number with decimals", "season?":"number", at:"time in milliseconds", link:"address"}]});
  assert.deepEqual(shapeOf({empty:[], list:[1, 2], mixed:[{a:1}, "x"]}), {empty:[], list:["number"], mixed:[{either:["text", {a:"number"}]}]});
});

test("names that can say something about a person are left out", () => {
  const byTitle = Object.fromEntries(["Dark", "Heat", "Ted", "Up", "Lost"].map(name => [name, {seen:true}]));
  assert.deepEqual(shapeOf({byTitle}), {byTitle:{"<name>":{seen:"yes/no"}}});
  assert.deepEqual(shapeOf({"80100001":{a:1}, "80100002":{b:1}, "sam@example.com x":1}), {"<id>":{either:["number", {"a?":"number", "b?":"number"}]}});
});

test("describes a page and an answer that is not JSON", () => {
  assert.deepEqual(formatOf('<!doctype html><title>Dark</title><script id="__NEXT_DATA__"></script><script>window.netflix = {}; window.netflix.reactContext = {name:"Sam"}</script>'),
    {page:"HTML", scripts:["__NEXT_DATA__"], values:["netflix", "netflix.reactContext"]});
  assert.equal(formatOf("Dark is not here"), "text that is not JSON");
  assert.equal(formatOf(""), "empty answer");
});

test("an address keeps only the parts that are in our own code", () => {
  const words = ["api", "titles"];
  assert.equal(endpointOf("https://api.x.test/api/dark/titles/80100001?movieid=5&q=Dark", "GET", null, words), "GET api.x.test/api/*/titles/*?movieid&q");
  assert.equal(endpointOf("https://api.x.test/api", "POST", JSON.stringify({operationName:"WatchHistory", variables:{name:"Sam"}}), words), "POST api.x.test/api WatchHistory");
  assert.equal(addressKind("http://192.168.1.5:8787"), "http, IP address, own port");
  assert.equal(addressKind("https://cw.example.com/cw"), "https, domain, in a folder");
  assert.equal(addressKind("http://nas"), "http, local name");
});

test("an error says what and where, without contents", () => {
  let native;
  const readEpisodes = () => { try { undefined.episodes.map(); } catch (error) { native = error; } };
  readEpisodes();
  assert.equal(reasonOf(native), "TypeError: Cannot read properties of undefined (reading 'episodes')");
  assert.match(placeOf(native), /^readEpisodes/);
  assert.equal(placeOf({stack:"loadHistoryItems@moz-extension://x/background.js:1:2\nreadOne@moz-extension://x/background.js:3:4"}), "loadHistoryItems < readOne");
  assert.equal(reasonOf(new Error("Item not found for path: /shows/dark")), "Error: Item not found for path");
  assert.equal(reasonOf(new Error("https://x.test/dark")), "Error: ");
  assert.equal(reasonOf(new SyntaxError('"Dark" is not valid JSON')), "SyntaxError: the answer is not JSON");
  assert.equal(reasonOf(Object.assign(new Error('{"text":"Dark"}'), {request:{}, status:404})), "answer 404");
});

test("keeps the last 200 steps and repeats nothing", async () => {
  const store = memory(), report = createReport({store, serviceOf:() => "mubi", now:() => 0});
  for (let index = 0; index < 210; index++) await report.note("mubi", `step ${index}`);
  assert.deepEqual([store.data.steps.length, store.data.steps[0].what], [200, "step 10"]);
  await report.changed("mubi", "live", {result:"sent"});
  await report.changed("mubi", "live", {result:"sent"});
  await report.changed("mubi", "live", {result:"no_route"});
  assert.equal(store.data.steps.filter(row => row.what === "live").length, 2);
});

test("reads the answer as usual and keeps its format", async t => {
  const store = memory(), report = createReport({store, serviceOf:() => "mubi", words:["v3"], now:() => 0});
  t.mock.method(globalThis, "fetch", async () => new Response('{"title":"Dark"}', {status:200}));
  const answer = await report.fetch("https://api.mubi.com/v3/dark", {method:"GET"});
  assert.deepEqual([answer.status, await answer.text()], [200, '{"title":"Dark"}']);
  assert.deepEqual(store.data.formats.mubi["GET api.mubi.com/v3/*"], [{at:"1970-01-01T00:00:00.000Z", status:200, format:{title:"text"}}]);
  t.mock.method(globalThis, "fetch", async () => { throw new TypeError("Failed to fetch"); });
  await assert.rejects(report.fetch("https://api.mubi.com/v3/dark"));
  assert.deepEqual([store.data.steps.at(-1).status, store.data.steps.at(-1).reason], [0, "TypeError"]);
});

test("keeps the different formats of one request and counts the same request once", async t => {
  const store = memory(), report = createReport({store, serviceOf:() => "mubi", words:["v3"], now:() => 0});
  const answers = [{movie:1}, {show:[1]}, {show:[2]}, {movie:5}];
  for (const answer of answers) {
    t.mock.method(globalThis, "fetch", async () => new Response(JSON.stringify(answer)));
    await report.fetch("https://api.mubi.com/v3/1");
  }
  assert.deepEqual(store.data.formats.mubi["GET api.mubi.com/v3/*"].map(row => row.format), [{show:["number"]}, {movie:"number"}]);
  assert.deepEqual([store.data.steps.length, store.data.steps[0].times], [1, 4]);
});

test("the report holds no address, token, profile or title", async () => {
  const text = JSON.stringify(reportOf({version:"0.1.0", browser:"Chrome 143, win", language:"nl", server:{url:"https://secret.example.com", token:"TOKEN1", instance:"kids"}, link:{state:"ok"},
    plan:{server:"v0.17.5", services:{netflix:{profile:{id:"GUID1", name:"Sam"}, history:{mode:"recent", checked_at:1764619200}, live:true}}},
    status:{netflix:{problem:"refused", retry_at:1764619200000}}, formats:{mubi:{}}, steps:[], services:{netflix:{}, mubi:{}}, access:{netflix:true}, now:1764619200000}));
  for (const secret of ["secret", "TOKEN1", "GUID1", "Sam", "kids"]) assert.ok(!text.includes(secret), secret);
  assert.match(text, /"problem":"refused"/);
  assert.match(text, /"mubi":\{"on":false/);
});
