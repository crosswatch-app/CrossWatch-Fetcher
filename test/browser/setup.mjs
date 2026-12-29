/* test/browser/setup.mjs */
/* CrossWatch Fetcher - Extension in Chromium, a made-up Netflix and a real CrossWatch */
/* Copyright (c) 2025-2026 CrossWatch / Cenodude (https://github.com/cenodude/CrossWatch) */
import {execFileSync, spawn} from "node:child_process";
import {existsSync, mkdtempSync, readFileSync, writeFileSync} from "node:fs";
import {createServer} from "node:https";
import {tmpdir} from "node:os";
import {dirname, join, resolve} from "node:path";
import {DatabaseSync} from "node:sqlite";
import {fileURLToPath} from "node:url";
import {chromium} from "playwright";
import {run} from "../../build.mjs";
import {catalogue, details, history} from "../fixtures/library.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const crosswatch = resolve(process.env.CROSSWATCH_REPO || join(root, "../CrossWatch"));
export const LOGIN = {username:"tester", password:"fetcher-local-test"};
export const ADDRESS = "http://crosswatch.lan";
export const wait = ms => new Promise(done => setTimeout(done, ms));

export async function until(work, {timeout = 30_000, every = 300, what = "result"} = {}) {
  const end = Date.now() + timeout;
  for (;;) {
    const value = await work();
    if (value) return value;
    if (Date.now() > end) throw new Error(`No ${what} in ${timeout / 1000} s`);
    await wait(every);
  }
}

const player = `<!doctype html><title>Netflix</title><script>
  const id = Number(location.pathname.split("/").pop()), session = {videoId:id, currentTime:0, duration:2700000, paused:false, playing:true};
  window.player = session;
  window.netflix = {reactContext:{models:{userInfo:{data:{userGuid:"GUID1", name:"Sam"}}}}, appContext:{state:{playerApp:{getState:() => ({videoPlayer:{playbackStateBySessionId:{one:session}}})}}}};
</script>`;

export async function fakeNetflix(folder) {
  const key = join(folder, "key.pem"), cert = join(folder, "cert.pem");
  execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", key, "-out", cert, "-days", "2", "-subj", "/CN=netflix.com"], {stdio:"ignore", env:{...process.env, MSYS_NO_PATHCONV:"1"}});
  const state = {viewed:history(Date.now()).filter(row => ![8010000725, 8010000726, 8010000727].includes(row.movieID)), profile:{id:"GUID1", name:"Sam"}, signedIn:true, refuse:0, requests:[]};
  const server = createServer({key:readFileSync(key), cert:readFileSync(cert)}, (request, response) => {
    const url = new URL(request.url, "https://www.netflix.com");
    const reply = (status, body, type = "application/json") => {
      response.writeHead(status, {"content-type":type});
      response.end(typeof body === "string" ? body : JSON.stringify(body));
    };
    let body = "";
    request.on("data", chunk => { body += chunk; });
    request.on("end", () => {
      state.requests.push({path:url.pathname, at:Date.now(), method:request.method, body, origin:request.headers.origin || "", cookie:request.headers.cookie || ""});
      if (url.pathname.startsWith("/watch/")) return reply(200, player, "text/html");
      if (state.refuse) return reply(state.refuse, "Slow down", "text/html");
      if (url.pathname === "/settings/viewed/") {
        if (!state.signedIn) return reply(200, "<h1>Sign in</h1>", "text/html");
        response.setHeader("set-cookie", "NetflixId=made-up; Path=/; Secure; HttpOnly; SameSite=Lax");
        return reply(200, `<script>{"userInfo":{"data":{"name":"${state.profile.name}","userGuid":"${state.profile.id}","authURL":"a\\x3D"}}}</script>`, "text/html");
      }
      if (url.pathname.includes("/pathEvaluator/")) {
        const [, , page, size] = JSON.parse(url.searchParams.get("callPath"));
        return reply(200, {jsonGraph:{aui:{viewingActivity:{value:{page, vhSize:state.viewed.length, viewedItems:state.viewed.slice(page * size, (page + 1) * size)}}}}});
      }
      if (url.pathname.endsWith("/metadata")) return reply(200, details(Number(url.searchParams.get("movieid")), state.viewed) || {});
      return reply(200, "<!doctype html><title>Netflix</title>", "text/html");
    });
  });
  await new Promise(done => server.listen(0, "127.0.0.1", done));
  return {state, port:server.address().port, close:() => { server.closeAllConnections(); server.close(); }};
}

export async function startCrossWatch(folder, port) {
  const file = join(folder, "catalogue.json");
  writeFileSync(file, JSON.stringify(catalogue()));
  const log = [], base = `http://127.0.0.1:${port}`;
  const process_ = spawn(process.env.PYTHON || "python", [join(root, "test/crosswatch_app.py"), crosswatch, join(folder, "config"), String(port), file],
    {cwd:crosswatch, env:{...process.env, PYTHONIOENCODING:"utf-8", PYTHONDONTWRITEBYTECODE:"1"}});
  for (const stream of [process_.stdout, process_.stderr]) stream.on("data", chunk => log.push(String(chunk)));
  await until(async () => (await fetch(`${base}/api/app-auth/status`).catch(() => null))?.ok, {timeout:90_000, what:"CrossWatch"});
  return {base, log, close:() => process_.kill()};
}

export async function openBrowser(folder, {netflix, port, headless = true, locale = "en-US", scheme = "dark"}) {
  const built = await run(join(folder, "extension"), {browsers:["chrome"], granted:["https://*.netflix.com/*", "http://crosswatch.lan/*"]});
  const context = await chromium.launchPersistentContext(join(folder, `profile-${Date.now()}`), {
    channel:"chromium", headless, locale, colorScheme:scheme, viewport:{width:1280, height:900}, ignoreHTTPSErrors:true,
    args:[`--disable-extensions-except=${join(built, "chrome")}`, `--load-extension=${join(built, "chrome")}`, `--lang=${locale}`, "--ignore-certificate-errors",
      `--host-resolver-rules=MAP *.netflix.com 127.0.0.1:${netflix}, MAP crosswatch.lan 127.0.0.1:${port}`],
  });
  const worker = context.serviceWorkers()[0] || await context.waitForEvent("serviceworker");
  const id = new URL(worker.url()).host;
  const popup = async () => {
    const page = await context.newPage();
    await page.goto(`chrome-extension://${id}/popup.html`);
    return page;
  };
  return {context, worker, id, popup, close:() => context.close()};
}

export function tracked(config) {
  const file = join(config, ".cw_provider/tracker.db");
  if (!existsSync(file)) return [];
  const base = new DatabaseSync(file, {readOnly:true});
  try { return !base.prepare("SELECT 1 FROM sqlite_master WHERE name = 'items'").get() ? [] : base.prepare("SELECT item_key, when_at FROM items WHERE feature = 'history' ORDER BY rowid").all(); }
  finally { base.close(); }
}

export const freshFolder = () => mkdtempSync(join(tmpdir(), "crosswatch-fetcher-"));
