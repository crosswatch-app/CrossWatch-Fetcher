/* src/netflix.js */
/* CrossWatch Fetcher - Reads the viewing activity and the title details of Netflix */
/* Copyright (c) 2025-2026 CrossWatch / Cenodude (https://github.com/cenodude/CrossWatch) */
import {Problem} from "./gate.js";

const HOST = "https://www.netflix.com";
const PAGE_SIZE = 50;
const PAGES_PER_CHECK = 10;
const TITLES_PER_CHECK = 15;
const ROUTING = '{"path":"/nq/aui/endpoint/%5E1.0.0-web/pathEvaluator","control_tag":"auinqweb"}';
const text = value => typeof value === "string" ? value.trim() : "";
const parse = value => { try { return JSON.parse(value); } catch { return null; } };

export function sessionOf(html) {
  const at = html.indexOf('"userInfo":{"data":{');
  if (at < 0) return null;
  const part = html.slice(at, at + 20_000);
  const read = name => {
    const found = part.match(new RegExp(`"${name}":"((?:[^"\\\\]|\\\\.)*)"`));
    return found ? parse(`"${found[1].replace(/\\x([0-9a-f]{2})/gi, "\\u00$1")}"`) || "" : "";
  };
  const id = read("userGuid");
  return id ? {id, name:read("name")} : null;
}

export function historyEntry(row) {
  const id = row?.movieID, at = Number(row?.date);
  if (!id || !(at > 0)) return null;
  const episode = !!row.series, label = text(row.title);
  const show = episode ? text(row.seriesTitle) || label.split(":")[0].trim() : "";
  return {id:String(id), title_id:String(row.series || id), kind:episode ? "episode" : "movie", title:episode ? text(row.episodeTitle) || label : label,
    show_title:show, season_label:episode ? text(row.seasonDescriptor) : "", started_at:at};
}

const mark = video => ({offset:video.bookmark?.offset ?? null, runtime:video.runtime ?? null, saved_at:video.bookmark?.watchedDate || null});

export function detailsOf(answer, wanted = null) {
  const video = answer?.video;
  if (!video?.id) return null;
  const base = {title:text(video.title), year:video.year || null};
  if (video.type === "movie") return {...base, state:"ok", kind:"movie", source:String(video.id), seasons:[], videos:[{id:String(video.id), season:null, number:null, title:base.title, ...mark(video)}]};
  if (video.type !== "show") return {...base, state:"extra", kind:"", source:String(video.id), seasons:[], videos:[]};
  if (!Array.isArray(video.seasons)) throw new Problem("changed");
  const hidden = video.hiddenEpisodeNumbers === true;
  const videos = video.seasons.flatMap(season => (season.episodes || []).map(episode => ({
    id:String(episode.id), season:hidden ? null : season.seq ?? null, number:hidden ? null : episode.seq ?? null, title:text(episode.title), ...mark(episode),
  })));
  return {...base, state:"ok", kind:"show", source:String(video.id), seasons:hidden ? [] : video.seasons.map(season => ({season:season.seq, count:(season.episodes || []).length})),
    videos:wanted ? videos.filter(entry => entry.saved_at || wanted.includes(entry.id)) : videos};
}

export async function readSession(request) {
  const answer = await request({url:`${HOST}/settings/viewed/`});
  if (answer.status !== 200 || /\/login/i.test(answer.url || "")) return null;
  return sessionOf(answer.text);
}

export async function readDetails(request, id) {
  const answer = await request({url:`${HOST}/nq/website/memberapi/release/metadata?languages=en-US&movieid=${encodeURIComponent(id)}`});
  return answer.status === 200 ? parse(answer.text) : null;
}

async function readPage(ctx, page) {
  const path = encodeURIComponent(`["aui","viewingActivity",${page},${PAGE_SIZE}]`);
  const answer = await ctx.request({
    url:`${HOST}/api/aui/pathEvaluator/web/%5E2.0.0?method=call&callPath=${path}&falcor_server=0.1.0`, method:"POST",
    headers:{"content-type":"application/x-www-form-urlencoded", "x-netflix.request.routing":ROUTING},
    body:`param=${encodeURIComponent(JSON.stringify({guid:ctx.profile.id}))}`,
  });
  ctx.check();
  const value = parse(answer.text)?.jsonGraph?.aui?.viewingActivity?.value;
  if (!Array.isArray(value?.viewedItems)) throw new Problem("changed");
  const items = value.viewedItems.map(historyEntry).filter(Boolean);
  if (value.viewedItems.length && !items.length) throw new Problem("changed");
  return {page, items, count:value.viewedItems.length, total:Number(value.vhSize) || null};
}

async function verify(ctx) {
  const session = await readSession(ctx.request);
  ctx.check();
  if (!session) throw new Problem("login");
  if (session.id !== ctx.profile.id) throw new Problem("profile");
}

async function readHistory(ctx, {mode, page:start, until}) {
  let wants = {}, waiting = [], total = null;
  for (let page = start; ; page++) {
    const row = await readPage(ctx, page);
    total = row.total ?? total;
    const last = !row.count || (total !== null ? (page + 1) * PAGE_SIZE >= total : row.count < PAGE_SIZE)
      || (mode === "recent" && row.items.length > 0 && row.items.at(-1).started_at < until);
    waiting.push({...row, last});
    ctx.progress({step:"history", done:total === null ? null : Math.min((page + 1) * PAGE_SIZE, total), total});
    if (!last && waiting.length < PAGES_PER_CHECK) continue;
    await verify(ctx);
    for (const batch of waiting) {
      const answer = await ctx.send("history", {page:batch.page, total, mode, done:batch.last, items:batch.items});
      wants = answer.wants || {};
    }
    if (last) return wants;
    waiting = [];
  }
}

async function readTitle(ctx, id, videos) {
  let answer = await readDetails(ctx.request, id);
  ctx.check();
  if (!answer?.video?.id && videos[0] !== id) {
    answer = await readDetails(ctx.request, videos[0]);
    ctx.check();
  }
  const {kind, source, ...details} = detailsOf(answer, videos) || {state:"missing", videos:[]};
  return {id, ...details};
}

export async function readNetflix(ctx, plan) {
  await verify(ctx);
  const wants = Object.entries(await readHistory(ctx, plan));
  for (let at = 0; at < wants.length; at += TITLES_PER_CHECK) {
    const titles = [];
    for (const [id, videos] of wants.slice(at, at + TITLES_PER_CHECK)) {
      titles.push(await readTitle(ctx, id, videos));
      ctx.progress({step:"details", done:at + titles.length, total:wants.length});
    }
    await verify(ctx);
    await ctx.send("details", {titles});
  }
}

export async function netflixItem(request, id) {
  const details = detailsOf(await readDetails(request, id));
  if (!details || details.state !== "ok") return null;
  const video = details.videos.find(entry => entry.id === String(id));
  if (!video) return null;
  const movie = details.kind === "movie";
  return {id:String(id), title_id:details.source, kind:movie ? "movie" : "episode", title:movie ? details.title : video.title, show_title:movie ? "" : details.title,
    season:video.season, number:video.number, year:details.year, runtime:video.runtime};
}
