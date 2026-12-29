# test/crosswatch_app.py
# CrossWatch Fetcher - Runs a real CrossWatch with an empty config and a made-up title catalogue
# Copyright (c) 2025-2026 CrossWatch / Cenodude (https://github.com/cenodude/CrossWatch)
from __future__ import annotations

import json
import os
from pathlib import Path
import sys

repo, base, port, catalogue = Path(sys.argv[1]), Path(sys.argv[2]), int(sys.argv[3]), json.loads(Path(sys.argv[4]).read_text(encoding="utf-8"))
os.environ["CONFIG_BASE"] = str(base)
sys.path.insert(0, str(repo))
os.chdir(repo)
base.mkdir(parents=True, exist_ok=True)
if not (base / "config.json").exists():
    extra = json.loads(sys.argv[5]) if len(sys.argv) > 5 else {}
    config = {"crosswatch": {"connected": True, "enabled": True, "auto_snapshot": False}, "tmdb": {"api_key": "test"}, "pairs": [], **extra}
    (base / "config.json").write_text(json.dumps(config), encoding="utf-8")

from cw_platform.config_base import _current_version_norm, update_config

update_config(lambda config: config.setdefault("version", _current_version_norm()))

from services import catalog_lookup, fetcher_match as match


def search(cfg, row, query, *, catalog, **_):
    movie = row["item"]["type"] == "movie"
    wanted = query.casefold()
    found = [entry for entry in catalogue["movies" if movie else "shows"] if wanted in entry["title"].casefold()]
    return {"ok": True, "catalog": "TMDB", "note": "", "results": [{"title": entry["title"], "year": entry["year"], "ids": {"tmdb": str(entry["tmdb"])}, "exact_title": entry["title"].casefold() == wanted,
                         "type": "movie" if movie else "show"} for entry in found]}


def layout(cfg, provider, instance, ids, seasons):
    show = next((entry for entry in catalogue["shows"] if str(entry["tmdb"]) == str(ids.get("tmdb"))), None)
    if not show:
        return {"title": "", "counts": {}, "seasons": {}}
    listed = {number: names for number, names in enumerate(show["seasons"], 1)}
    return {"title": show["title"], "counts": {number: len(names) for number, names in listed.items()},
            "seasons": {number: [{"episode": index, "title": name} for index, name in enumerate(names, 1)] for number, names in listed.items() if number in seasons}}


match.search_candidates = search
match._enrich = lambda cfg, kind, ids: ids
match._catalog_names = lambda cfg, kind, tmdb_id: []
match.SEARCH_INTERVAL = 0
catalog_lookup.show_layout = layout

import crosswatch
from api import metaAPI
from fastapi.responses import Response


def art(request, typ, tmdb_id, **options):
    wide = options["kind"] == "backdrop"
    size = (780, 439) if wide else (342, 513)
    picture = f'<svg xmlns="http://www.w3.org/2000/svg" width="{size[0]}" height="{size[1]}"><rect width="100%" height="100%" fill="hsl({tmdb_id * 47 % 360} 45% 38%)"/></svg>'
    return Response(picture, media_type="image/svg+xml", headers={"Cache-Control": "public, max-age=3600"})


metaAPI.api_tmdb_art = art
from services import interactive_sync_mapping

interactive_sync_mapping.search_candidates = search

crosswatch.main(host=os.environ.get("CW_TEST_HOST", "127.0.0.1"), port=port)
