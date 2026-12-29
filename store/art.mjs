/* store/art.mjs */
/* CrossWatch Fetcher - Drawn posters of made-up titles for the store images */
/* Copyright (c) 2025-2026 CrossWatch / Cenodude (https://github.com/cenodude/CrossWatch) */
function random(seed) {
  let state = seed;
  return () => (state = state * 16807 % 2147483647) / 2147483647;
}
const range = (size, make) => Array.from({length:size}, (_, index) => make(index)).join("");
const stops = colours => colours.map((colour, index) => `<stop offset="${index / (colours.length - 1)}" stop-color="${colour}"/>`).join("");
const sky = (...colours) => `<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">${stops(colours)}</linearGradient></defs><rect width="100%" height="100%" fill="url(#sky)"/>`;

function ridge(w, h, top, height, fill, seed, points = 7) {
  const next = random(seed), step = w / (points - 1);
  const line = Array.from({length:points}, (_, index) => [index * step, h * top - next() * h * height]);
  return `<path fill="${fill}" d="M0 ${h}L${line.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}L${w} ${h}Z"/>`;
}

function hills(w, h, top, height, fill, shift) {
  const y = h * top, d = h * height;
  return `<path fill="${fill}" d="M0 ${h}V${y}C${w * (.2 + shift)} ${y - d} ${w * (.35 + shift)} ${y + d} ${w * .6} ${y}S${w * .9} ${y - d} ${w} ${y - d * .3}V${h}Z"/>`;
}

const SCENES = {
  "northern-static"(w, h) {
    const next = random(41), x = w * .68, foot = h * .84, top = h * .3;
    return `${sky("#04121d", "#0b3340", "#1c6a63")}${range(60, () => `<circle cx="${next() * w}" cy="${next() * h * .6}" r="${.5 + next() * 1.3}" fill="#e8fff8" opacity="${.3 + next() * .6}"/>`)}
      ${range(5, index => `<path d="M${-w * .1} ${h * (.2 + index * .07)}C${w * .25} ${h * (.02 + index * .08)} ${w * .5} ${h * (.46 + index * .03)} ${w * 1.1} ${h * (.1 + index * .06)}" fill="none" stroke="${["#5ff0c0", "#3fd6c4", "#74f2a5", "#2ca6b8", "#8af7d0"][index]}" stroke-width="${h * .035}" opacity=".26"/>`)}
      ${ridge(w, h, .84, .16, "#0a2a30", 9)}<g stroke="#02090d" stroke-width="${h * .006}" fill="none"><path d="M${x - h * .06} ${foot}L${x} ${top}L${x + h * .06} ${foot}"/>${range(6, index => { const share = (index + 1) / 7, half = h * .06 * share, y = top + (foot - top) * share; return `<path d="M${x - half} ${y}H${x + half}L${x - half * .82} ${y - h * .055}"/>`; })}</g>
      <circle cx="${x}" cy="${top}" r="${h * .012}" fill="#ff5b4a"/>${range(3, index => `<circle cx="${x}" cy="${top}" r="${h * (.05 + index * .045)}" fill="none" stroke="#ff5b4a" stroke-width="${h * .004}" opacity="${.55 - index * .16}"/>`)}${ridge(w, h, .9, .07, "#02090d", 23, 12)}`;
  },
  "harbor-lights"(w, h) {
    const next = random(77), x = w * .3, sea = h * .7;
    return `${sky("#1f1b46", "#7a3764", "#f08a5d", "#ffc27a")}<circle cx="${w * .7}" cy="${sea - h * .05}" r="${h * .1}" fill="#ffe3ae"/><path d="M${x} ${h * .335}L${w * 1.1} ${h * .16}V${h * .42}Z" fill="#fff0c4" opacity=".3"/>
      <rect y="${sea}" width="${w}" height="${h}" fill="#2a2450"/>${range(26, () => { const y = sea + next() ** 1.4 * h * .28, size = w * (.04 + next() * .16); return `<rect x="${w * .7 + (next() - .5) * w * .5 - size / 2}" y="${y}" width="${size}" height="${h * .006}" rx="2" fill="#ffc98a" opacity="${.25 + next() * .5}"/>`; })}
      <path d="M${x - h * .035} ${sea}L${x - h * .021} ${h * .37}H${x + h * .021}L${x + h * .035} ${sea}Z" fill="#f7ead9"/><path d="M${x - h * .029} ${h * .55}L${x - h * .025} ${h * .47}H${x + h * .025}L${x + h * .029} ${h * .55}Z" fill="#c8404d"/><rect x="${x - h * .018}" y="${h * .315}" width="${h * .036}" height="${h * .055}" fill="#fff3c9"/><path d="M${x - h * .028} ${h * .315}L${x} ${h * .275}L${x + h * .028} ${h * .315}Z" fill="#c8404d"/>
      <path d="M0 ${h}V${sea - h * .02}C${x * .5} ${sea - h * .05} ${x * 1.2} ${sea - h * .03} ${x + h * .13} ${sea + h * .035}C${x} ${h * .85} ${x * .4} ${h * .9} 0 ${h}Z" fill="#14112c"/>`;
  },
  "slow-weather"(w, h) {
    const next = random(13);
    const cloud = (x, y, size, fill) => `<g fill="${fill}"><circle cx="${x}" cy="${y}" r="${size}"/><circle cx="${x + size * 1.1}" cy="${y + size * .25}" r="${size * .8}"/><circle cx="${x - size * 1.1}" cy="${y + size * .3}" r="${size * .7}"/><rect x="${x - size * 1.8}" y="${y + size * .25}" width="${size * 3.7}" height="${size * .78}" rx="${size * .39}"/></g>`;
    return `${sky("#28465f", "#5d8199", "#d9c9a8")}${cloud(w * .72, h * .2, h * .075, "#9db4c0")}${cloud(w * .3, h * .3, h * .11, "#e9e4d6")}<g stroke="#eef4f5" stroke-width="${h * .004}" stroke-linecap="round" opacity=".6">${range(34, () => { const x = w * .3 + (next() - .5) * h * .36, y = h * (.42 + next() * .28); return `<path d="M${x} ${y}l${-h * .01} ${h * .035}"/>`; })}</g>
      ${hills(w, h, .72, .08, "#5f7f6c", 0)}${hills(w, h, .8, .07, "#3d5f56", .12)}${hills(w, h, .9, .05, "#213d3d", -.05)}<g transform="translate(${w * .62} ${h * .755})"><path d="M0 0h${h * .07}v${h * .05}h${-h * .07}z" fill="#f2e6cc"/><path d="M${-h * .01} 0L${h * .035} ${-h * .035}L${h * .08} 0z" fill="#b6533c"/><rect x="${h * .043}" y="${h * .014}" width="${h * .015}" height="${h * .018}" fill="#ffcf6b"/></g>`;
  },
  "the-glass-orchard"(w, h) {
    const tree = (x, foot, size, colours) => `<path d="M${x} ${foot}V${foot - size}" stroke="#3a1f45" stroke-width="${size * .045}"/>${colours.map((fill, index) => { const angle = index / colours.length * Math.PI * 2, cx = x + Math.cos(angle) * size * .2, cy = foot - size * 1.05 + Math.sin(angle) * size * .2, r = size * .36; return `<path d="M${cx} ${cy - r}L${cx + r * .86} ${cy - r * .5}V${cy + r * .5}L${cx} ${cy + r}L${cx - r * .86} ${cy + r * .5}V${cy - r * .5}Z" fill="${fill}" opacity=".62"/>`; }).join("")}`;
    return `${sky("#f7d6c4", "#f2a9a5", "#8f5b8c")}<circle cx="${w * .5}" cy="${h * .36}" r="${h * .17}" fill="#fff1d6" opacity=".85"/>${hills(w, h, .78, .05, "#6a3f70", .05)}${tree(w * .18, h * .8, h * .22, ["#ff8f7a", "#ffc36b", "#e0588b", "#b65aa0"])}${tree(w * .84, h * .79, h * .2, ["#ffc36b", "#ff8f7a", "#d85c9a", "#8f62b8"])}${tree(w * .5, h * .86, h * .36, ["#ff7d73", "#ffbe5c", "#f0608a", "#c14f9a", "#7c5bbd"])}${hills(w, h, .88, .04, "#3a1f45", -.05)}`;
  },
  "paper-kingdom"(w, h) {
    const x = w * .5, y = h * .6, u = h * .035, tower = (at, top, wide) => `<path d="M${x + at * u} ${y}V${y - top * u}h${wide * u}V${y}z"/><path d="M${x + (at - .25) * u} ${y - top * u}l${(wide + .5) * u / 2} ${-u * 1.9}l${(wide + .5) * u / 2} ${u * 1.9}z" fill="#d9503f"/>`;
    return `${sky("#1d4d6e", "#3d86a0", "#f3e3c0")}<circle cx="${w * .74}" cy="${h * .24}" r="${h * .07}" fill="#f8efd8"/>${ridge(w, h, .58, .2, "#6aa5ad", 5, 6)}${ridge(w, h, .68, .14, "#e8d6ab", 31, 6)}<g fill="#fbf4e2">${tower(-3.2, 4, 1.4)}${tower(1.8, 4, 1.4)}${tower(-.9, 6.4, 1.8)}<path d="M${x - 2.4 * u} ${y}v${-2.6 * u}h${4.8 * u}V${y}z"/></g><path d="M${x - .55 * u} ${y}v${-u}a${.55 * u} ${.55 * u} 0 0 1 ${1.1 * u} 0V${y}z" fill="#1d4d6e"/>
      <path d="M0 ${h}V${h * .66}L${w * .2} ${h * .6}H${w * .8}L${w} ${h * .67}V${h}Z" fill="#d98f4e"/>${ridge(w, h, .82, .08, "#b9583f", 17, 8)}${ridge(w, h, .93, .08, "#6e2f33", 59, 7)}`;
  },
};
const NAMES = {"northern-static":["NORTHERN", "STATIC"], "harbor-lights":["HARBOR", "LIGHTS"], "slow-weather":["SLOW", "WEATHER"], "the-glass-orchard":["THE GLASS", "ORCHARD"], "paper-kingdom":["PAPER", "KINGDOM"]};

export function drawing(id, view) {
  const [w, h] = view === "backdrop" ? [1280, 720] : [400, 600];
  const title = view === "backdrop" ? "" : NAMES[id].map((line, index) => `<text x="200" y="${532 + index * 44}" text-anchor="middle" font-family="Georgia, serif" font-size="42" letter-spacing="4" fill="#fff">${line}</text>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${SCENES[id](w, h)}${title}</svg>`;
}
