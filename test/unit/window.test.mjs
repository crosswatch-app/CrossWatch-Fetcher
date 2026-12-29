/* test/unit/window.test.mjs */
/* CrossWatch Fetcher - What the window shows */
/* Copyright (c) 2025-2026 CrossWatch / Cenodude (https://github.com/cenodude/CrossWatch) */
import assert from "node:assert/strict";
import {readdirSync, readFileSync} from "node:fs";
import test from "node:test";

globalThis.browser = {runtime:{getManifest:() => ({version:"0.1.0"})}, i18n:{getUILanguage:() => "en", getMessage:(key, values) => [key, ...values].join(" ")}};
const {main, add} = await import("../../src/ui/views.js");
const {playingNow} = await import("../../src/state.js");
const {serviceIcon} = await import("../../src/ui/icons.js");
const {SERVICES} = await import("../../src/services.js");
const NOW = 1_800_000_000_000;
const open = extra => ({service:"netflix", key:"1", state:"playing", at:NOW - 30_000, position:600, duration:1800, progress:null, item:{id:"1", kind:"episode", title:"Aflevering 1", show_title:"Donker", season:null, number:null}, ...extra});
const card = extra => ({service:"netflix", id:"1", kind:"episode", title:"Dark", year:2017, season:1, episode:1, episode_title:"Secrets", watched_at:NOW / 1000 - 60, art:"tv/70523", ...extra});
const state = shown => ({server:{url:"http://crosswatch.lan", token:"x"}, link:{}, status:{}, live:{}, access:{netflix:true}, plan:{shown, services:{netflix:{live:true, history:{checked_at:NOW / 1000}}}}});

test("what plays uses the matched title and keeps counting", () => {
  const now = playingNow({open:{4:open()}}, {playing:[card()]}, NOW);
  assert.deepEqual([now.title, now.season, now.episode, now.episode_title, now.art, now.paused], ["Dark", 1, 1, "Secrets", "tv/70523", false]);
  assert.deepEqual([now.share, now.left], [.35, 20]);
});

test("a title that isn't matched is shown as the service names it", () => {
  const now = playingNow({open:{4:open({state:"paused", position:null, duration:null, progress:40})}}, {playing:[card({art:"", title:"Donker", season:null, episode:null})]}, NOW);
  assert.deepEqual([now.title, now.episode_title, now.season, now.art, now.paused, now.share, now.left], ["Donker", "Aflevering 1", null, "", true, .4, null]);
});

test("playback that went silent is not shown, and playing goes before paused", () => {
  assert.equal(playingNow({open:{4:open({at:NOW - 200_000})}}, {}, NOW), null);
  assert.equal(playingNow({}, undefined, NOW), null);
  assert.equal(playingNow({open:{4:open({state:"paused", at:NOW}), 5:open({key:"2", at:NOW - 60_000})}}, {}, NOW).paused, false);
});

test("titles can't add anything to the page, and an older CrossWatch without titles works", () => {
  const html = main(state({playing:[], ready:[], recent:[card({title:`<img src=x onerror="a()">`, episode_title:`"><b>`})]}), () => "");
  assert.ok(!html.includes("<img src=x") && !html.includes(`"><b>`));
  assert.ok(main(state(undefined), () => "").includes(`data-id="netflix"`));
});

test("every service has its own icon and can be found by name", () => {
  const icons = Object.keys(SERVICES).map(serviceIcon);
  assert.equal(new Set(icons).size, icons.length);
  assert.deepEqual([...add({plan:{services:{}}}, " max ").matchAll(/data-id="([^"]+)"/g)].map(match => match[1]), ["hbo-max", "vrtnu-be"]);
});

test("every language has every text, and no text is left over", () => {
  const folder = new URL("../../locales/", import.meta.url), texts = Object.fromEntries(readdirSync(folder).map(name => [name, JSON.parse(readFileSync(new URL(name, folder), "utf8"))]));
  const keys = Object.keys(texts["en.json"]).sort(), code = ["ui/views", "ui/popup", "state", "toolbar"].map(name => readFileSync(new URL(`../../src/${name}.js`, import.meta.url), "utf8")).join("");
  for (const [name, language] of Object.entries(texts)) {
    assert.deepEqual(Object.keys(language).sort(), keys, name);
    for (const key of keys) assert.deepEqual((language[key].match(/\$\d/g) || []).sort(), (texts["en.json"][key].match(/\$\d/g) || []).sort(), `${name} ${key}`);
  }
  assert.deepEqual(keys.filter(key => key !== "description" && !code.includes(`"${key}"`)), []);
  for (const [, key] of code.matchAll(/\bT\("(\w+)"/g)) assert.ok(keys.includes(key), key);
});
