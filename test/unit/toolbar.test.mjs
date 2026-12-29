/* test/unit/toolbar.test.mjs */
/* CrossWatch Fetcher - Toolbar icon tests */
/* Copyright (c) 2025-2026 CrossWatch / Cenodude (https://github.com/cenodude/CrossWatch) */
import assert from "node:assert/strict";
import test from "node:test";

globalThis.browser = {runtime:{getManifest:() => ({version:"0.1.0"})}, i18n:{getUILanguage:() => "en", getMessage:(key, values) => [key, ...values].join(" ")}};
const {createToolbar, faceOf} = await import("../../src/toolbar.js");

const base = (extra = {}) => ({plan:{services:{netflix:{}}}, status:{}, link:{state:"ok"}, live:{}, ...extra});
const reading = (done, total) => ({netflix:{reading:{step:"details", done, total}, read_at:1}});
const playing = state => ({open:{1:{service:"netflix", item:{id:"1", kind:"movie", title:"Heat"}, state, at:Date.now()}}});

test("reading goes before playing, and a paused or finished watch shows nothing", () => {
  const face = faceOf(base({status:reading(46, 78), live:playing("playing")}), true);
  assert.deepEqual([face.kind, face.share, face.title], ["reading", 46 / 78, "Netflix: readingDetails 46 78"]);
  assert.equal(faceOf(base({status:reading(null, null)}), true).share, null);
  assert.equal(faceOf(base({live:playing("playing")}), false).title, "playing: Heat");
  assert.equal(faceOf(base({live:playing("paused")}), false).kind, "idle");
});

test("a reading that is no longer running leaves the normal icon", () => {
  assert.deepEqual(faceOf(base({status:reading(46, 78)}), false), {kind:"idle", alert:false, title:"CrossWatch Fetcher"});
});

test("the check shows only after a reading that finished", () => {
  const before = faceOf(base({status:reading(78, 78)}), true);
  assert.equal(faceOf(base({status:{netflix:{reading:null, problem:"", read_at:2}}}), true, before).kind, "done");
  assert.equal(faceOf(base({status:{netflix:{reading:null, read_at:1}}}), true, before).kind, "idle");
  assert.equal(faceOf(base({status:{netflix:{reading:null, read_at:1, problem:"refused"}}}), true, before).kind, "idle");
  assert.equal(faceOf(base({plan:null}), false, before).kind, "idle");
});

test("the mark and its reason show when something needs attention", () => {
  const login = faceOf(base({status:{netflix:{problem:"login"}}}), false);
  assert.deepEqual([login.alert, login.title], [true, "Netflix: problemLogin Netflix"]);
  assert.equal(faceOf(base({status:{netflix:{problem:"refused", retry_at:1}}}), false).alert, false);
  assert.deepEqual([faceOf(base({plan:null, link:{state:"removed"}}), false).title, faceOf(base({link:{state:"update"}}), false).alert], ["noteRemoved", true]);
});

test("the icon turns without a total, fills with one, shows the check and returns", async t => {
  t.mock.timers.enable({apis:["setTimeout", "setInterval"]});
  const icons = [], data = {plan:{services:{netflix:{}}}, status:reading(null, null)}, settle = () => new Promise(done => setImmediate(done));
  const canvas = new Proxy({getImageData:(...area) => area[2]}, {get:(target, key) => target[key] ?? (() => {}), set:() => true});
  const quiet = async () => {}, action = {setIcon:async icon => { icons.push(icon.path ? "normal" : Object.keys(icon.imageData).join()); }, setTitle:quiet, setBadgeText:quiet, setBadgeBackgroundColor:quiet};
  const bar = createToolbar({load:async (key, fallback = null) => data[key] ?? fallback, reading:() => true, action, logo:async () => ({}), canvasOf:() => canvas});
  await bar.paint();
  assert.deepEqual(icons, ["16,32,48"]);
  for (let step = 0; step < 3; step++) { t.mock.timers.tick(120); await settle(); }
  assert.equal(icons.length, 4);
  data.status = reading(39, 78);
  await bar.paint();
  await bar.paint();
  t.mock.timers.tick(1200);
  await settle();
  assert.equal(icons.length, 5);
  data.status = {netflix:{reading:null, problem:"", read_at:2}};
  await bar.paint();
  await bar.paint();
  assert.deepEqual([icons.length, icons.at(-1)], [6, "16,32,48"]);
  t.mock.timers.tick(2500);
  await settle(); await settle();
  assert.deepEqual([icons.length, icons.at(-1)], [7, "normal"]);
});

test("without motion the piece stands still", async t => {
  t.mock.timers.enable({apis:["setTimeout", "setInterval"]});
  const icons = [], data = {plan:{services:{netflix:{}}}, status:reading(null, null), still:true}, quiet = async () => {};
  const bar = createToolbar({load:async (key, fallback = null) => data[key] ?? fallback, reading:() => true, logo:async () => ({}),
    canvasOf:() => new Proxy({}, {get:() => () => {}, set:() => true}), action:{setIcon:async icon => { icons.push(icon); }, setTitle:quiet, setBadgeText:quiet, setBadgeBackgroundColor:quiet}});
  await bar.paint();
  t.mock.timers.tick(1200);
  await new Promise(done => setImmediate(done));
  assert.equal(icons.length, 1);
});
