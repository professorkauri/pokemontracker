#!/usr/bin/env python3
"""Build a comparison Pokémon dataset from cached Bulbapedia wikitext."""

import json
import re
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data_raw"
OUTPUT = ROOT / "pokemon_v2.js"
FORM_LAYOUT = ROOT / "data/form-box-layout.json"
FORM_OUTPUT = ROOT / "data/form-boxes-v2.js"

GAME_NAMES = {
    "Blue (Japan)": "blue-japan", "Red (Japan)": "red-japan", "Green (Japan)": "green-japan",
    "Black 2": "black-2", "White 2": "white-2", "Let's Go Pikachu": "lets-go-pikachu",
    "Let's Go Eevee": "lets-go-eevee", "Legends: Arceus": "legends-arceus",
    "Legends: Z-A": "legends-za", "The Hidden Treasure of Area Zero": "the-hidden-treasure-of-area-zero",
    "Expansion Pass": "expansion-pass", "Mega Dimension": "mega-dimension",
}
EGG_GROUPS = {"Grass": "plant", "Flying": "flying", "Water 1": "water1", "Water 2": "water2",
              "Water 3": "water3", "Human-Like": "humanshape", "No Eggs Discovered": "no-eggs"}
GENDER_CODES = {0: 0, 31: 1, 63: 2, 127: 4, 191: 6, 223: 7, 254: 8, 255: -1}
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
GENERATION_NUMBERS = {name: number for number, name in enumerate(
    ("I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"), 1)}


def slug(text):
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


def evolution_species_id(name):
    name = name.replace("♀", "-f").replace("♂", "-m")
    name = name.replace("'", "").replace("’", "")
    return slug(unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode("ascii"))


def form_key(label):
    return slug(re.sub(r"\s+Form$", "", label, flags=re.IGNORECASE))


def location_form_keys(label):
    breed = re.fullmatch(r"Paldean Form \((.+?) Breeds?\)", label)
    if breed:
        return [form_key(f"Paldean Form ({part} Breed)")
                for part in re.split(r"\s+and\s+|/", breed.group(1))]
    return [form_key(part) for part in re.split(r"\s*/\s*", re.sub(r"\s+(?:Forms?|Formes?|Cloaks?|Styles?|Plumages?|Sizes?)$", "", label))]


def location_is_unobtainable(value):
    return bool(re.fullmatch(r"(?:Unobtainable|Unreleased)(?:\s+\([^()]* (?:Form|Flower)\))?", value.strip(), re.IGNORECASE))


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
        text = re.sub(r"\[\[([^\[\]]+)\]\]", lambda m: (
            m.group(1).split("|")[-1] if "|" in m.group(1) else m.group(1).split("#")[0]), text)

        def replace_template(match):
            name, params = parse_template(match.group(1))
            values = list(params.values())
            if name.lower() == "scpkmn":
                return "Pokémon"
            if name.lower() == "rtn" and values:
                return "Route " + values[0]
            if name.lower() == "pkmn" and values:
                return values[-1]
            if name.lower() in {"p", "pkmn2", "m", "a", "item", "i", "acolor"} and values:
                return values[0]
            if name.lower() in {"dl", "obp", "color2"} and len(values) > 1:
                return values[-1]
            return values[-1] if values else ""

        text = re.sub(r"\{\{([^{}]*)\}\}", replace_template, text)
        if old == text:
            break
    text = re.sub(r"</?[A-Za-z][^>]*>", " ", text)
    text = re.sub(r"'{2,5}", "", text)
    text = text.replace("&nbsp;", " ").replace("&amp;", "&").replace("&rarr;", "→")
    return "\n".join(re.sub(r"\s+", " ", line).strip() for line in text.splitlines() if line.strip())


def category_name(raw, aliases=()):
    choices = re.findall(r"\{\{tt\|([^|{}]+)\|([^{}]+)\}\}", raw)
    if choices:
        selected = next((name for name, label in choices if form_match(label, aliases)), choices[0][0])
    else:
        selected = display(re.split(r"<br\s*/?>", raw, maxsplit=1, flags=re.I)[0])
    selected = re.sub(r"\s*Pokémon$", "", selected).strip()
    return selected + " Pokémon" if selected else ""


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
    gender_code = re.match(r"\d+", box.get("gendercode", ""))
    if gender_code:
        pokemon["genderRate"] = GENDER_CODES.get(int(gender_code.group()), pokemon.get("genderRate"))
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
        pokemon["genus"] = category_name(box["category"])
    return True


def apply_stats(pokemon, source):
    block = section(source, "Stats")
    candidates = []
    cursor = 0
    for raw in templates(block):
        name, params = parse_template(raw)
        if not re.fullmatch(r"(?:Stats|Base\s*Stats(?:\s+with\s+RBY)?)", name, re.I):
            continue
        position = block.find("{{" + raw, cursor)
        if position >= 0:
            candidates.append((position, params))
            cursor = position + len(raw) + 4
    headings = list(re.finditer(r"(?m)^=====([^=\n].*?)=====\s*$", block))
    next_form_heading = next((match.start() for match in headings if candidates and match.start() > candidates[0][0]), len(block))
    first_form_stats = [params for position, params in candidates if position < next_form_heading]
    stats = first_form_stats[-1] if first_form_stats else None
    if candidates and headings and display(headings[0].group(1)).startswith("Version "):
        stats = candidates[-1][1]
    za_override = re.search(r"(?m)^======Pokémon Legends: Z-A======\s*$", block)
    if za_override:
        earlier = [params for position, params in candidates if position < za_override.start()]
        if earlier:
            stats = earlier[-1]
    if not stats:
        return
    keys = {"HP": "hp", "Attack": "attack", "Defense": "defense", "SpAtk": "special-attack",
            "SpDef": "special-defense", "Speed": "speed"}
    parsed = {target: int(stats[key]) for key, target in keys.items() if stats.get(key, "").isdigit()}
    if len(parsed) == 6:
        pokemon["stats"] = parsed


def form_aliases(form, species):
    suffix = form["id"].removeprefix(species["id"] + "-")
    name = form["name"].lower().replace("’", "'").replace(species["name"].lower().replace("’", "'"), "").strip(" :-")
    aliases = {slug(suffix), slug(name)}
    if species["id"] == "minior":
        aliases.add("core")
    regional = {"alola": "alolan", "galar": "galarian", "hisui": "hisuian", "paldea": "paldean"}
    for short, adjective in regional.items():
        if suffix.startswith(short):
            aliases.add(adjective)
            aliases.add(slug(name.replace(adjective, "")))
            if short == "paldea" and "breed" in suffix:
                aliases.discard(adjective)
                aliases.add("paldean-form-" + suffix.removeprefix("paldea-"))
                aliases.add("paldean-" + species["id"])
            if short == "galar" and "standard" in suffix:
                aliases.add("galarian-" + species["id"] + "-standard-mode")
    aliases |= {value.replace("average", "medium").replace("super", "jumbo").replace("size", "variety")
                for value in aliases}
    aliases |= {re.sub(r"-(?:form|forme|cloak|style|plumage|size|flower|breed)$", "", value)
                for value in aliases}
    return {value for value in aliases if value}


def form_match(label, aliases):
    key = slug(display(label))
    return bool(key and any(key == alias or key.startswith(alias + "-")
                            or alias.startswith(key + "-") for alias in aliases))


def form_match_score(label, aliases):
    key = slug(display(label))
    if not key:
        return 0
    if key in aliases:
        return len(key) + 100
    return max((len(alias) for alias in aliases if key.startswith(alias + "-")
                or alias.startswith(key + "-")), default=0)


def apply_form_metadata(form, species, source):
    """Overlay form-specific infobox and stats fields from the species' wiki page."""
    aliases = form_aliases(form, species)
    box = next((parse_template(raw)[1] for raw in templates(source)
                if raw.lstrip().startswith("Pokémon Infobox")), {})
    form_number = max(range(2, 20), key=lambda number: form_match_score(box.get(f"form{number}", ""), aliases))
    if not form_match_score(box.get(f"form{form_number}", ""), aliases):
        form_number = None
    if box.get("category"):
        form["genus"] = category_name(box["category"], aliases)
    if form_number:
        types = [box.get(f"form{form_number}type1"), box.get(f"form{form_number}type2")]
        if types[0]:
            form["types"] = [value.lower() for value in types if value]
        abilities = []
        for key in (f"ability{form_number}-1", f"ability{form_number}-2",
                    f"ability{form_number}-3"):
            if box.get(key):
                abilities.append({"name": slug(box[key]), "hidden": key.startswith("abilityd")})
        if not abilities and box.get("ability2-1") and any(
                value in aliases for value in ("galarian", "alolan", "hisuian", "paldean")):
            abilities.append({"name": slug(re.split(r"[<{]", box["ability2-1"])[0]), "hidden": False})
        for note_key in ("ability1note", "ability2note"):
            for segment in re.split(r"<br\s*/?>", box.get(note_key, ""), flags=re.I):
                caption = re.search(r"\(([^()]*(?:Form|Forme))\)\s*$", display(segment))
                if caption and form_match(caption.group(1), aliases):
                    names = display(segment[:segment.rfind("(")]).split(" or ")
                    if names:
                        abilities = [{"name": slug(name), "hidden": False} for name in names if slug(name)]
        old_caption = box.get("abilityoldcaption", "")
        if box.get("abilityold") and form_match(old_caption, aliases):
            abilities = [{"name": slug(box["abilityold"]), "hidden": False}]
        hidden = next((box[key] for key in ("abilityd", "abilityd2", "abilityd3", "abilityd4")
                       if box.get(key) and any(form_match(part.strip(), aliases)
                                               for part in re.split(r"\s+and\s+|\s*/\s*", box.get(key + "caption", "")))), None)
        if hidden:
            abilities.append({"name": slug(hidden), "hidden": True})
        elif box.get(f"abilityd{form_number}"):
            abilities.append({"name": slug(box[f"abilityd{form_number}"]), "hidden": True})
        if abilities:
            shared = [ability for ability in species.get("abilities", []) if not ability["hidden"]]
            if not any(not ability["hidden"] for ability in abilities):
                abilities = shared + abilities
            if not any(ability["hidden"] for ability in abilities) and not (box.get("abilityold") and form_match(old_caption, aliases)):
                hidden_caption = box.get("abilitydcaption", "")
                if not hidden_caption or any(form_match(part.strip(), aliases)
                                             for part in re.split(r"\s+and\s+|\s*/\s*", display(hidden_caption))):
                    abilities += [ability for ability in species.get("abilities", []) if ability["hidden"]]
            form["abilities"] = abilities
        elif box.get("abilitydcaption") and not form_match(box["abilitydcaption"], aliases):
            form["abilities"] = [ability for ability in species.get("abilities", []) if not ability["hidden"]]
        for source_key, target, scale in ((f"height-m{form_number}", "height", 10),
                                          (f"weight-kg{form_number}", "weight", 10),
                                          (f"catchrate{form_number}", "captureRate", 1)):
            try:
                form[target] = round(float(box[source_key]) * scale)
            except (KeyError, ValueError):
                pass
    block = section(source, "Stats")
    headings = list(re.finditer(r"(?m)^={4,6}([^=\n].*?)={4,6}\s*$", block))
    cursor = 0
    candidates = []
    for raw in templates(block):
        name, params = parse_template(raw)
        if not re.fullmatch(r"(?:Stats|Base\s*Stats(?:\s+with\s+RBY)?)", name, re.I):
            continue
        position = block.find("{{" + raw, cursor)
        if position < 0:
            continue
        cursor = position + len(raw) + 4
        preceding = [heading for heading in headings if heading.start() < position]
        label = display(preceding[-1].group(1)) if preceding else ""
        stats = {target: int(params[key]) for key, target in
                 {"HP": "hp", "Attack": "attack", "Defense": "defense", "SpAtk": "special-attack",
                  "SpDef": "special-defense", "Speed": "speed"}.items() if params.get(key, "").isdigit()}
        if len(stats) == 6:
            candidates.append((label, stats))
    matching_stats = max(((stats, max((len(alias) for alias in aliases
                                       if alias in slug(label) and (slug(label) == alias
                                       or slug(label).startswith(alias + "-")
                                       or slug(label).endswith("-" + alias)
                                       or "-" + alias + "-" in slug(label))), default=0))
                          for label, stats in candidates), key=lambda pair: pair[1], default=(None, 0))
    if matching_stats[1]:
        form["stats"] = matching_stats[0]


def apply_dex_entries(pokemon, source):
    block = section(source, "Pokédex entries")
    entries = {}
    regional = {"national": pokemon["dex"]}
    dex_numbers = {}
    base_form = True
    seen_form = False
    had_entries = False
    had_any_entries = False
    current_form = None
    form_entries = {}
    form_introduced = {}
    base_form_key = None
    generation = ""
    for raw in templates(block):
        name, params = parse_template(raw)
        if name.startswith("Dex/Gen/"):
            base_form = True
            seen_form = False
            had_entries = False
            current_form = None
            generation = params.get("gen", generation)
            for number in range(1, 10):
                region, dex_number = params.get(f"reg{number}"), params.get(f"num{number}")
                if region and dex_number and dex_number.isdigit():
                    regional[REGIONAL_DEX_NAMES.get(region, slug(region))] = int(dex_number)
                    for edition in dex_edition_keys(generation, region, params.get(f"label{number}", "")):
                        dex_numbers[edition] = int(dex_number)
        elif name == "Dex/Form":
            current_form = form_key(params.get("1", ""))
            regional_name = re.fullmatch(r"(alolan|galarian|hisuian|paldean)-" + re.escape(slug(pokemon["name"])), current_form)
            if regional_name:
                current_form = regional_name.group(1)
            form_introduced.setdefault(current_form, GENERATION_NUMBERS.get(generation, 0))
            if base_form_key is None and not seen_form and not had_entries and not had_any_entries:
                base_form_key = current_form
            base_form = current_form == base_form_key
            seen_form = True
        if not re.fullmatch(r"Dex/Entry[1-9]", name) or not params.get("entry"):
            continue
        text = display(params["entry"]).replace("\n", " ")
        if not text:
            continue
        had_entries = True
        had_any_entries = True
        for key in ("v", "v2", "v3", "v4"):
            if params.get(key):
                game = game_id(params[key])
                entry = {"game": game, "text": text}
                if base_form:
                    entries[game] = entry
                if current_form:
                    form_entries.setdefault(current_form, {})[game] = entry
    pokemon["pokedexEntries"] = list(entries.values())
    pokemon["regionalDexNumbers"] = regional
    pokemon["dexNumbers"] = dex_numbers
    pokemon["formData"] = {key: {"pokedexEntries": list(form_entries.get(key, {}).values()),
                                  "introducedGeneration": form_introduced.get(key, 0)}
                           for key in form_introduced}
    pokemon["baseFormKey"] = base_form_key


def apply_locations(pokemon, source):
    block = section(source, "Game locations", stop_at_subheading=True)
    if not block:
        pokemon["locationsByGame"] = {}
        pokemon["games"] = []
        return False
    # The next heading is "In side games"; keep only the core series table.
    locations = {}
    variant_keys = set(pokemon.get("formData", {})) - {pokemon.get("baseFormKey")}
    if pokemon["id"] == "floette":
        variant_keys = {"eternal-flower"}
    unlabelled = []
    labelled_games = set()
    generation = 0

    def add_location(destination, game, value):
        values = destination.setdefault(game, [])
        if value and value not in values:
            values.append(value)

    for raw in templates(block):
        name, params = parse_template(raw)
        if name == "Availability/Gen":
            generation = GENERATION_NUMBERS.get(params.get("gen", ""), generation)
            continue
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
            for line in lines:
                annotations = list(re.finditer(r"\((Paldean Form \([^()]*\)|[^()]*? (?:Forms?|Flowers?|Formes?|Cloaks?|Styles?|Plumages?|Sizes?))\)", line))
                if not annotations:
                    add_location(locations, game, line)
                    unlabelled.append((game, line, generation))
                    continue
                labelled_games.add(game)
                shared_prefix = line[:line.find("(")].strip() if line.find("(") < annotations[0].start() else ""
                previous_end = 0
                for index, annotation in enumerate(annotations):
                    labels = location_form_keys(annotation.group(1))
                    segment = line if len(annotations) == 1 else line[previous_end:annotation.end()]
                    if len(annotations) > 1 and shared_prefix and not index:
                        segment = re.sub(r"^\s*\(", "", segment[len(shared_prefix):])
                    segment = re.sub(r"^[\s,/]*(?:and\s+)?", "", segment).strip(" ,/")
                    if len(annotations) > 1 and shared_prefix:
                        segment = f"{shared_prefix}: {segment}"
                    for alias in labels:
                        matching_key = next((key for key in variant_keys if key == alias
                                             or key.startswith(alias + "-") or alias.startswith(key + "-")), None)
                        destination = (pokemon["formData"][matching_key].setdefault("locationsByGame", {})
                                       if matching_key else locations)
                        add_location(destination, game, segment)
                    previous_end = annotation.end()
    for game, line, game_generation in unlabelled:
        if game in labelled_games:
            continue
        for alias in variant_keys:
            variant = pokemon["formData"][alias]
            if alias in ("alolan", "galarian", "hisuian", "paldean") and game_generation >= variant["introducedGeneration"]:
                add_location(variant.setdefault("locationsByGame", {}), game, line)
    if locations:
        pokemon["locationsByGame"] = locations
        pokemon["games"] = [game for game, values in locations.items()
                            if game != "pal-park" and not all(location_is_unobtainable(value) for value in values)]
        return True
    pokemon["locationsByGame"] = {}
    pokemon["games"] = []
    return False


def evolution_method(raw):
    if not raw:
        return []
    without_icons = re.sub(r"\{\{(?:bag/s|bag)\|[^{}]*\}\}", "", raw, flags=re.IGNORECASE)
    without_icons = re.sub(r"\[\[File:[^\]]+\]\]", "", without_icons, flags=re.IGNORECASE)
    description = display(without_icons).replace("\n", " ").strip(" +")
    description = re.sub(r"\s+", " ", description)
    if not description:
        return []
    level = re.fullmatch(r"Level\s+(\d+)", description, re.IGNORECASE)
    if level:
        return [{"trigger": "level-up", "minLevel": int(level.group(1))}]
    return [{"description": description}]


def evolution_node(params, key):
    name = params.get(key, "")
    if not name:
        return None
    species_id = evolution_species_id(name)
    form = params.get(key.replace("name", "form"), "").lower()
    for label, suffix in (("alolan", "alola"), ("galarian", "galar"),
                          ("hisuian", "hisui"), ("paldean", "paldea")):
        if label in form:
            return f"{species_id}-{suffix}"
    return species_id


def apply_evolution(pokemon, source):
    pokemon["evolutionDetails"] = []
    pokemon["evolutionBranches"] = []
    block = section(source, "Evolution data")
    edges = {}

    def add_edge(start, end, method=None):
        if start and end and start != end:
            methods = edges.setdefault(start, {}).setdefault(end, [])
            for entry in method or []:
                if entry not in methods:
                    methods.append(entry)

    setup_nodes = []
    special_templates = set()
    for raw in templates(block):
        name, params = parse_template(raw)
        if not re.match(r"Evobox", name, re.IGNORECASE):
            continue
        special_templates.add(name.lower())
        if name.lower() == "evobox/setup":
            setup_nodes.append((evolution_species_id(params.get("2", "")), params.get("6", "")))
            continue
        if name.lower() == "evobox/1castoff":
            add_edge(evolution_species_id(params.get("2", "")), evolution_species_id(params.get("8", "")),
                     evolution_method(params.get("6", "")))
            add_edge(evolution_species_id(params.get("2", "")), evolution_species_id(params.get("15", "")),
                     evolution_method(params.get("12", "") + "<br>" + params.get("13", "")))
            continue
        nodes = {key: evolution_node(params, key) for key in params if re.fullmatch(r"name\d+[a-z]?", key)}
        for key, value in params.items():
            match = re.fullmatch(r"evo(\d+)([a-z]?)", key)
            if not match:
                continue
            stage, suffix = int(match.group(1)), match.group(2)
            end = nodes.get(f"name{stage + 1}{suffix}") or nodes.get(f"name{stage + 1}")
            start = nodes.get(f"name{stage}{suffix}") or nodes.get(f"name{stage}")
            if not start and stage == 1:
                start = nodes.get("name1a") or nodes.get("name1b")
            add_edge(start, end, evolution_method(value))
        # Some two-stage templates omit the evo parameter entirely.
        if not any(re.fullmatch(r"evo\d+[a-z]?", key) for key in params):
            add_edge(nodes.get("name1"), nodes.get("name2"))

    if setup_nodes:
        roots = [node for node, stage in setup_nodes if stage.lower() == "unevolved"]
        if roots:
            for node, stage in setup_nodes:
                if node != roots[0] and stage.lower() == "first evolution":
                    add_edge(roots[0], node)
            if roots[0] == "eevee":
                methods = {
                    "vaporeon": "Water Stone", "jolteon": "Thunder Stone", "flareon": "Fire Stone",
                    "espeon": "High friendship during the day", "umbreon": "High friendship at night",
                    "leafeon": "Leaf Stone or level up near a Moss Rock",
                    "glaceon": "Ice Stone or level up near an Ice Rock",
                    "sylveon": "High friendship and a Fairy-type move",
                }
                for target, description in methods.items():
                    if target in {node for node, _ in setup_nodes} and description.split()[0].lower() in block.lower():
                        add_edge("eevee", target, [{"description": description}])

    # These templates contain the pictured species inside their wiki template definition.
    # The relationships below are checked against each page's Evolution data prose.
    special = pokemon["id"]
    if "evobox/feebas" in special_templates and special in {"feebas", "milotic"}:
        add_edge("feebas", "milotic", [{"description": "Level up with high Beauty or trade holding a Prism Scale"}])
    if "evobox/inkay" in special_templates and special in {"inkay", "malamar"}:
        add_edge("inkay", "malamar", [{"description": "Level 30 while holding the console upside down"}])
    if "evobox/grubbin" in special_templates and special in {"grubbin", "charjabug", "vikavolt"}:
        add_edge("grubbin", "charjabug", [{"trigger": "level-up", "minLevel": 20}])
        add_edge("charjabug", "vikavolt", [{"description": "Level up in a special magnetic field or use a Thunder Stone"}])
    if "evobox/applin" in special_templates and special in {"applin", "flapple", "dipplin", "hydrapple", "appletun"}:
        for target, method in (("flapple", "evo1a"), ("dipplin", "evo1b"), ("appletun", "evo1c")):
            chain = next((parse_template(raw)[1] for raw in templates(block)
                          if parse_template(raw)[0].lower() == "evobox/applin"), {})
            add_edge("applin", target, evolution_method(chain.get(method, "")))
        add_edge("dipplin", "hydrapple", evolution_method(chain.get("evo2b", "")))
    if special == "lickitung" and "{{m|Rollout}}" in block:
        add_edge("lickitung", "lickilicky", [{"description": "Level up while knowing Rollout"}])

    targets = {target for children in edges.values() for target in children}
    roots = [node for node in edges if node not in targets]
    branches = []

    def walk(node, branch):
        if node in branch or len(branch) > 12:
            return
        children = edges.get(node, {})
        if not children:
            if len(branch) > 0:
                branches.append(branch + [node])
            return
        for child in children:
            walk(child, branch + [node])

    for root in roots:
        walk(root, [])
    pokemon["evolutionBranches"] = [branch for branch in branches if pokemon["id"] in branch]
    pokemon["evolutionDetails"] = [
        {"to": target, "methods": methods} for target, methods in edges.get(pokemon["id"], {}).items()
    ]
    return branches, edges


def main():
    pokemon_list, no_locations, evolution_graphs = [], [], {}
    for path in sorted(RAW.glob("*_raw.wiki")):
        pokemon = {"id": path.name.removesuffix("_raw.wiki")}
        source = path.read_text(encoding="utf-8")
        if not apply_infobox(pokemon, source):
            raise ValueError(f"Missing Pokémon Infobox in {path.name}")
        apply_stats(pokemon, source)
        apply_dex_entries(pokemon, source)
        evolution_graphs[pokemon["id"]] = apply_evolution(pokemon, source)
        if not apply_locations(pokemon, source):
            no_locations.append(pokemon["id"])
        if pokemon["id"] == "basculin":
            red = pokemon["formData"]["red-striped"]
            pokemon["pokedexEntries"] = list({entry["game"]: entry for entry in
                pokemon["pokedexEntries"] + red["pokedexEntries"]}.values())
            pokemon["locationsByGame"].update(red["locationsByGame"])
            pokemon["games"] = [game for game, places in pokemon["locationsByGame"].items()
                if game != "pal-park" and not all(location_is_unobtainable(place) for place in places)]
        pokemon_list.append(pokemon)
    pokemon_list.sort(key=lambda pokemon: pokemon["dex"])
    if len({pokemon["dex"] for pokemon in pokemon_list}) != len(pokemon_list):
        raise ValueError("Duplicate National Dex numbers in raw files")
    species_ids = {pokemon["id"] for pokemon in pokemon_list}
    parent = {species_id: species_id for species_id in species_ids}

    def species_id(node):
        while node not in species_ids and "-" in node:
            node = node.rsplit("-", 1)[0]
        return node if node in species_ids else None

    def root(node):
        while parent[node] != node:
            parent[node] = parent[parent[node]]
            node = parent[node]
        return node

    for pokemon in pokemon_list:
        for branch in pokemon["evolutionBranches"]:
            members = [species_id(node) for node in branch]
            members = [node for node in members if node]
            for node in members[1:]:
                parent[root(node)] = root(members[0])
    families = {}
    for pokemon in pokemon_list:
        families.setdefault(root(pokemon["id"]), []).append(pokemon["id"])
    evolution_lines = [family for family in families.values() if len(family) > 1]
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
    data = {"boxes": boxes, "games": all_games, "evolutionLines": evolution_lines,
            "gameDexes": {game: [{"id": edition, "label": dex_label(edition)}
                                   for edition in editions]
                          for game, editions in GAME_DEXES.items() if game in all_games}}
    OUTPUT.write_text("// Comparison build from data_raw wikitext only; includes cached National Dex species.\n"
                      "window.POKEMON_DATA = " + json.dumps(data, ensure_ascii=False, indent=2) + ";\n", encoding="utf-8")
    species_by_id = {pokemon["id"]: pokemon for pokemon in pokemon_list}
    layout = json.loads(FORM_LAYOUT.read_text(encoding="utf-8"))
    form_boxes = []
    for box in layout:
        forms = []
        for item in box["pokemon"]:
            base_id = item["id"]
            while base_id not in species_by_id and "-" in base_id:
                base_id = base_id.rsplit("-", 1)[0]
            if base_id not in species_by_id:
                raise ValueError(f"Missing wiki species for form {item['id']}")
            species = species_by_id[base_id]
            form = {**species, **item}
            form.pop("formData", None)
            source = (RAW / f"{base_id}_raw.wiki").read_text(encoding="utf-8")
            apply_form_metadata(form, species, source)
            branches, edges = evolution_graphs[base_id]
            matching_branches = [branch for branch in branches if form["id"] in branch]
            if matching_branches:
                form["evolutionBranches"] = matching_branches
                form["evolutionDetails"] = [
                    {"to": target, "methods": methods}
                    for target, methods in edges.get(form["id"], {}).items()
                ]
            forms.append(form)
        form_boxes.append({"id": box["id"], "title": box["title"], "pokemon": forms})
    FORM_OUTPUT.write_text("// Form box layout from form-box-layout.json; Pokémon data from cached Bulbapedia wikitext.\n"
                           "window.POKEMON_FORM_BOXES = " + json.dumps(form_boxes, ensure_ascii=False, indent=2)
                           + ";\n", encoding="utf-8")
    print(f"Wrote {OUTPUT}: {len(pokemon_list)} raw species in {len(boxes)} boxes")
    print(f"Wrote {FORM_OUTPUT}: {sum(len(box['pokemon']) for box in form_boxes)} wiki-backed forms")
    if no_locations:
        print("No parsed Game locations for: " + ", ".join(no_locations))


if __name__ == "__main__":
    main()
