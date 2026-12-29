/* test/unit/live.test.mjs */
/* CrossWatch Fetcher - Live playback */
/* Copyright (c) 2025-2026 CrossWatch / Cenodude (https://github.com/cenodude/CrossWatch) */
import assert from "node:assert/strict";
import test from "node:test";
import {createLive} from "../../src/live.js";
import {createTracker} from "../../src/page/tracker.js";

function memory() {
  const data = {};
  const store = {
    load:async (key, fallback = null) => structuredClone(data[key] ?? fallback),
    save:async (key, value) => { data[key] = structuredClone(value); },
    async change(key, work, fallback = {}) {
      const value = await store.load(key, fallback), next = await work(value);
      data[key] = structuredClone(next === undefined ? value : next);
    },
  };
  return {data, store};
}

function setup() {
  const clock = {now:1_800_000_000_000}, sent = [], {data, store} = memory(), state = {down:false, enabled:{id:"P1", name:"Sam"}};
  const live = createLive({store, now:() => clock.now, enabled:async () => state.enabled, lookup:async (_, id) => id === "none" ? null : {id, title_id:"s", kind:"episode", title:id, show_title:"Show"},
    server:async (path, body) => {
      if (state.down) throw new Error("unreachable");
      sent.push(structuredClone(body));
    }});
  const say = (status, position, extra = {}) => live.message(7, {service:"netflix", key:"e1", profile:"P1", state:status, position, duration:1000, ...extra});
  return {clock, sent, data, state, live, say};
}
const states = sent => sent.map(row => [row.id, row.state]);

test("start, pause, resume, seek and stop", () => {
  const out = [], tracker = createTracker(message => out.push([message.key, message.state, message.position]));
  let now = 0;
  const at = (seconds, reading) => { now = seconds * 1000; tracker.sample(reading, now); };
  const play = (position, extra = {}) => ({key:"a", paused:false, position, duration:1000, ...extra});
  at(0, play(0, {paused:true}));
  assert.deepEqual(out, []);
  at(1, play(1));
  at(2, play(2));
  at(3, play(3, {paused:true}));
  at(10, play(3));
  at(11, play(600));
  at(12, null);
  assert.deepEqual(out, [["a", "playing", 1], ["a", "paused", 3], ["a", "playing", 3], ["a", "playing", 600], ["a", "stopped", 600]]);
});

test("the next episode stops the one before it", () => {
  const out = [], tracker = createTracker(message => out.push([message.key, message.state, message.position]));
  tracker.sample({key:"a", paused:false, position:900, duration:1000}, 0);
  tracker.sample({key:"b", paused:false, position:0, duration:1000}, 1000);
  assert.deepEqual(out, [["a", "playing", 900], ["a", "stopped", 900], ["b", "playing", 0]]);
});

test("tells CrossWatch every minute while playing and ends a long pause", () => {
  const out = [], tracker = createTracker(message => out.push(message.state));
  for (let second = 0; second <= 180; second++) tracker.sample({key:"a", paused:false, position:second, duration:9000}, second * 1000);
  assert.deepEqual(out, ["playing", "playing", "playing", "playing"]);
  for (let second = 181; second <= 181 + 4000; second++) tracker.sample({key:"a", paused:true, position:180, duration:9000}, second * 1000);
  assert.equal(out.at(-1), "stopped");
  assert.equal(out.filter(state => state === "stopped").length, 1);
  tracker.sample({key:"a", paused:false, position:180, duration:9000}, 5_000_000);
  assert.equal(out.at(-1), "playing");
});

test("sends the title, the profile and one start time", async () => {
  const {clock, sent, say} = setup(), start = clock.now;
  await say("playing", 0);
  clock.now += 60_000;
  await say("playing", 60);
  await say("stopped", 61);
  assert.deepEqual(sent.map(row => [row.state, row.started_at, row.profile.id, row.position]), [["playing", start, "P1", 0], ["playing", start, "P1", 60], ["stopped", start, "P1", 61]]);
});

test("another profile is never sent", async () => {
  const {sent, say} = setup();
  await say("playing", 0, {profile:"P2"});
  assert.equal(sent.length, 0);
  await say("playing", 0);
  await say("playing", 60, {profile:"P2"});
  assert.deepEqual(states(sent), [["e1", "playing"], ["e1", "stopped"]]);
});

test("a title that can't be found is not sent", async () => {
  const {sent, say} = setup();
  await say("playing", 0, {key:"none"});
  assert.equal(sent.length, 0);
});

test("reopening the page soon continues the same watch", async () => {
  const {clock, sent, say} = setup(), start = clock.now;
  await say("playing", 0);
  await say("stopped", 500);
  clock.now += 10 * 60_000;
  await say("playing", 498);
  assert.equal(sent.at(-1).started_at, start);
  await say("stopped", 990);
  clock.now += 10 * 60_000;
  await say("playing", 0);
  assert.equal(sent.at(-1).started_at, clock.now);
});

test("a closed tab stops the watch near its last position", async () => {
  const {clock, sent, say, live} = setup();
  await say("playing", 100);
  clock.now += 40_000;
  await live.closed(7);
  assert.deepEqual([sent.at(-1).state, sent.at(-1).position], ["stopped", 140]);
  await live.closed(7);
  assert.equal(sent.length, 2);
});

test("a stop that could not be sent is sent later with its own time", async () => {
  const {clock, sent, say, live, state, data} = setup();
  await say("playing", 0);
  state.down = true;
  clock.now += 900_000;
  const ended = clock.now;
  await say("stopped", 900);
  assert.equal(data.outbox.length, 1);
  await live.flush();
  state.down = false;
  clock.now += 86_400_000;
  await live.flush();
  assert.deepEqual([sent.at(-1).state, sent.at(-1).at, data.outbox.length], ["stopped", ended, 0]);
});
