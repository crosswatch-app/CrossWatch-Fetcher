/* pack.mjs */
/* CrossWatch Fetcher - Packs the extension and its source for the stores */
/* Copyright (c) 2025-2026 CrossWatch / Cenodude (https://github.com/cenodude/CrossWatch) */
import {createHash} from "node:crypto";
import {mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync} from "node:fs";
import {basename, dirname, join, relative, sep} from "node:path";
import {fileURLToPath} from "node:url";
import {crc32, deflateRawSync} from "node:zlib";
import {FIREFOX, run} from "./build.mjs";

const root = dirname(fileURLToPath(import.meta.url)), out = join(root, "store/packages");
const {version} = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const SOURCE = ["LICENSE", "PRIVACY.md", "README.md", "assets", "build.mjs", "locales", "pack.mjs", "package-lock.json", "package.json", "src", "test", "vendor"];
const NEW_YEAR_1980 = 0x21, UTF8 = 0x800, DEFLATE = 8, ZIP_VERSION = 20;

function filesIn(path) {
  return readdirSync(path, {withFileTypes:true}).sort((left, right) => left.name < right.name ? -1 : 1).flatMap(entry => entry.isDirectory() ? filesIn(join(path, entry.name)) : [join(path, entry.name)]);
}

function zip(base, files) {
  const parts = [], index = [];
  let offset = 0;
  for (const file of files) {
    const data = readFileSync(file), packed = deflateRawSync(data, {level:9}), name = Buffer.from(relative(base, file).split(sep).join("/"));
    const shared = Buffer.alloc(26);
    shared.writeUInt16LE(ZIP_VERSION, 0);
    shared.writeUInt16LE(UTF8, 2);
    shared.writeUInt16LE(DEFLATE, 4);
    shared.writeUInt16LE(NEW_YEAR_1980, 8);
    shared.writeUInt32LE(crc32(data), 10);
    shared.writeUInt32LE(packed.length, 14);
    shared.writeUInt32LE(data.length, 18);
    shared.writeUInt16LE(name.length, 22);
    const place = Buffer.alloc(14);
    place.writeUInt32LE(offset, 10);
    parts.push(Buffer.from("PK\x03\x04", "latin1"), shared, name, packed);
    index.push(Buffer.from("PK\x01\x02", "latin1"), Buffer.from([ZIP_VERSION, 0]), shared, place, name);
    offset += 4 + shared.length + name.length + packed.length;
  }
  const directory = Buffer.concat(index), end = Buffer.alloc(22);
  end.write("PK\x05\x06", "latin1");
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, directory, end]);
}

const built = await run();
rmSync(out, {recursive:true, force:true});
mkdirSync(out, {recursive:true});
const packages = {
  chrome:[join(built, "chrome"), filesIn(join(built, "chrome"))],
  firefox:[join(built, "firefox"), filesIn(join(built, "firefox"))],
  source:[root, SOURCE.flatMap(name => /^[a-z]+$/.test(name) ? filesIn(join(root, name)) : [join(root, name)])],
};
for (const [kind, [base, files]] of Object.entries(packages)) {
  const name = `crosswatch-fetcher-${kind}-${version}.zip`, data = zip(base, files);
  writeFileSync(join(out, name), data);
  console.log(`${name}  ${files.length} files  ${(data.length / 1024).toFixed(0)} KB  sha256 ${createHash("sha256").update(data).digest("hex")}`);
}
writeFileSync(join(out, basename(FIREFOX.updates)), `${JSON.stringify({addons:{[FIREFOX.id]:{updates:[{version, update_link:`https://github.com/crosswatch-app/CrossWatch-Fetcher/releases/download/v${version}/crosswatch-fetcher-firefox-${version}.xpi`}]}}}, null, 2)}\n`);
