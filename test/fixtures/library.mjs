/* test/fixtures/library.mjs */
/* CrossWatch Fetcher - Made-up Netflix account and title catalogue for the tests */
/* Copyright (c) 2025-2026 CrossWatch / Cenodude (https://github.com/cenodude/CrossWatch) */
const names = (word, count) => Array.from({length:count}, (_, index) => `${word} ${["Dawn", "Tide", "Ember", "Glass", "Hollow", "Signal", "Orchard", "Static", "Harbor", "Winter"][index % 10]}${index > 9 ? ` ${index}` : ""}`);
const show = (id, tmdb, title, local, year, seasons) => ({id, tmdb, title, local, year, seasons:seasons.map((episodes, season) => episodes.map((name, index) => ({id:id * 100 + season * 20 + index, title:name, runtime:2700}))) });

export const shows = [
  show(80100001, 70001, "Northern Static", "Noordelijke ruis", 2017, [names("The", 10), names("A", 8), names("Last", 8)]),
  show(80100002, 70002, "Harbor Lights", "Harbor Lights", 2019, [names("First", 12), names("Second", 12)]),
  show(80100003, 70003, "The Glass Orchard", "De glazen boomgaard", 2021, [names("Red", 8), names("Blue", 8), names("Green", 6)]),
  show(80100004, 70004, "Paper Kingdom", "Papieren koninkrijk", 2015, [names("Fold", 10), names("Crease", 10), names("Tear", 10), names("Ink", 10)]),
  show(80100005, 70005, "Midnight Ferry", "Midnight Ferry", 2022, [names("Pier", 6)]),
  show(80100006, 0, "Garden Quiz Live", "Tuinquiz Live", 2020, [names("Round", 5)]),
  show(80100007, 70007, "Slow Weather", "Traag weer", 2018, [names("Cloud", 10), names("Rain", 10)]),
];
export const movies = [
  {id:80200001, tmdb:[90001], title:"Eastbound", local:"Naar het oosten", year:2016, runtime:6600},
  {id:80200002, tmdb:[90002], title:"The Long Orchard", local:"De lange boomgaard", year:2020, runtime:7200},
  {id:80200003, tmdb:[90003, 90004], title:"Twin", local:"Tweeling", year:0, runtime:5400},
  {id:80200004, tmdb:[90005], title:"Half a Moon", local:"Halve maan", year:2023, runtime:6000, stopped:0.35},
  {id:80200005, tmdb:[90006], title:"Quiet Engines", local:"Stille motoren", year:2011, runtime:6900},
];
const DAY = 86_400_000;

export function history(now = Date.now()) {
  const viewed = [];
  let at = now - 3 * 3_600_000;
  const add = (video, item) => { viewed.push({movieID:video.id, date:at, dateStr:"", ...item}); at -= DAY * 0.7; };
  shows.forEach(row => row.seasons.forEach((episodes, season) => episodes.forEach((episode, index) => add(episode, {
    title:`${row.local}: Seizoen ${season + 1}: "Aflevering ${index + 1}"`, episodeTitle:`Aflevering ${index + 1}`, seasonDescriptor:`Seizoen ${season + 1}`, series:row.id, seriesTitle:row.local}))));
  movies.forEach(movie => add(movie, {title:movie.local}));
  add({id:80300001}, {title:"Trailer: Eastbound"});
  return viewed.sort((left, right) => right.date - left.date);
}

export function details(id, viewed) {
  const seen = new Map(viewed.map(row => [row.movieID, row.date]));
  const movie = movies.find(row => row.id === id);
  if (movie) {
    const offset = seen.has(id) ? Math.round(movie.runtime * (movie.stopped || 0.97)) : 0;
    return {version:"1", video:{id, type:"movie", title:movie.title, year:movie.year || undefined, runtime:movie.runtime, bookmark:{offset, watchedDate:seen.has(id) ? seen.get(id) + offset * 1000 : 0}}};
  }
  const row = shows.find(entry => entry.id === id || entry.seasons.some(list => list.some(episode => episode.id === id)));
  if (id === 80300001) return {version:"1", video:{id, type:"supplemental", title:"Trailer: Eastbound"}};
  if (!row) return null;
  return {version:"1", video:{id:row.id, type:"show", title:row.title, year:row.year, currentEpisode:id === row.id ? row.seasons[0][0].id : id, hiddenEpisodeNumbers:false, seasons:row.seasons.map((episodes, season) => ({
    seq:season + 1, episodes:episodes.map((episode, index) => {
      const offset = seen.has(episode.id) ? Math.round(episode.runtime * (index === 3 && season === 0 && row.id === 80100002 ? 0.4 : 0.96)) : 0;
      return {id:episode.id, seq:index + 1, title:episode.title, runtime:episode.runtime, bookmark:{offset, watchedDate:seen.has(episode.id) ? seen.get(episode.id) + offset * 1000 : 0}};
    }),
  }))}};
}
export const catalogue = () => ({
  shows:shows.filter(row => row.tmdb).map(row => ({tmdb:row.tmdb, title:row.title, year:row.year, seasons:row.seasons.map(list => list.map(episode => episode.title))})),
  movies:movies.flatMap(row => row.tmdb.map((tmdb, index) => ({tmdb, title:row.title, year:(row.year || 2001) + index * 14}))),
});
if (process.argv[2] === "catalogue") process.stdout.write(JSON.stringify(catalogue()));
