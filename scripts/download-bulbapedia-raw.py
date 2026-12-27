#!/usr/bin/env python3
"""Cache each National Dex Pokémon's raw Bulbapedia wikitext."""

import argparse
import json
import re
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "pokemon-species.json"
DESTINATION = ROOT / "data_raw"
MANIFEST = DESTINATION / "manifest.json"
PAGE_URLS = DESTINATION / "page_urls.json"
LIST_URL = "https://bulbapedia.bulbagarden.net/wiki/List_of_Pok%C3%A9mon_by_National_Pok%C3%A9dex_number"
USER_AGENT = "PokemonHomeTrackerRawCache/0.1 (research; 5 second delay)"
RETRYABLE_STATUS = {429, 500, 502, 503, 504}


def save_atomic(path, content):
    temporary = path.with_name(path.name + ".tmp")
    temporary.write_text(content, encoding="utf-8")
    temporary.replace(path)


def select_downloads(species, limit, refresh, destination):
    pending = [pokemon for pokemon in species
               if refresh or not (destination / f"{pokemon['name']}_raw.wiki").exists()]
    return pending[:limit] if limit is not None else pending


def parse_page_urls(html):
    rows = re.findall(r'<tr\b[^>]*>\s*<td\b[^>]*>#(\d+)</td>.*?href="(/wiki/[^\"]+_\(Pok%C3%A9mon\))"',
                      html, re.I | re.S)
    pages = {}
    for number, path in rows:
        title = path.removeprefix("/wiki/")
        pages[int(number)] = f"https://bulbapedia.bulbagarden.net/w/index.php?title={title}&action=raw"
    if len(pages) < 1025:
        raise ValueError(f"National Dex list yielded only {len(pages)} Pokémon page URLs")
    return pages


class Downloader:
    def __init__(self):
        self.last_request = None

    def get(self, url):
        for attempt in range(4):
            if self.last_request is not None:
                time.sleep(max(0, 5 - (time.monotonic() - self.last_request)))
            try:
                self.last_request = time.monotonic()
                with urlopen(Request(url, headers={"User-Agent": USER_AGENT}), timeout=45) as response:
                    return response.read().decode("utf-8")
            except HTTPError as error:
                if error.code not in RETRYABLE_STATUS or attempt == 3:
                    raise
                delay = max(5 * 2 ** attempt, int(error.headers.get("Retry-After", "0"))
                            if error.headers.get("Retry-After", "0").isdigit() else 0)
                print(f"HTTP {error.code}; retrying in {delay}s: {url}", file=sys.stderr, flush=True)
                time.sleep(delay)
            except (URLError, TimeoutError) as error:
                if attempt == 3:
                    raise
                delay = 5 * 2 ** attempt
                print(f"{error}; retrying in {delay}s: {url}", file=sys.stderr, flush=True)
                time.sleep(delay)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--limit", type=int, help="Download the next N uncached Pokémon (or refresh N files)")
    parser.add_argument("--refresh", action="store_true", help="Download existing files again")
    argv = ["--limit=" + arg.split(":", 1)[1] if arg.startswith("--limit:") else arg
            for arg in sys.argv[1:]]
    args = parser.parse_args(argv)
    if args.limit is not None and args.limit < 1:
        parser.error("--limit must be positive")

    species = json.loads(SOURCE.read_text(encoding="utf-8"))["results"]
    dex_numbers = {pokemon["name"]: number for number, pokemon in enumerate(species, 1)}
    DESTINATION.mkdir(exist_ok=True)
    pending = select_downloads(species, args.limit, args.refresh, DESTINATION)
    manifest = json.loads(MANIFEST.read_text(encoding="utf-8")) if MANIFEST.exists() else {}
    if not pending:
        print(f"All {len(species)} species already cached")
        return 0
    downloader = Downloader()
    try:
        if PAGE_URLS.exists():
            page_urls = {int(number): url for number, url in json.loads(PAGE_URLS.read_text(encoding="utf-8")).items()}
        else:
            page_urls = parse_page_urls(downloader.get(LIST_URL))
            save_atomic(PAGE_URLS, json.dumps(page_urls, ensure_ascii=False, indent=2) + "\n")
    except Exception as error:
        print(f"Could not load National Dex page URLs: {error}", file=sys.stderr)
        return 1

    for index, pokemon in enumerate(pending, 1):
        name = pokemon["name"]
        path = DESTINATION / f"{name}_raw.wiki"
        url = page_urls.get(dex_numbers[name])
        if not url:
            print(f"{name}: missing National Dex page URL", file=sys.stderr)
            return 1
        try:
            content = downloader.get(url)
            if not content.strip() or "{{" not in content:
                raise ValueError("response did not look like Pokémon wikitext")
            save_atomic(path, content)
            manifest[name] = {"url": url, "fetchedAt": datetime.now(timezone.utc).isoformat()}
            save_atomic(MANIFEST, json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")
        except Exception as error:
            print(f"{name}: {error} ({url})", file=sys.stderr)
            return 1
        print(f"{index}/{len(pending)} {name}: saved {len(content)} characters", flush=True)

    cached = sum((DESTINATION / f"{pokemon['name']}_raw.wiki").exists() for pokemon in species)
    print(f"Downloaded {len(pending)}; {cached} cached total; {len(species) - cached} remaining")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
