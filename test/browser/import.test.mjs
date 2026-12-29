/* test/browser/import.test.mjs */
/* CrossWatch Fetcher - From connecting to a live watch */
/* Copyright (c) 2025-2026 CrossWatch / Cenodude (https://github.com/cenodude/CrossWatch) */
import assert from "node:assert/strict";
import {copyFileSync, mkdirSync, readFileSync} from "node:fs";
import {join} from "node:path";
import test, {after, before} from "node:test";
import {movies, shows} from "../fixtures/library.mjs";
import {ADDRESS, fakeNetflix, freshFolder, LOGIN, openBrowser, startCrossWatch, tracked, until, wait} from "./setup.mjs";

const PORT = Number(process.env.CROSSWATCH_PORT || 8942), folder = freshFolder(), shots = process.env.SHOTS;
let netflix, crosswatch, browser, page, cw, app;
const shot = async (target, name) => {
  if (!shots) return;
  mkdirSync(shots, {recursive:true});
  await target.waitForTimeout(400);
  await target.screenshot({path:join(shots, `${name}.png`)});
  if (target !== page) return;
  const size = target.viewportSize();
  await target.setViewportSize({width:372, height:600});
  await target.emulateMedia({colorScheme:"light"});
  await target.screenshot({path:join(shots, `${name}-light.png`)});
  await target.emulateMedia({colorScheme:null});
  await target.setViewportSize(size);
};
const stored = (key, area = "local") => browser.worker.evaluate(async ([name, place]) => (await chrome.storage[place].get(name))[name], [key, area]);
const call = path => app.evaluate(async url => (await fetch(url)).json(), `/api/import/fetcher${path}`);
const send = (path, body) => app.evaluate(async ([url, data]) => (await fetch(url, {method:"POST", headers:{"content-type":"application/json"}, body:JSON.stringify(data)})).json(), [path, body]);
const sync = async () => assert.equal((await send("/api/run", {})).ok, true);
const history = () => tracked(join(folder, "config"));
const title = () => browser.worker.evaluate(() => chrome.action.getTitle({}));
const icons = () => browser.worker.evaluate(() => globalThis.icons);
const NEW_EPISODE = 8010000725, LATER_EPISODE = 8010000726;

before(async () => {
  netflix = await fakeNetflix(folder);
  crosswatch = await startCrossWatch(folder, PORT);
  await fetch(`${crosswatch.base}/api/app-auth/credentials`, {method:"POST", headers:{"content-type":"application/json"}, body:JSON.stringify({enabled:true, ...LOGIN})});
  browser = await openBrowser(folder, {netflix:netflix.port, port:PORT, locale:process.env.LOCALE});
  cw = browser.context;
  page = await browser.popup();
  page.on("pageerror", error => console.log("popup", error.message));
  await browser.worker.evaluate(() => {
    const {setIcon} = chrome.action;
    globalThis.icons = [];
    chrome.action.setIcon = async icon => {
      try { await setIcon.call(chrome.action, icon); globalThis.icons.push(icon.path ? "normal" : "drawn"); }
      catch (error) { globalThis.icons.push(String(error)); throw error; }
    };
  });
  browser.worker.on("console", message => console.log("background", message.text()));
}, {timeout:180_000});
after(async () => {
  await browser?.close();
  crosswatch?.close();
  netflix?.close();
});

test("connects after approval in CrossWatch, on a plain http address", {timeout:90_000}, async () => {
  await shot(page, "01-connect");
  await page.fill("input[name=address]", "http://netflix.com:x");
  await page.click("form button");
  await page.waitForSelector("[role=alert]");
  await page.fill("input[name=address]", "crosswatch.lan/");
  const opened = cw.waitForEvent("page");
  await page.click("form button");
  const approval = await opened;
  await approval.waitForLoadState();
  await page.waitForSelector(".code");
  await shot(page, "02-code");
  await approval.fill('input[name="username"], #username', LOGIN.username);
  await approval.fill('input[type="password"]', LOGIN.password);
  await approval.keyboard.press("Enter");
  await approval.waitForSelector("[data-connect]");
  assert.equal(await approval.locator(".fc-code").count(), 0);
  await shot(approval, "03-approve");
  await approval.click("[data-connect]");
  await approval.waitForURL(/popup\.html$/);
  await shot(approval, "04-services");
  await approval.close();
  assert.equal((await stored("server")).url, ADDRESS);
});

test("asks for the warning and the profile before it reads anything", {timeout:60_000}, async () => {
  await page.fill("[name=search]", "disney");
  await until(async () => await page.locator("[data-do=setup]").count() === 1, {what:"one service found"});
  assert.equal(await page.evaluate(() => document.activeElement.name), "search");
  await page.fill("[name=search]", "");
  await page.click('[data-do=setup][data-id="netflix"]');
  await shot(page, "05-warning");
  assert.equal(netflix.state.requests.length, 0);
  netflix.state.signedIn = false;
  await page.click("[data-do=accept]");
  await page.waitForSelector("[data-do=visit]");
  await shot(page, "06-sign-in");
  netflix.state.signedIn = true;
  await page.click("[data-do=accept]");
  await page.waitForSelector("[data-do=enable]");
  assert.equal(await page.textContent(".profile"), "Sam");
  await shot(page, "07-profile");
  assert.ok(!netflix.state.requests.some(row => row.path.includes("pathEvaluator")));
  await page.click("[data-do=enable]");
  await page.waitForSelector("progress");
  await shot(page, "08-reading");
});

test("reads the whole history at an easy pace", {timeout:180_000}, async () => {
  assert.match(await until(async () => (await title()).match(/^Netflix: Reading (history|details): \d+ of \d+$/)?.[0], {timeout:60_000, what:"progress on the icon"}), /of/);
  await until(async () => {
    const status = (await stored("status"))?.netflix;
    assert.ok(!status?.problem, status?.problem);
    return status?.read_at;
  }, {timeout:150_000, what:"finished reading"});
  await until(async () => (await stored("plan")).services.netflix.history.checked_at, {what:"checked time"});
  await until(async () => (await title()) === "CrossWatch Fetcher" && (await icons()).at(-1) === "normal", {what:"normal icon"});
  assert.ok((await icons()).filter(name => name === "drawn").length > 3);
  assert.deepEqual((await icons()).filter(name => !["drawn", "normal"].includes(name)), []);
  await shot(page, "09-done");
  const at = netflix.state.requests.filter(row => row.path !== "/").slice(2).map(row => row.at), gaps = at.slice(1).map((moment, index) => moment - at[index]);
  assert.ok(Math.min(...gaps) > 2900, `${Math.min(...gaps)} ms`);
  app = await cw.newPage();
  app.on("pageerror", error => console.log("CrossWatch", error.message));
  await app.goto(ADDRESS);
  const counts = await until(async () => {
    const found = await call("/status");
    return !found.matching && !found.counts.matching && found.counts.total === 146 && found.counts;
  }, {timeout:90_000, what:"matched entries"});
  assert.deepEqual([counts.extra, counts.unfinished, counts.ready], [1, 2, 137]);
  await page.evaluate(() => chrome.runtime.sendMessage({type:"refresh"}));
  await page.waitForSelector(".scene img");
  await until(async () => await page.locator(".strip img").count() === 4, {what:"four posters"});
  await shot(page, "09-ready");
});

test("a normal sync pair brings the history to the tracker once", {timeout:120_000}, async () => {
  assert.equal(history().length, 0);
  const pair = {source:"FETCHER", target:"CROSSWATCH", mode:"one-way", enabled:true, features:{history:{enable:true, add:true, remove:false, rewatches:true}}};
  assert.equal((await send("/api/pairs", pair)).ok, true);
  await sync();
  await until(() => history().length === 137, {timeout:60_000, what:"synced history"});
  const opened = cw.waitForEvent("page");
  await page.click("[data-do=home]");
  const home = await opened;
  await home.waitForURL(url => url.origin === ADDRESS);
  await home.close();
});

test("a live watch shows as playing and becomes one watch", {timeout:180_000}, async () => {
  await send("/api/scrobbler/settings", {sources:{watcher:true, webhook:false}});
  assert.ok((await send("/api/scrobbler/routes", {provider:"fetcher", provider_instance:"default", sink:"crosswatch", sink_instance:"default", enabled:true})).routes);
  assert.equal((await send("/api/watch/start", {})).ok, true);
  const watching = await cw.newPage();
  await watching.goto(`https://www.netflix.com/watch/${NEW_EPISODE}`);
  await until(async () => (await call("/status")).counts.playing === 1, {what:"playing entry"});
  const started = Date.now();
  assert.equal(await until(async () => (await title()).startsWith("Playing now: ") && title(), {what:"playing on the icon"}), "Playing now: Slow Weather · S2 E6");
  assert.equal(await browser.worker.evaluate(async () => {
    const [tab] = await chrome.tabs.query({url:"https://www.netflix.com/watch/*"});
    const [answer] = await chrome.scripting.executeScript({target:{tabId:tab.id}, func:() => chrome.storage.local.get("server").then(found => `read ${JSON.stringify(found)}`, () => "refused")});
    return answer.result;
  }), "refused");
  await watching.evaluate(() => { player.currentTime = 1_200_000; });
  await app.goto(`${ADDRESS}/`);
  await until(async () => app.evaluate(() => [...document.querySelectorAll(".pc-progress-pct")].some(node => parseInt(node.textContent, 10) >= 40)), {timeout:40_000, what:"playing card progress"});
  await shot(app, "13-playing");
  await until(async () => await page.locator(".feature h2").textContent() === "Slow Weather" && await page.locator(".beat").count() === 1, {what:"title in the window"});
  assert.match(await page.locator(".feature .place").textContent(), /^S2 E6 · /);
  assert.ok(await page.evaluate(() => document.querySelector(".feature progress").value) >= .4);
  await shot(page, "13-window");
  await watching.evaluate(() => { player.currentTime = 2_640_000; });
  await wait(3000);
  await watching.close();
  await until(async () => (await call("/status")).counts.playing === 0, {what:"stopped entry"});
  netflix.state.viewed.unshift({movieID:NEW_EPISODE, date:started - 2000, title:"x", episodeTitle:"Aflevering 6", seasonDescriptor:"Seizoen 2", series:80100007, seriesTitle:"Traag weer"});
  netflix.state.viewed.unshift({movieID:LATER_EPISODE, date:Date.now() - 2_700_000, title:"x", episodeTitle:"Aflevering 7", seasonDescriptor:"Seizoen 2", series:80100007, seriesTitle:"Traag weer"});
  await page.click('[data-do=open][data-id="netflix"]');
  await shot(page, "14-service");
  await page.click("[data-do=check]");
  await until(async () => (await call("/status")).counts.ready === 139, {timeout:120_000, what:"two new watches"});
  assert.equal(history().length, 138);
  await sync();
  await until(() => history().length === 139, {timeout:60_000, what:"the watch the live route missed"});
});

test("a check asked in CrossWatch starts without waiting for the next plan", {timeout:90_000}, async () => {
  const before = (await stored("status")).netflix.read_at;
  await app.evaluate(async url => (await fetch(url, {method:"POST", headers:{"content-type":"application/json"}, body:'{"check":true}'})).status, "/api/import/fetcher/service/netflix");
  await browser.worker.evaluate(() => chrome.alarms.create("asked", {when:Date.now(), periodInMinutes:1}));
  await until(async () => (await stored("status")).netflix.read_at > before, {timeout:80_000, what:"a new check"});
});

test("the report shows formats and steps, but no contents", {timeout:30_000}, async () => {
  const download = page.waitForEvent("download");
  await page.click("[data-do=back]");
  await page.click("[data-do=settings]");
  await page.click("[data-do=report]");
  const file = await download;
  assert.match(file.suggestedFilename(), /^crosswatch-fetcher-report-\d{4}-\d\d-\d\d\.json$/);
  const text = readFileSync(await file.path(), "utf8"), report = JSON.parse(text), formats = report.services.netflix.formats;
  if (shots) copyFileSync(await file.path(), join(shots, "report.json"));
  const history = Object.entries(formats).find(([name]) => name.includes("pathEvaluator"))[1], details = Object.entries(formats).find(([name]) => name.includes("metadata"))[1];
  assert.ok(history[0].format.jsonGraph.aui.viewingActivity.value.viewedItems[0].date);
  assert.ok(details.some(row => row.format.video?.seasons) && details.some(row => !row.format.video?.seasons));
  assert.ok(["request", "sent to CrossWatch", "live", "player found"].every(what => report.steps.some(row => row.what === what)));
  const {token} = await stored("server");
  for (const secret of [token, "crosswatch.lan", "Sam", ...[...shows, ...movies].flatMap(row => [row.title, row.local])]) assert.ok(!text.includes(secret), secret);
  await page.click("[data-do=back]");
  await page.click('[data-do=open][data-id="netflix"]');
});

test("another profile and a refusal stop the reading", {timeout:90_000}, async () => {
  netflix.state.profile = {id:"GUID2", name:"Kim"};
  await page.click("[data-do=check]");
  await page.waitForSelector("[data-do=accept]");
  await shot(page, "15-profile");
  netflix.state.profile = {id:"GUID1", name:"Sam"};
  netflix.state.refuse = 429;
  await page.click("[data-do=check]");
  await until(async () => (await stored("status")).netflix.problem === "refused", {what:"refusal"});
  await wait(500);
  const before = netflix.state.requests.length;
  await browser.worker.evaluate(() => chrome.alarms.create("plan", {when:Date.now()}));
  await wait(5000);
  await shot(page, "16-refused");
  assert.equal(netflix.state.requests.length, before);
  assert.equal(await page.locator("[data-do=check]").count(), 0);
  assert.equal((await call("/status")).services.find(row => row.id === "netflix").problem, "refused");
});

test("a browser removed in CrossWatch has to connect again", {timeout:60_000}, async () => {
  const {browsers} = await call("/status");
  assert.equal(await app.evaluate(async url => (await fetch(url, {method:"DELETE"})).status, `/api/import/fetcher/browser/${browsers[0].id}`), 200);
  await page.evaluate(() => chrome.runtime.sendMessage({type:"refresh"}));
  await page.waitForSelector("input[name=address]");
  await shot(page, "17-removed");
  assert.equal(await page.inputValue("input[name=address]"), ADDRESS);
  assert.deepEqual(await browser.worker.evaluate(() => chrome.scripting.getRegisteredContentScripts()), []);
});
