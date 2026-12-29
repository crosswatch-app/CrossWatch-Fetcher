/* test/unit/runner.test.mjs */
/* CrossWatch Fetcher - When to read and what happens after a problem */
/* Copyright (c) 2025-2026 CrossWatch / Cenodude (https://github.com/cenodude/CrossWatch) */
import assert from "node:assert/strict";
import test from "node:test";
import {cleanAddress, olderThan, originOf} from "../../src/crosswatch.js";
import {Problem} from "../../src/gate.js";
import {createRunner, due, pauseOf} from "../../src/runner.js";
import {belongsTo} from "../../src/services.js";

const HOUR = 3_600_000, now = 1_800_000_000_000, about = {tab:false}, tab = {tab:true};
const recent = (age, asked = 0) => ({history:{mode:"recent", checked_at:(now - age) / 1000, asked_at:asked / 1000 || null}});
const when = (row, state = {}, extra = {}) => due(row, state, {now, every:7200, about, hasTab:false, ...extra});

test("checks when it is time, when asked, and while the first reading is not done", () => {
  assert.equal(when(recent(HOUR)), false);
  assert.equal(when(recent(3 * HOUR)), true);
  assert.equal(when(recent(HOUR, now - 1000)), true);
  assert.equal(when(recent(HOUR), {asked_at:now}), true);
  assert.equal(when({history:{mode:"full", checked_at:null}}), true);
  assert.equal(when({history:null}), false);
});

test("a service that needs a tab is checked once a day unless it is open", () => {
  assert.equal(when(recent(3 * HOUR), {}, {about:tab}), false);
  assert.equal(when(recent(3 * HOUR), {}, {about:tab, hasTab:true}), true);
  assert.equal(when(recent(25 * HOUR), {}, {about:tab}), true);
});

test("a refusal pauses for at least an hour, also when asked", () => {
  assert.deepEqual([1, 2, 3, 9].map(count => pauseOf("refused", count) / HOUR), [1, 2, 4, 23]);
  assert.equal(when(recent(3 * HOUR, now), {problem:"refused", retry_at:now + 1000, tried_at:now - 1000}), false);
  assert.equal(when(recent(3 * HOUR), {problem:"login", retry_at:now + 1000, tried_at:now - 1000}), false);
  assert.equal(when(recent(3 * HOUR, now), {problem:"login", retry_at:now + 1000, tried_at:now - 1000}), true);
});

test("stores and reports a problem, and reads the next service", async () => {
  const data = {}, calls = [];
  const store = {load:async (key, fallback = null) => structuredClone(data[key] ?? fallback), save:async (key, value) => { data[key] = value; },
    async change(key, work, fallback = {}) { const value = await store.load(key, fallback); await work(value); data[key] = value; }};
  const runner = createRunner({
    services:{netflix:{history:true}, mubi:{history:true}, off:{history:true}}, store, now:() => now, pace:0, keepAlive:async () => {}, hasTab:async () => false,
    allowed:async service => service !== "off", server:async (path, body) => { calls.push([path, body.service, body.problem]); return {}; },
    readers:{netflix:async () => { throw new Problem("refused"); }, service:async (ctx, service) => { await ctx.send("history", {items:[]}); calls.push(["read", service]); }},
  });
  const row = {profile:{id:"p"}, history:{mode:"full"}};
  const plan = {every:7200, services:{netflix:row, mubi:row, off:row}};
  await Promise.all([runner.run(plan), runner.run(plan)]);
  assert.deepEqual(calls, [["report", "netflix", "refused"], ["history", "mubi", undefined], ["read", "mubi"]]);
  assert.deepEqual([data.status.netflix.problem, data.status.netflix.retry_at, data.status.netflix.strikes, data.status.mubi.problem], ["refused", now + HOUR, 1, ""]);
});

test("accepts the ways people type an address", () => {
  assert.equal(cleanAddress(" 192.168.1.5:8787/ "), "http://192.168.1.5:8787");
  assert.equal(cleanAddress("nas:8787"), "http://nas:8787");
  assert.equal(cleanAddress("crosswatch.local"), "http://crosswatch.local");
  assert.equal(cleanAddress("cw.example.com/login"), "https://cw.example.com");
  assert.equal(cleanAddress("https://example.com/cw/"), "https://example.com/cw");
  for (const wrong of ["", "ftp://x", "https://u:p@example.com", "javascript:alert(1)", "http://"]) assert.equal(cleanAddress(wrong), "", wrong);
  assert.equal(originOf("http://192.168.1.5:8787"), "http://192.168.1.5/*");
});

test("compares versions and sites", () => {
  assert.deepEqual([olderThan("0.1.0", "0.1.0"), olderThan("0.9.0", "0.10.0"), olderThan("1.0.0", "0.9")], [false, true, false]);
  assert.ok(belongsTo("netflix", "https://www.netflix.com/watch/1"));
  for (const url of ["https://netflix.com.evil.test/", "https://evilnetflix.com/", "http://www.netflix.com/", "x"]) assert.equal(belongsTo("netflix", url), false, url);
});
