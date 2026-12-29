/* src/toolbar.js */
/* CrossWatch Fetcher - Toolbar icon that shows reading, playing and what needs attention */
/* Copyright (c) 2025-2026 CrossWatch / Cenodude (https://github.com/cenodude/CrossWatch) */
import {api, t} from "./browser.js";
import {SERVICES} from "./services.js";
import {number, playingNow, problemText, readingText, shareOf} from "./state.js";

const NAME = "CrossWatch Fetcher";
const SIZES = [16, 32, 48];
const ATTENTION = new Set(["login", "profile", "changed"]);
const LINKS = {removed:"noteRemoved", update:"noteUpdate"};
const DONE_FOR = 2500;
const FRAME = 120;
const FRAMES = 24;
const PIECE = .22;
const COLOUR = "#7c5cff";
const TRACK = "rgba(128,136,155,.4)";

export function faceOf({plan, status, link, live}, reading, before = null) {
  const on = Object.keys(plan?.services || {}).filter(id => SERVICES[id]);
  const problem = on.find(id => ATTENTION.has(status[id]?.problem));
  const alert = LINKS[link.state] ? t(LINKS[link.state]) : problem ? `${SERVICES[problem].label}: ${problemText(problem, status[problem])}` : "";
  const face = (kind, title, extra = {}) => ({kind, alert:!!alert, title:[alert, title].filter(Boolean).join("\n") || NAME, ...extra});
  const id = reading && on.find(name => status[name]?.reading);
  if (id) return face("reading", `${SERVICES[id].label}: ${readingText(status[id].reading)}`, {id, share:shareOf(status[id].reading), read_at:status[id].read_at});
  if (before?.kind === "reading" && status[before.id]?.read_at && status[before.id].read_at !== before.read_at && !status[before.id].problem) return face("done", "");
  const playing = playingNow(live, plan?.shown);
  if (playing && !playing.paused) return face("playing", `${t("playing")}: ${[playing.title, number(playing)].filter(Boolean).join(" · ")}`);
  return face("idle", "");
}

function arc(canvas, size, width, from, share, colour) {
  canvas.beginPath();
  canvas.arc(size / 2, size / 2, (size - width) / 2, (from - .25) * 2 * Math.PI, (from + share - .25) * 2 * Math.PI);
  canvas.strokeStyle = colour;
  canvas.stroke();
}

export function drawFace(canvas, size, logo, face, turn = 0) {
  canvas.clearRect(0, 0, size, size);
  canvas.imageSmoothingQuality = "high";
  canvas.lineCap = canvas.lineJoin = "round";
  if (face.kind === "playing") {
    const spot = size * .29, middle = size - spot;
    canvas.drawImage(logo, 0, 0, size, size);
    canvas.globalCompositeOperation = "destination-out";
    canvas.beginPath();
    canvas.arc(middle, middle, spot + size * .06, 0, 2 * Math.PI);
    canvas.fill();
    canvas.globalCompositeOperation = "source-over";
    canvas.beginPath();
    canvas.arc(middle, middle, spot, 0, 2 * Math.PI);
    canvas.fillStyle = COLOUR;
    canvas.fill();
    canvas.beginPath();
    canvas.moveTo(middle - spot * .32, middle - spot * .52);
    canvas.lineTo(middle + spot * .58, middle);
    canvas.lineTo(middle - spot * .32, middle + spot * .52);
    canvas.fillStyle = "#fff";
    canvas.fill();
    return;
  }
  const width = canvas.lineWidth = size * .125;
  if (face.kind === "done") {
    arc(canvas, size, width, 0, 1, COLOUR);
    canvas.beginPath();
    canvas.moveTo(size * .31, size * .52);
    canvas.lineTo(size * .45, size * .65);
    canvas.lineTo(size * .69, size * .37);
    canvas.stroke();
    return;
  }
  arc(canvas, size, width, 0, 1, TRACK);
  if (face.share === null) arc(canvas, size, width, turn, PIECE, COLOUR);
  else if (face.share > 0) arc(canvas, size, width, 0, Math.min(1, face.share), COLOUR);
  const inside = size * .62;
  canvas.drawImage(logo, (size - inside) / 2, (size - inside) / 2, inside, inside);
}

async function picture() {
  return createImageBitmap(await (await fetch(api.runtime.getURL("icons/128.png"))).blob());
}

export function createToolbar({load, reading, action = api.action, logo = picture, canvasOf = size => new OffscreenCanvas(size, size).getContext("2d", {willReadFrequently:true})}) {
  let face = null, shown = "", image = null, turn = 0, spin = 0, rest = 0, latest = 0, still = false;
  const quietly = work => Promise.resolve(work).catch(() => {});

  async function show() {
    const key = `${face.kind} ${face.share == null ? turn : Math.round(face.share * 100)}`;
    if (key === shown) return;
    shown = key;
    if (face.kind === "idle") return quietly(action.setIcon({path:{16:"icons/16.png", 32:"icons/32.png"}}));
    image ||= logo();
    const now = face, drawn = await image.catch(() => { image = null; });
    if (!drawn || now !== face) return;
    await quietly(action.setIcon({imageData:Object.fromEntries(SIZES.map(size => {
      const canvas = canvasOf(size);
      drawFace(canvas, size, drawn, now, turn);
      return [size, canvas.getImageData(0, 0, size, size)];
    }))}));
  }

  async function paint() {
    const mine = ++latest;
    const [plan, status, link, live, calm] = await Promise.all([load("plan"), load("status", {}), load("link", {}), load("live", {}, "session"), load("still", false)]);
    if (mine !== latest) return;
    const next = faceOf({plan, status, link, live}, reading(), face);
    if (next.kind === "idle" && rest) next.kind = "done";
    if (next.kind !== "done" || !rest) clearTimeout(rest), rest = 0;
    if (next.kind === "done" && !rest) rest = setTimeout(() => { rest = 0; face = null; paint(); }, DONE_FOR);
    face = next;
    still = calm;
    const turning = face.kind === "reading" && face.share === null && !still;
    if (!turning) clearInterval(spin), spin = turn = 0;
    else if (!spin) spin = setInterval(() => { turn = (Math.round(turn * FRAMES) + 1) % FRAMES / FRAMES; show(); }, FRAME);
    await Promise.all([show(), quietly(action.setTitle({title:face.title})), quietly(action.setBadgeBackgroundColor({color:"#5b6474"})), quietly(action.setBadgeText({text:face.alert ? "!" : ""}))]);
  }

  return {paint};
}
