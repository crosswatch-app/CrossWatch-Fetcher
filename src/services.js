/* src/services.js */
/* CrossWatch Fetcher - Streaming services and the sites they need */
/* Copyright (c) 2025-2026 CrossWatch / Cenodude (https://github.com/cenodude/CrossWatch) */
const service = (label, open, hosts, extra = {}) => ({label, open, hosts, history:false, live:true, tested:false, tab:false, lookup:false, single:false, pages:hosts.map(host => `https://${host}/*`), ...extra});
const both = extra => ({history:true, ...extra});

export const SERVICES = {
  "netflix":service("Netflix", "https://www.netflix.com/", ["*.netflix.com"], both({tested:true})),
  "amazon-prime":service("Prime Video", "https://www.primevideo.com/", ["*.primevideo.com", "*.amazon.com", "*.amazon.co.uk", "*.amazon.de", "*.amazon.co.jp", "*.amazon.com.au"],
    both({lookup:true, pages:["https://*.primevideo.com/*", ...["com", "co.uk", "de", "co.jp", "com.au"].map(end => `https://*.amazon.${end}/*video*`)]})),
  "hbo-max":service("HBO Max", "https://play.hbomax.com/", ["*.hbomax.com", "*.hbo.com"], both({tab:true, lookup:true})),
  "discoveryplus":service("discovery+", "https://www.discoveryplus.com/", ["*.discoveryplus.com"], both({single:true})),
  "viaplay":service("Viaplay", "https://viaplay.com/", ["com", "no", "se", "dk", "fi", "is", "pl", "ee", "lv", "lt"].map(end => `*.viaplay.${end}`), both()),
  "mubi":service("MUBI", "https://mubi.com/", ["*.mubi.com"], both()),
  "crave":service("Crave", "https://www.crave.ca/", ["*.crave.ca", "*.bellmedia.ca"], both({tab:true, pages:["https://*.crave.ca/*"]})),
  "adn":service("ADN", "https://animationdigitalnetwork.com/", ["*.animationdigitalnetwork.com"], both({tab:true})),
  "nrk":service("NRK", "https://tv.nrk.no/", ["*.nrk.no"], both({tab:true, lookup:true, pages:["https://tv.nrk.no/*"]})),
  "tv2-play":service("TV 2 Play", "https://play.tv2.no/", ["*.tv2.no"], both({tab:true, pages:["https://play.tv2.no/*"]})),
  "crunchyroll":service("Crunchyroll", "https://www.crunchyroll.com/", ["*.crunchyroll.com"], both({live:false})),
  "disneyplus":service("Disney+", "https://www.disneyplus.com/", ["*.disneyplus.com"]),
  "apple-tv":service("Apple TV", "https://tv.apple.com/", ["tv.apple.com"]),
  "skyshowtime":service("SkyShowtime", "https://www.skyshowtime.com/", ["*.skyshowtime.com"]),
  "amc-plus":service("AMC+", "https://www.amcplus.com/", ["*.amcplus.com", "*.amcn.com"], {pages:["https://*.amcplus.com/*"]}),
  "hotstar":service("Hotstar", "https://www.hotstar.com/", ["*.hotstar.com"]),
  "kijk-nl":service("Kijk", "https://www.kijk.nl/", ["*.kijk.nl"]),
  "vrtnu-be":service("VRT MAX", "https://www.vrt.be/vrtmax/", ["*.vrt.be", "*.vrtmax.be", "*.vrtnu.be"], {pages:["https://*.vrt.be/vrtmax/*", "https://*.vrt.be/vrtnu/*", "https://*.vrtmax.be/*", "https://*.vrtnu.be/*"]}),
  "vtmgo-be":service("VTM GO", "https://www.vtmgo.be/", ["*.vtmgo.be", "*.vtm.be"], {pages:["https://*.vtmgo.be/*", "https://*.vtm.be/vtmgo/*"]}),
  "goplay-be":service("GoPlay", "https://www.goplay.be/", ["*.goplay.be"]),
  "streamz-be":service("Streamz", "https://www.streamz.be/", ["*.streamz.be"]),
  "go3":service("Go3", "https://go3.lv/", ["*.go3.lv"]),
  "tet-plus":service("Tet TV+", "https://tet.plus/", ["*.tet.plus", "manstv.lattelecom.tv"], {pages:["https://*.tet.plus/*"]}),
  "player-pl":service("Player.pl", "https://player.pl/", ["*.player.pl"]),
  "polsatboxgo-pl":service("Polsat Box Go", "https://polsatboxgo.pl/", ["*.polsatboxgo.pl", "*.polsatgo.pl"]),
  "vidio":service("Vidio", "https://www.vidio.com/", ["*.vidio.com"]),
};

export const originsOf = id => SERVICES[id].hosts.map(host => `https://${host}/*`);

export function belongsTo(id, url) {
  let host;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return false;
    host = parsed.hostname;
  } catch { return false; }
  return !!SERVICES[id]?.hosts.some(pattern => pattern.startsWith("*.") ? host === pattern.slice(2) || host.endsWith(pattern.slice(1)) : host === pattern);
}
