# Pokémon Home Tracker

A dependency-free, mobile-first tracker. Every appearance of a Pokémon has its own state per box and per Regular/Shiny view: **Missing → Target → Caught → Home**. The Target view collects the Pokémon you want to focus on next; clicking one there marks it as caught.

## Run it

1. Open this folder in VS Code.
2. Run `npm run images` in the terminal to download all artwork into `images/` and generate 180px WebP thumbnails in `images/thumbs/` (requires Node 18+ and internet access). You can stop and restart it safely.
3. Use the VS Code **Live Server** extension on `index.html`, or run `npm run serve`.

Progress is kept indefinitely in that browser's local storage. Clearing site data or changing the served URL/port can create a separate save. The app itself does not need internet after images have been downloaded.

## Rebuild data

Run `npm run data` after updating `pokemon-species.json`. The importer fetches Pokémon types from PokéAPI and preserves the existing evolution lines while rebuilding `data/pokemon.js`, so it requires internet access.

## Download raw Pokémon data from Bulbapedia

Run `npm run bulbapedia-raw -- --limit:5` to download the next five uncached Pokémon's complete raw wikitext into `data_raw/<pokemon-id>_raw.wiki`. Run it again for the following five, or run `npm run bulbapedia-raw` to download all remaining species. Add `--refresh` to fetch existing files again; with `--limit:5`, this refreshes the first five species. `data_raw/page_urls.json` caches exact article URLs from Bulbapedia's National Dex list, and `data_raw/manifest.json` records each downloaded page's source URL and retrieval time. Requests are spaced at least five seconds apart; temporary server errors are retried. These files are reference data and are not loaded by the app.

Run `npm run data-v2` to build `pokemon_v2.js` solely from the cached wikitext. The comparison file contains only National Dex species with raw files; it reads infobox details, base stats, Pokédex entries, core game locations, and simple evolution chains. Its `games` arrays come only from obtainable rows in each page's Game locations section. The site currently loads `pokemon_v2.js` for preview and adds the existing form boxes from `data/form-boxes.js` until a wiki-based form importer is ready.

In the Dex view, Pokemon Home and All Games I Own use National boxes. Selecting one game shows its numbered regional Pokedex sections and an additional section for obtainable Pokémon that have a Pokédex entry for that game but no number in any of its regional Dexes. Isle of Armor and Crown Tundra require the Sword/Shield Expansion Pass to be marked owned; Kitakami and Blueberry require The Hidden Treasure of Area Zero; Hyperspace requires Mega Dimension. The regional cards share collection status with their National box slots.

The Favourites view stores its selections separately from collection progress and supports starter families, custom groups, regions, types, and existing form groups. Edit `data/favourite-groups.json` to change the custom Groups box; set `"exclude": true` on a group to hide its Pokémon from the Region and Type choosers.

## Customise boxes

Edit `data/pokemon.js`. Box IDs must stay unique. A Pokémon can appear in any number of boxes; its progress remains independent because saves use the box ID, Pokémon form ID, and Regular/Shiny mode together.

Form artwork uses PokéAPI identifiers (for example `rattata-alola`). National Dex entries use the base Pokémon identifier.
