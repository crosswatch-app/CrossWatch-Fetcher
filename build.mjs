/* build.mjs */
/* CrossWatch Fetcher - Builds the extension for Chrome and Firefox */
/* Copyright (c) 2025-2026 CrossWatch / Cenodude (https://github.com/cenodude/CrossWatch) */
import {build} from "esbuild";
import {cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync} from "node:fs";
import {dirname, join, resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {SERVICES} from "./src/services.js";

const root = dirname(fileURLToPath(import.meta.url)), vendored = join(root, "vendor/uts/services");
const {version} = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
export const FIREFOX = {id:"fetcher@crosswatch.app", updates:"https://www.crosswatch.app/fetcher-firefox.json"};
const shims = {
  "@apis/ServiceApi":"service-api", "@common/Cache":"cache", "@common/RequestError":"request-error", "@common/Requests":"requests", "@common/ScriptInjector":"script-injector",
  "@common/ScrobbleParser":"scrobble-parser", "@common/Shared":"shared", "@common/Utils":"utils", "@models/Item":"item", "@models/Service":"service", "webextension-polyfill":"polyfill",
};
const others = Object.keys(SERVICES).filter(id => id !== "netflix");
const fileOf = (id, end) => readdirSync(join(vendored, id)).find(name => name.endsWith(end));

function words() {
  const files = [join(root, "src/netflix.js"), ...others.flatMap(id => readdirSync(join(vendored, id)).map(name => join(vendored, id, name)))];
  return [...new Set(files.flatMap(file => [...readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\/|(^|\s)\/\/.*$|^import .*$/gm, " ").matchAll(/\/([A-Za-z][\w.-]{0,40})(?=[/?'"`$\s])/g)].map(match => match[1])))].sort();
}

export const bundling = {
  name:"services",
  setup(tool) {
    tool.onResolve({filter:/^(@apis|@common|@models)\/|^webextension-polyfill$/}, ({path}) => {
      if (!shims[path]) throw new Error(`No replacement for ${path}`);
      return {path:join(root, "src/uts", `${shims[path]}.js`)};
    });
    tool.onResolve({filter:/^@\/vendored$/}, () => ({path:"vendored", namespace:"generated"}));
    tool.onLoad({filter:/^vendored$/, namespace:"generated"}, () => ({resolveDir:root, contents:others.map(id => `import ${JSON.stringify(join(vendored, id, fileOf(id, "Api.ts")))};`).join("\n")}));
    tool.onResolve({filter:/^@\/words$/}, () => ({path:"words", namespace:"generated"}));
    tool.onLoad({filter:/^words$/, namespace:"generated"}, () => ({contents:`export default ${JSON.stringify(words())};`}));
    tool.onResolve({filter:/^@\/services\//}, ({path}) => ({path:join(vendored, `${path.slice(11)}.ts`)}));
    tool.onResolve({filter:/^@\//}, ({path}) => ({path:join(vendored, `${path.slice(2)}.ts`)}));
    tool.onResolve({filter:/^page:/}, ({path}) => ({path:path.slice(5), namespace:"page"}));
    tool.onLoad({filter:/.*/, namespace:"page"}, ({path}) => ({resolveDir:root, contents:
      `import ${JSON.stringify(join(vendored, path, fileOf(path, "Parser.ts")))};\nimport {start} from "./src/page/service.js";\nstart(${JSON.stringify(path)});`}));
  },
};

const manifest = (browser, granted) => ({
  manifest_version:3, name:"CrossWatch Fetcher", version, description:"__MSG_description__", default_locale:"en",
  icons:Object.fromEntries([16, 32, 48, 128].map(size => [size, `icons/${size}.png`])),
  action:{default_popup:"popup.html", default_title:"CrossWatch Fetcher", default_icon:{16:"icons/16.png", 32:"icons/32.png"}},
  options_ui:{page:"popup.html", open_in_tab:true},
  permissions:["storage", "alarms", "scripting", "activeTab"],
  optional_host_permissions:["https://*/*", "http://*/*"],
  ...(granted.length ? {host_permissions:granted} : {}),
  content_security_policy:{extension_pages:"script-src 'self'; object-src 'self'"},
  ...(browser === "chrome"
    ? {minimum_chrome_version:"120", background:{service_worker:"background.js"}}
    : {background:{scripts:["background.js"]}, browser_specific_settings:{gecko:{id:FIREFOX.id, update_url:FIREFOX.updates, strict_min_version:"140.0", data_collection_permissions:{required:["personallyIdentifyingInfo", "websiteContent", "websiteActivity"]}}}}),
});

const messages = text => Object.fromEntries(Object.entries(text).map(([key, message]) => [key, {message}]));

export async function run(out = join(root, "dist"), {browsers = ["chrome", "firefox"], granted = []} = {}) {
  rmSync(out, {recursive:true, force:true});
  for (const browser of browsers) {
    const target = join(out, browser);
    mkdirSync(target, {recursive:true});
    await build({
      entryPoints:{background:join(root, "src/background.js"), popup:join(root, "src/ui/popup.js"), "page/connect":join(root, "src/page/connect.js"), "page/netflix":join(root, "src/page/netflix.js"), "page/netflix-player":join(root, "src/page/netflix-player.js"),
        ...Object.fromEntries(others.filter(id => SERVICES[id].live).map(id => [`page/${id}`, `page:${id}`]))},
      outdir:target, bundle:true, format:"iife", charset:"utf8", legalComments:"none", logLevel:"warning", target:browser === "chrome" ? "chrome120" : "firefox140",
      tsconfigRaw:{compilerOptions:{useDefineForClassFields:false, verbatimModuleSyntax:false}}, plugins:[bundling],
    });
    writeFileSync(join(target, "manifest.json"), `${JSON.stringify(manifest(browser, granted), null, 2)}\n`);
    for (const name of ["popup.html", "popup.css"]) cpSync(join(root, "src/ui", name), join(target, name));
    cpSync(join(root, "assets/icons"), join(target, "icons"), {recursive:true});
    cpSync(join(root, "assets/fonts"), join(target, "fonts"), {recursive:true});
    cpSync(join(root, "assets/logo.svg"), join(target, "logo.svg"));
    cpSync(join(root, "LICENSE"), join(target, "LICENSE"));
    cpSync(join(root, "vendor/uts/LICENSE"), join(target, "LICENSE-universal-trakt-scrobbler"));
    for (const name of readdirSync(join(root, "locales"))) {
      const folder = join(target, "_locales", name.replace(".json", ""));
      mkdirSync(folder, {recursive:true});
      writeFileSync(join(folder, "messages.json"), JSON.stringify(messages(JSON.parse(readFileSync(join(root, "locales", name), "utf8"))), null, 2));
    }
  }
  return out;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) console.log(`Built ${await run()}`);
