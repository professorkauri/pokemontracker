#!/usr/bin/env python3
"""Build a comparison Pokémon dataset from cached Bulbapedia wikitext."""

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data_raw"
OUTPUT = ROOT / "pokemon_v2.js"

GAME_NAMES = {
    "Blue (Japan)": "blue-japan", "Red (Japan)": "red-japan", "Green (Japan)": "green-japan",
    "Black 2": "black-2", "White 2": "white-2", "Let's Go Pikachu": "lets-go-pikachu",
    "Let's Go Eevee": "lets-go-eevee", "Legends: Arceus": "legends-arceus",
    "Legends: Z-A": "legends-za", "The Hidden Treasure of Area Zero": "the-hidden-treasure-of-area-zero",
    "Expansion Pass": "expansion-pass", "Mega Dimension": "mega-dimension",
}
EGG_GROUPS = {"Grass": "plant", "Flying": "flying", "Water 1": "water1", "Water 2": "water2",
              "Water 3": "water3", "Human-Like": "humanshape", "No Eggs Discovered": "no-eggs"}
GENDER_CODES = {0: 0, 31: 1, 63: 2, 127: 4, 191: 6, 254: 8, 255: -1}
GAME_DEXES = {
    "red": ["kanto-i"], "blue": ["kanto-i"], "yellow": ["kanto-i"],
    "gold": ["johto-ii"], "silver": ["johto-ii"], "crystal": ["johto-ii"],
    "ruby": ["hoenn-iii"], "sapphire": ["hoenn-iii"], "emerald": ["hoenn-iii"],
    "firered": ["kanto-iii"], "leafgreen": ["kanto-iii"],
    "diamond": ["sinnoh-iv-original"], "pearl": ["sinnoh-iv-original"],
    "platinum": ["sinnoh-iv-platinum"],
    "heartgold": ["johto-iv"], "soulsilver": ["johto-iv"],
    "black": ["unova-v-original"], "white": ["unova-v-original"],
    "black-2": ["unova-v-updated"], "white-2": ["unova-v-updated"],
    "x": ["central-kalos-vi", "coastal-kalos-vi", "mountain-kalos-vi"],
    "y": ["central-kalos-vi", "coastal-kalos-vi", "mountain-kalos-vi"],
    "omega-ruby": ["hoenn-vi"], "alpha-sapphire": ["hoenn-vi"],
    "sun": ["alola-vii-original"], "moon": ["alola-vii-original"],
    "ultra-sun": ["alola-vii-updated"], "ultra-moon": ["alola-vii-updated"],
    "lets-go-pikachu": ["kanto-vii"], "lets-go-eevee": ["kanto-vii"],
    "sword": ["galar-viii", "isle-of-armor-viii", "crown-tundra-viii"],
    "shield": ["galar-viii", "isle-of-armor-viii", "crown-tundra-viii"],
    "expansion-pass": ["isle-of-armor-viii", "crown-tundra-viii"],
    "brilliant-diamond": ["sinnoh-viii"], "shining-pearl": ["sinnoh-viii"],
    "legends-arceus": ["hisui-viii"],
    "scarlet": ["paldea-ix", "kitakami-ix", "blueberry-ix"],
    "violet": ["paldea-ix", "kitakami-ix", "blueberry-ix"],
    "the-hidden-treasure-of-area-zero": ["kitakami-ix", "blueberry-ix"],
    "legends-za": ["lumiose-ix", "hyperspace-ix"],
    "mega-dimension": ["hyperspace-ix"], "pokopia": ["pokopia"],
}
REGIONAL_DEX_NAMES = {"Central Kalos": "kalos-central", "Coastal Kalos": "kalos-coastal",
                      "Mountain Kalos": "kalos-mountain", "Lumiose": "lumiose-city",
                      "Isle of Armor": "isle-of-armor", "Crown Tundra": "crown-tundra"}


def slug(text):
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


def game_id(text, exception=""):
    if text == "Blue" and exception == "(Japan)":
        return "blue-japan"
    return GAME_NAMES.get(text, slug(text))


def dex_edition_keys(generation, region, label):
    if region.startswith("Pokopia"):
        return [slug(region)]
    base = f"{slug(region)}-{generation.lower()}"
    if (generation, region) == ("IV", "Sinnoh"):
        return ["sinnoh-iv-platinum"] if "gameIcon|Pt" in label else ["sinnoh-iv-original", "sinnoh-iv-platinum"]
    if (generation, region) == ("V", "Unova"):
        if "gameIcon|B2" in label or "gameIcon|W2" in label:
            return ["unova-v-updated"]
        return ["unova-v-original"] if "gameIcon|Bl" in label else ["unova-v-original", "unova-v-updated"]
    if (generation, region) == ("VII", "Alola"):
        if "gameIcon|US" in label or "gameIcon|UM" in label:
            return ["alola-vii-updated"]
        return ["alola-vii-original"] if "gameIcon|Su" in label else ["alola-vii-original", "alola-vii-updated"]
    return [base]


def dex_label(edition):
    region = re.sub(r"-(?:i|ii|iii|iv|v|vi|vii|viii|ix)(?:-(?:original|platinum|updated))?$", "", edition)
    return region.replace("-", " ").title()


def templates(source):
    """Yield balanced top-level templates, including those with nested templates."""
    depth = 0
    start = 0
    i = 0
    while i < len(source) - 1:
        pair = source[i:i + 2]
        if pair == "{{":
            if depth == 0:
                start = i + 2
            depth += 1
            i += 2
        elif pair == "}}" and depth:
            depth -= 1
            if depth == 0:
                yield source[start:i]
            i += 2
        else:
            i += 1


def split_top_level(value, separator="|"):
    parts, start, curly, square = [], 0, 0, 0
    i = 0
    while i < len(value):
        pair = value[i:i + 2]
        if pair == "{{":
            curly += 1
            i += 2
        elif pair == "}}" and curly:
            curly -= 1
            i += 2
        elif pair == "[[":
            square += 1
            i += 2
        elif pair == "]]" and square:
            square -= 1
            i += 2
        elif value[i] == separator and not curly and not square:
            parts.append(value[start:i])
            i += 1
            start = i
        else:
            i += 1
    parts.append(value[start:])
    return parts


def parse_template(raw):
    parts = split_top_level(raw)
    params = {}
    for index, part in enumerate(parts[1:], 1):
        if "=" in part:
            key, value = part.split("=", 1)
            params[key.strip()] = value.strip()
        else:
            params[str(index)] = part.strip()
    return parts[0].strip(), params


def display(raw):
    """Render the simple links and templates used inside location and Dex cells."""
    text = re.sub(r"<br\s*/?>", "\n", raw, flags=re.I)
    if "[[Route]]s" in text:
        text = re.sub(r"\{\{rtn\|([^|}]+)(?:\|[^}]*)?\}\}", r"\1", text, flags=re.I)
    for _ in range(8):
        old = text
        text = re.sub(r"\[\[([^\[\]]+)\]\]", lambda m: m.group(1).split("|")[-1].split("#")[0], text)

        def replace_template(match):
            name, params = parse_template(match.group(1))
            values = list(params.values())
            if name.lower() == "rtn" and values:
                return "Route " + values[0]
            if name.lower() == "pkmn" and values:
                return values[-1]
            if name.lower() in {"p", "pkmn2", "m", "a", "item", "i"} and values:
                return values[0]
            if name.lower() in {"dl", "obp", "color2"} and len(values) > 1:
                return values[-1]
            return values[-1] if values else ""

        text = re.sub(r"\{\{([^{}]*)\}\}", replace_template, text)
        if old == text:
            break
    text = re.sub(r"<[^>]+>", " ", text)
    text = re.sub(r"'{2,5}", "", text)
    text = text.replace("&nbsp;", " ").replace("&amp;", "&").replace("&rarr;", "→")
    return "\n".join(re.sub(r"\s+", " ", line).strip() for line in text.splitlines() if line.strip())


def section(source, heading, level=3, stop_at_subheading=False):
    headings = list(re.finditer(r"(?m)^(={2,6})([^=\n].*?)(\1)\s*$", source))
    match = next((candidate for candidate in headings
                  if len(candidate.group(1)) == level and display(candidate.group(2)) == heading), None)
    if not match:
        return ""
    rest = source[match.end():]
    for candidate in re.finditer(r"(?m)^(={2,6})([^=\n].*?)(\1)\s*$", rest):
        heading_level = len(candidate.group(1))
        if heading_level <= level + (1 if stop_at_subheading else 0):
            return rest[:candidate.start()]
    return rest


def apply_infobox(pokemon, source):
    box = next((parse_template(raw)[1] for raw in templates(source)
                if raw.lstrip().startswith("Pokémon Infobox")), None)
    if not box:
        return False
    if not box.get("ndex", "").isdigit() or not box.get("name"):
        raise ValueError("Infobox lacks National Dex number or name")
    pokemon["dex"] = int(box["ndex"])
    pokemon["name"] = box["name"]
    if box.get("type1"):
        pokemon["types"] = [box["type1"].lower()] + ([box["type2"].lower()] if box.get("type2") else [])
    abilities = [{"name": slug(box[key]), "hidden": key == "abilityd"}
                 for key in ("ability1", "ability2", "ability3", "abilityd") if box.get(key)]
    if abilities:
        pokemon["abilities"] = abilities
    for key, target, scale in (("height-m", "height", 10), ("weight-kg", "weight", 10),
                               ("catchrate", "captureRate", 1), ("eggcycles", "hatchCounter", 1)):
        try:
            pokemon[target] = round(float(box[key]) * scale) if scale != 1 else int(box[key])
        except (KeyError, ValueError):
            pass
    if box.get("gendercode", "").isdigit():
        pokemon["genderRate"] = GENDER_CODES.get(int(box["gendercode"]), pokemon.get("genderRate"))
    groups = [EGG_GROUPS.get(box[key], slug(box[key])) for key in ("egggroup1", "egggroup2") if box.get(key)]
    if groups:
        pokemon["eggGroups"] = groups
    if box.get("color"):
        pokemon["colour"] = box["color"].lower()
    if box.get("generation", "").isdigit():
        roman = ("i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix")
        number = int(box["generation"])
        if 1 <= number <= len(roman):
            pokemon["generation"] = "generation-" + roman[number - 1]
    if box.get("category"):
        pokemon["genus"] = display(box["category"]) + " Pokémon"
    return True


def apply_stats(pokemon, source):
    block = section(source, "Stats")
    stats = next((parse_template(raw)[1] for raw in templates(block)
                  if parse_template(raw)[0] in {"Stats", "BaseStats with RBY", "BaseStats"}), None)
    if not stats:
        return
    keys = {"HP": "hp", "Attack": "attack", "Defense": "defense", "SpAtk": "special-attack",
            "SpDef": "special-defense", "Speed": "speed"}
    parsed = {target: int(stats[key]) for key, target in keys.items() if stats.get(key, "").isdigit()}
    if len(parsed) == 6:
        pokemon["stats"] = parsed


def apply_dex_entries(pokemon, source):
    block = section(source, "Pokédex entries")
    entries = {}
    regional = {"national": pokemon["dex"]}
    dex_numbers = {}
    base_form = True
    for raw in templates(block):
        name, params = parse_template(raw)
        if name.startswith("Dex/Gen/"):
            base_form = True
            generation = params.get("gen", "")
            for number in range(1, 10):
                region, dex_number = params.get(f"reg{number}"), params.get(f"num{number}")
                if region and dex_number and dex_number.isdigit():
                    regional[REGIONAL_DEX_NAMES.get(region, slug(region))] = int(dex_number)
                    for edition in dex_edition_keys(generation, region, params.get(f"label{number}", "")):
                        dex_numbers[edition] = int(dex_number)
        elif name == "Dex/Form":
            base_form = params.get("1", "").lower() == pokemon["name"].lower()
        if not base_form:
            continue
        if not re.fullmatch(r"Dex/Entry[1-9]", name) or not params.get("entry"):
            continue
        text = display(params["entry"]).replace("\n", " ")
        if not text:
            continue
        for key in ("v", "v2", "v3", "v4"):
            if params.get(key):
                entries[game_id(params[key])] = {"game": game_id(params[key]), "text": text}
    pokemon["pokedexEntries"] = list(entries.values())
    pokemon["regionalDexNumbers"] = regional
    pokemon["dexNumbers"] = dex_numbers


def apply_locations(pokemon, source):
    block = section(source, "Game locations", stop_at_subheading=True)
    if not block:
        pokemon["locationsByGame"] = {}
        pokemon["games"] = []
        return False
    # The next heading is "In side games"; keep only the core series table.
    locations = {}
    for raw in templates(block):
        name, params = parse_template(raw)
        if not re.fullmatch(r"Availability/Entry[1-9](?:/None)?", name):
            continue
        area = params.get("area", "")
        lines = [line for line in display(area).splitlines() if line]
        if not lines:
            continue
        for key in ("v", "v2", "v3", "v4"):
            if not params.get(key):
                continue
            game = game_id(params[key], params.get("ex", ""))
            values = locations.setdefault(game, [])
            for line in lines:
                if line not in values:
                    values.append(line)
    if locations:
        pokemon["locationsByGame"] = locations
        pokemon["games"] = [game for game, values in locations.items()
                            if game != "pal-park" and not all(value.lower() == "unobtainable" for value in values)]
        return True
    pokemon["locationsByGame"] = {}
    pokemon["games"] = []
    return False


def apply_evolution(pokemon, source):
    pokemon["evolutionDetails"] = []
    pokemon["evolutionBranches"] = []
    block = section(source, "Evolution data")
    chain = next((parse_template(raw)[1] for raw in templates(block)
                  if re.match(r"Evobox-[0-9]+(?:\n|\|)", raw.strip())), None)
    if not chain:
        return
    names = [slug(chain[f"name{index}"]) for index in range(1, 10) if chain.get(f"name{index}")]
    if pokemon["id"] not in names:
        return
    pokemon["evolutionBranches"] = [names]
    index = names.index(pokemon["id"])
    if index + 1 >= len(names):
        return
    method_text = display(chain.get(f"evo{index + 1}", ""))
    level = re.search(r"\bLevel\s+(\d+)\b", method_text)
    methods = [{"trigger": "level-up", "minLevel": int(level.group(1))}] if level else []
    pokemon["evolutionDetails"] = [{"to": names[index + 1], "methods": methods}]


def main():
    pokemon_list, no_locations = [], []
    for path in sorted(RAW.glob("*_raw.wiki")):
        pokemon = {"id": path.name.removesuffix("_raw.wiki")}
        source = path.read_text(encoding="utf-8")
        if not apply_infobox(pokemon, source):
            raise ValueError(f"Missing Pokémon Infobox in {path.name}")
        apply_stats(pokemon, source)
        apply_dex_entries(pokemon, source)
        apply_evolution(pokemon, source)
        if not apply_locations(pokemon, source):
            no_locations.append(pokemon["id"])
        pokemon_list.append(pokemon)
    pokemon_list.sort(key=lambda pokemon: pokemon["dex"])
    if len({pokemon["dex"] for pokemon in pokemon_list}) != len(pokemon_list):
        raise ValueError("Duplicate National Dex numbers in raw files")
    boxes_by_start = {}
    all_games = []
    for pokemon in pokemon_list:
        start = ((pokemon["dex"] - 1) // 30) * 30 + 1
        boxes_by_start.setdefault(start, []).append(pokemon)
        for game in pokemon.get("games", []):
            if game not in all_games:
                all_games.append(game)
    boxes = [{"id": f"dex-{start}-{start + 29}", "title": f"{start}–{start + 29}",
              "pokemon": boxes_by_start[start]} for start in sorted(boxes_by_start)]
    data = {"boxes": boxes, "games": all_games,
            "gameDexes": {game: [{"id": edition, "label": dex_label(edition)}
                                   for edition in editions]
                          for game, editions in GAME_DEXES.items() if game in all_games}}
    OUTPUT.write_text("// Comparison build from data_raw wikitext only; includes cached National Dex species.\n"
                      "window.POKEMON_DATA = " + json.dumps(data, ensure_ascii=False, indent=2) + ";\n", encoding="utf-8")
    print(f"Wrote {OUTPUT}: {len(pokemon_list)} raw species in {len(boxes)} boxes")
    if no_locations:
        print("No parsed Game locations for: " + ", ".join(no_locations))


if __name__ == "__main__":
    main()
