(async () => {
  const DATA = window.POKEMON_DATA;
  const existingBoxIds = new Set(DATA.boxes.map(box => box.id));
  DATA.boxes.push(...(window.POKEMON_FORM_BOXES || []).filter(box => !existingBoxIds.has(box.id)));
  const STORAGE_KEY = 'pokemon-home-tracker-v2';
  const LEGACY_STORAGE_KEY = 'pokemon-home-tracker-v1';
  const FAVOURITES_KEY = 'pokemon-home-tracker-favourites-v1';
  const GAME_FILTER_KEY = 'pokemon-home-tracker-game-filter-v1';
  const FAVOURITE_COLOURS = ['White', 'Grey', 'Black', 'Brown', 'Red', 'Orange', 'Yellow', 'Green', 'Blue', 'Purple', 'Magenta', 'Pink'];
  const STATUS_NAMES = ['missing', 'target', 'caught', 'home'];
  const GAME_CHOICE_ALIASES = {
    'sword-expansion-pass': 'expansion-pass',
    'shield-expansion-pass': 'expansion-pass',
    'the-hidden-treasure-of-area-zero-scarlet': 'the-hidden-treasure-of-area-zero',
    'the-hidden-treasure-of-area-zero-violet': 'the-hidden-treasure-of-area-zero'
  };
  const gameChoiceId = game => GAME_CHOICE_ALIASES[game] || game;
  const DLC_GAME_IDS = new Set(['expansion-pass', 'the-hidden-treasure-of-area-zero', 'mega-dimension']);
  const DLC_DEX_REQUIREMENTS = {
    'isle-of-armor-viii': 'expansion-pass',
    'crown-tundra-viii': 'expansion-pass',
    'kitakami-ix': 'the-hidden-treasure-of-area-zero',
    'blueberry-ix': 'the-hidden-treasure-of-area-zero',
    'hyperspace-ix': 'mega-dimension'
  };
  const GAME_GROUPS = [
    { title: 'Generation 1', regions: [
      ['red', 'red-japan', 'green-japan', 'blue', 'blue-japan', 'yellow']
    ] },
    { title: 'Generation 2', regions: [
      ['gold', 'silver', 'crystal']
    ] },
    { title: 'Generation 3', regions: [
      ['ruby', 'sapphire', 'emerald'], ['firered', 'leafgreen'], ['colosseum', 'xd']
    ] },
    { title: 'Generation 4', regions: [
      ['diamond', 'pearl', 'platinum'], ['heartgold', 'soulsilver', 'pok-walker']
    ] },
    { title: 'Generation 5', regions: [
      ['black', 'white', 'black-2', 'white-2', 'dream-world']
    ] },
    { title: 'Generation 6', regions: [
      ['x', 'y'], ['omega-ruby', 'alpha-sapphire']
    ] },
    { title: 'Generation 7', regions: [
      ['sun', 'moon', 'ultra-sun', 'ultra-moon'], ['lets-go-pikachu', 'lets-go-eevee']
    ] },
    { title: 'Generation 8', regions: [
      ['sword', 'shield', 'expansion-pass'],
      ['brilliant-diamond', 'shining-pearl'], ['legends-arceus']
    ] },
    { title: 'Generation 9', regions: [
      ['scarlet', 'violet', 'the-hidden-treasure-of-area-zero']
    ] },
    { title: 'Generation 10', regions: [
      ['legends-za', 'mega-dimension']
    ] }
  ];
  const REGION_STARTS = new Map([[1, 'Kanto'], [152, 'Johto'], [252, 'Hoenn'], [387, 'Sinnoh'], [494, 'Unova'], [650, 'Kalos'], [722, 'Alola'], [810, 'Galar'], [899, 'Hisui'], [906, 'Paldea']]);
  const FORM_BOX_BY_POKEMON = new Map(DATA.boxes.filter(box => box.id.startsWith('forms-')).flatMap(box => box.pokemon.map(pokemon => [pokemon.id, box.id])));
  const boxesEl = document.querySelector('#boxes');
  const emptyEl = document.querySelector('#empty');
  const searchPanel = document.querySelector('#search-panel');
  const searchInput = document.querySelector('#search-input');
  const dexFilterPanel = document.querySelector('#dex-filter-panel');
  const favouritePanel = document.querySelector('#favourite-panel');
  const dexActions = document.querySelector('#dex-actions');
  const gameFilterSource = document.querySelector('#game-filter-source');
  const manageOwnedGames = document.querySelector('#manage-owned-games');
  const nationalSpecies = DATA.boxes.filter(box => box.id.startsWith('dex-')).flatMap(box => box.pokemon);
  const allPokemon = DATA.boxes.flatMap(box => box.pokemon);
  const NATIONAL_BOX_BY_POKEMON = new Map(DATA.boxes.filter(box => box.id.startsWith('dex-'))
    .flatMap(box => box.pokemon.map(pokemon => [pokemon.id, box.id])));
  const availableGameIds = new Set(allPokemon.flatMap(pokemon => pokemon.games || []).map(gameChoiceId));
  const EVOLUTION_FAMILY_OVERRIDES = new Map([
    ['tyrogue', new Set(['tyrogue', 'hitmonlee', 'hitmonchan', 'hitmontop'])]
  ]);
  const listedGames = DATA.games?.length ? DATA.games.map(gameChoiceId) : [];
  const allGames = listedGames.length
    ? [...new Set([...listedGames.filter(game => availableGameIds.has(game)), ...availableGameIds])]
    : [...availableGameIds].sort();
  const managedGameOrder = [...GAME_GROUPS.flatMap(group => group.regions.flat()),
    ...allGames.filter(game => !GAME_GROUPS.some(group => group.regions.some(region => region.includes(game))))];
  const gameOrder = new Map(managedGameOrder.map((game, index) => [game, index]));
  const speciesIds = new Set(nationalSpecies.map(pokemon => pokemon.id));
  const speciesById = new Map(nationalSpecies.map(pokemon => [pokemon.id, pokemon]));
  const regionalFormKeys = new Set(['alolan', 'galarian', 'hisuian', 'paldean']);
  const defaultEvolutionLineSpecies = new Set(['scatterbug', 'spewpa', 'vivillon', 'pumpkaboo', 'gourgeist']);
  const locationIsObtainable = place => !/^(?:unobtainable|unreleased)(?:\s+\([^()]* (?:form|flower)\))?$/i.test(place.trim());
  for (const box of DATA.boxes.filter(box => box.id.startsWith('forms-'))) {
    for (const form of box.pokemon) {
      const species = speciesById.get(baseSpeciesId(form));
      if (!species) continue;
      const formKey = form.name.toLowerCase().replace(species.name.toLowerCase(), '')
        .replace(/\bform\b/g, '').trim().replace(/\s+/g, '-');
      const taurosBreed = form.id.match(/^tauros-paldea-(combat|blaze|aqua)-breed$/)?.[1];
      const regionalSuffix = form.id.slice(species.id.length + 1).split('-')[0];
      const regionalAlias = { alola: 'alolan', galar: 'galarian', hisui: 'hisuian', paldea: 'paldean' }[regionalSuffix];
      const formDataKeys = Object.keys(species.formData || {});
      const variantKey = taurosBreed ? `paldean-form-${taurosBreed}-breed`
        : regionalAlias && formDataKeys.includes(regionalAlias) ? regionalAlias
        : formDataKeys.find(key => key === formKey)
          || formDataKeys.find(key => formKey && (key.startsWith(`${formKey}-`) || formKey.startsWith(`${key}-`)));
      const variant = variantKey !== species.baseFormKey ? species.formData?.[variantKey] : null;
      const separateForm = Boolean(regionalAlias) || regionalFormKeys.has(formKey) || Boolean(taurosBreed)
        || (species.id === 'floette' && variantKey === 'eternal-flower');
      if (species.id === 'basculin' && variant) {
        const variantGames = new Set(Object.values(species.formData).flatMap(data =>
          (data.pokedexEntries || []).map(entry => entry.game)));
        const sharedEntries = species.pokedexEntries.filter(entry => !variantGames.has(entry.game));
        const labelledGames = new Set(Object.values(species.formData).flatMap(data =>
          Object.keys(data.locationsByGame || {})));
        form.locationsByGame = {
          ...Object.fromEntries(Object.entries(species.locationsByGame)
            .filter(([game]) => !labelledGames.has(game))),
          ...(variant.locationsByGame || {})
        };
        form.games = Object.entries(form.locationsByGame)
          .filter(([game, places]) => game !== 'pal-park' && places.some(locationIsObtainable))
          .map(([game]) => game);
        form.pokedexEntries = [...sharedEntries, ...(variant.pokedexEntries || [])];
        form.dexNumbers = species.dexNumbers;
        form.regionalDexNumbers = species.regionalDexNumbers;
        continue;
      }
      form.locationsByGame = separateForm && variant
        ? variant.locationsByGame || {}
        : { ...species.locationsByGame, ...(variant?.locationsByGame || {}) };
      form.games = Object.entries(form.locationsByGame)
        .filter(([game, places]) => game !== 'pal-park' && places.some(locationIsObtainable))
        .map(([game]) => game);
      form.pokedexEntries = separateForm && variant
        ? variant.pokedexEntries || []
        : [...new Map([...(species.pokedexEntries || []), ...(variant?.pokedexEntries || [])]
          .map(entry => [entry.game, entry])).values()];
      form.dexNumbers = species.dexNumbers;
      form.regionalDexNumbers = species.regionalDexNumbers;
    }
  }
  const favouriteGroups = await loadFavouriteGroups();
  const excludedFavouriteGroupIds = new Set(favouriteGroups.filter(group => group.exclude).flatMap(group => group.pokemon || []));
  const FORM_BOX_REGIONS = new Map(DATA.boxes
    .filter(box => box.id.startsWith('forms-'))
    .map(box => [box.id, box.title.replace(/(?: & Convergent| Forms(?: II)?)$/, '')])
    .filter(([, region]) => [...REGION_STARTS.values()].includes(region)));
  const chooserPokemon = [...new Map(allPokemon.map(pokemon => [pokemon.id, pokemon])).values()]
    .filter(pokemon => pokemon.showInFavourites !== false)
    .sort((first, second) => (first.dex || nationalSpecies.find(pokemon => pokemon.id === baseSpeciesId(first))?.dex || Infinity)
      - (second.dex || nationalSpecies.find(pokemon => pokemon.id === baseSpeciesId(second))?.dex || Infinity));
  const evolutionLineBySpecies = new Map((DATA.evolutionLines || []).flatMap(line => line.map(id => [id, line])));
  let view = 'pokedex';
  let openKey = DATA.boxes.find(box => box.id.startsWith('dex-'))?.id || null;
  let activeMode = 'regular';
  let searchQuery = '';
  let state = loadState();
  let favourites = loadFavourites();
  let gameFilter = loadGameFilter();
  let chooser = null;
  let renderedPanels = new Map();

  function normalizeSearch(value) { return value.trim().toLowerCase().replace(/\s+/g, ' '); }
  function titleCaseGame(id) {
    const labels = {
      'legends-za': 'Legends: Z-A', 'legends-arceus': 'Legends: Arceus',
      'mega-dimension': 'Legends: Z-A DLC: Mega Dimension',
      'expansion-pass': 'Sword/Shield DLC: Expansion Pass',
      'the-hidden-treasure-of-area-zero': 'Scarlet/Violet DLC: The Hidden Treasure of Area Zero',
      'pok-walker': 'Pokéwalker'
    };
    return labels[id] || id.split('-').filter(Boolean).map(word => word[0].toUpperCase() + word.slice(1)).join(' ');
  }
  function nationalBoxHeading() {
    if (view !== 'pokedex' || gameFilter.source === 'all') return 'Pokemon Home (National) Pokedex';
    if (gameFilter.source === 'owned') return 'All Games I Own (National) Pokedex';
    return `${titleCaseGame(gameFilter.source)} Pokedex`;
  }
  function sortGames(games) {
    return [...games].sort((first, second) =>
      (gameOrder.get(gameChoiceId(first)) ?? 9999) - (gameOrder.get(gameChoiceId(second)) ?? 9999)
      || first.localeCompare(second)
    );
  }

  function sortGameEntries(items, gameOf) {
    return [...items].sort((first, second) =>
      (gameOrder.get(gameChoiceId(gameOf(first))) ?? 9999)
      - (gameOrder.get(gameChoiceId(gameOf(second))) ?? 9999));
  }
  async function loadFavouriteGroups() {
    try {
      const response = await fetch('data/favourite-groups.json', { cache: 'no-cache' });
      if (!response.ok) throw new Error(`Failed to load favourite groups: ${response.status}`);
      return await response.json();
    } catch {
      return DATA.favouriteGroups || [];
    }
  }
  function loadFavourites() {
    try {
      const saved = JSON.parse(localStorage.getItem(FAVOURITES_KEY)) || {};
      return {
        regular: saved.regular || {},
        shiny: saved.shiny || {},
        seen: { regular: saved.seen?.regular || {}, shiny: saved.seen?.shiny || {} }
      };
    } catch { return { regular: {}, shiny: {}, seen: { regular: {}, shiny: {} } }; }
  }
  function saveFavourites() { localStorage.setItem(FAVOURITES_KEY, JSON.stringify(favourites)); }
  function loadGameFilter() {
    try {
      const saved = JSON.parse(localStorage.getItem(GAME_FILTER_KEY)) || {};
      const owned = Array.isArray(saved.owned) ? sortGames([...new Set(saved.owned.map(gameChoiceId).filter(game => allGames.includes(game)))]) : [];
      const legacySpecific = owned.includes(gameChoiceId(saved.specific)) && !DLC_GAME_IDS.has(gameChoiceId(saved.specific))
        ? gameChoiceId(saved.specific) : '';
      const legacyDisabled = saved.enabled === false;
      const source = legacyDisabled
        ? 'all'
        : saved.source === 'specific'
        ? legacySpecific || 'owned'
        : saved.source === 'owned'
          ? 'owned'
          : DLC_GAME_IDS.has(gameChoiceId(saved.source))
            ? 'owned'
          : allGames.includes(gameChoiceId(saved.source)) && !DLC_GAME_IDS.has(gameChoiceId(saved.source))
            ? gameChoiceId(saved.source)
            : 'all';
      return {
        source,
        owned,
        missingOnly: Boolean(saved.missingOnly)
      };
    }
    catch {
      return { source: 'all', owned: [], missingOnly: false };
    }
  }
  function saveGameFilter() { localStorage.setItem(GAME_FILTER_KEY, JSON.stringify(gameFilter)); }
  function regionForDex(dex) {
    let region = null;
    for (const [start, name] of REGION_STARTS) {
      if (dex >= start) region = name;
      else break;
    }
    return region;
  }
  function regionsInPokemon(pokemon) {
    return [...new Set(pokemon.map(entry => regionForDex(entry.dex)).filter(Boolean))];
  }
  function regionForPokemon(pokemon) {
    return pokemon.region
      || regionForDex(pokemon.dex)
      || FORM_BOX_REGIONS.get(FORM_BOX_BY_POKEMON.get(pokemon.id))
      || regionForDex(nationalSpecies.find(species => species.id === baseSpeciesId(pokemon))?.dex);
  }
  function baseSpeciesId(pokemon) {
    const candidates = [pokemon.id, pokemon.imageId].filter(Boolean);
    for (const candidate of candidates) {
      const parts = candidate.split('-');
      while (parts.length) {
        const id = parts.join('-');
        if (speciesIds.has(id)) return id;
        parts.pop();
      }
    }
    return pokemon.id;
  }
  function nationalDexNumber(pokemon) {
    return pokemon.dex ?? nationalSpecies.find(species => species.id === baseSpeciesId(pokemon))?.dex;
  }

  function searchMatcher(query) {
    const directQuery = normalizeSearch(query);
    const evolutionMatches = new Set();
    for (const pokemon of allPokemon) {
      if (normalizeSearch(pokemon.name) !== directQuery) continue;
      const speciesId = baseSpeciesId(pokemon);
      for (const lineSpecies of evolutionLineBySpecies.get(speciesId) || [speciesId]) evolutionMatches.add(lineSpecies);
    }
    return pokemon => pokemon.name.toLowerCase().includes(directQuery) || evolutionMatches.has(baseSpeciesId(pokemon));
  }

  function loadState() {
    try {
      const currentSave = localStorage.getItem(STORAGE_KEY);
      const saved = JSON.parse(currentSave || localStorage.getItem(LEGACY_STORAGE_KEY)) || {};
      const legacySave = !currentSave && localStorage.getItem(LEGACY_STORAGE_KEY);
      let migrated = false;
      if (legacySave) {
        for (const savedKey of Object.keys(saved)) saved[savedKey] += 1;
        migrated = true;
      }
      for (const savedKey of Object.keys(saved)) {
        const [boxId, pokemonId, mode] = savedKey.split('|');
        const targetBoxId = FORM_BOX_BY_POKEMON.get(pokemonId);
        if (!boxId.startsWith('forms-') || !targetBoxId || targetBoxId === boxId) continue;
        const newKey = key(targetBoxId, pokemonId, mode);
        if (!(newKey in saved)) saved[newKey] = saved[savedKey];
        delete saved[savedKey];
        migrated = true;
      }
      if (migrated) localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
      return saved;
    }
    catch { return {}; }
  }
  function saveState() { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); updateCounts(); }
  function key(boxId, pokemonId, mode) {
    return `${boxId.startsWith('game-') ? NATIONAL_BOX_BY_POKEMON.get(pokemonId) || boxId : boxId}|${pokemonId}|${mode}`;
  }
  function getStatus(boxId, pokemonId, mode) { return state[key(boxId, pokemonId, mode)] || 0; }
  function syncModeControls() {
    document.querySelectorAll('.mode-control [data-mode]').forEach(button => {
      button.classList.toggle('active', button.dataset.mode === activeMode);
    });
  }
  function activeFilterGames() {
    if (gameFilter.source === 'all') return null;
    return gameFilter.source === 'owned' ? gameFilter.owned : [gameFilter.source];
  }
  function pokemonAvailableInSelectedGames(pokemon) {
    const games = activeFilterGames();
    if (games === null) return true;
    const dlcSources = {
      sword: ['expansion-pass', 'sword-expansion-pass'],
      shield: ['expansion-pass', 'shield-expansion-pass'],
      scarlet: ['the-hidden-treasure-of-area-zero', 'the-hidden-treasure-of-area-zero-scarlet'],
      violet: ['the-hidden-treasure-of-area-zero', 'the-hidden-treasure-of-area-zero-violet'],
      'legends-za': ['mega-dimension']
    };
    const dlcForGame = {
      sword: 'expansion-pass', shield: 'expansion-pass',
      scarlet: 'the-hidden-treasure-of-area-zero', violet: 'the-hidden-treasure-of-area-zero',
      'legends-za': 'mega-dimension'
    };
    return games.length > 0 && games.some(game => {
      const sources = [game];
      if (DLC_GAME_IDS.has(game)) {
        if (game === 'expansion-pass') sources.push('sword-expansion-pass', 'shield-expansion-pass');
        if (game === 'the-hidden-treasure-of-area-zero') sources.push(
          'the-hidden-treasure-of-area-zero-scarlet', 'the-hidden-treasure-of-area-zero-violet');
      } else if (gameFilter.owned.includes(dlcForGame[game])) {
        sources.push(...(dlcSources[game] || []));
      }
      return sources.some(source => {
        if (!pokemon.games?.includes(source)) return false;
        const locations = pokemon.locationsByGame?.[source] || [];
        return !locations.length || locations.some(locationIsObtainable);
      });
    });
  }
  function pokemonPassesDexVisibilityFilter(box, pokemon) {
    return !gameFilter.missingOnly || getStatus(box.id, pokemon.id, activeMode) < 2;
  }
  function imagePath(pokemonId, mode) { return `images/thumbs/${mode}/${pokemonId}.webp`; }
  function artworkPath(pokemonId, mode) { return `images/${mode}/${pokemonId}.png`; }
  function imageSources(pokemon, mode) {
    const ids = [...new Set([pokemon.id, pokemon.imageId].filter(Boolean))];
    return [...ids.map(id => imagePath(id, mode)), ...ids.map(id => artworkPath(id, mode))];
  }
  function imageMarkup(pokemon, mode, attributes = '') {
    const [src, ...fallbacks] = imageSources(pokemon, mode);
    const fallbackAttr = fallbacks.length ? ` data-fallback-srcs="${fallbacks.join('|')}"` : '';
    return `<img src="${src}"${fallbackAttr} loading="lazy" decoding="async" ${attributes}>`;
  }
  function addImageFallbacks(parent) {
    parent.querySelectorAll('img[data-fallback-srcs]').forEach(img => {
      img.onerror = () => {
        const [next, ...rest] = (img.dataset.fallbackSrcs || '').split('|').filter(Boolean);
        if (!next) {
          img.onerror = null;
          return;
        }
        img.dataset.fallbackSrcs = rest.join('|');
        img.src = next;
      };
    });
  }
  function pokemonById(id) { return chooserPokemon.find(pokemon => pokemon.id === id); }
  function favouriteValue(slot) { return favourites[activeMode][slot]; }
  function isColourFavourite(pokemonId) {
    return FAVOURITE_COLOURS.some(colour => favourites[activeMode][`colour-${colour.toLowerCase()}`] === pokemonId);
  }
  function newCandidates(slot, candidates) {
    const seen = favourites.seen[activeMode][slot] || {};
  
    return candidates.filter(pokemon =>
      isCollected(pokemon) &&
      !seen[pokemon.id]
    );
  }
  function isCollected(pokemon) {
    return DATA.boxes.some(box => box.pokemon.some(entry => entry.id === pokemon.id && getStatus(box.id, entry.id, activeMode) >= 2));
  }
  function saveFavourite(slot, pokemon) {
    if (pokemon) favourites[activeMode][slot] = pokemon.id;
    else delete favourites[activeMode][slot];
    saveFavourites();
  }

  function favouriteChoicesWithNewPokemonCount() {
    const choices = [];

    for (const group of favouriteGroups) {
      choices.push([`group-${group.id}`, candidateList('group', group.id)]);
    }
    for (const region of new Set(REGION_STARTS.values())) {
      choices.push([`region-${region.toLowerCase()}`, candidateList('region', region)]);
    }
    for (const type of new Set(allPokemon.map(pokemon => pokemon.types?.[0]).filter(Boolean))) {
      choices.push([`type-${type}`, candidateList('type', type)]);
    }
    const colourCandidates = candidateList('colour');
    for (const colour of FAVOURITE_COLOURS) {
      choices.push([`colour-${colour.toLowerCase()}`, colourCandidates]);
    }

    return choices.filter(([slot, candidates]) => newCandidates(slot, candidates).length > 0).length;
  }

  function updateCounts() {
    const values = Object.values(state);
    const targetCount = values.filter(value => value === 1).length;
    const transferCount = values.filter(value => value === 2).length;
    const favouriteCount = favouriteChoicesWithNewPokemonCount();
    const total = DATA.boxes.reduce((sum, box) => sum + box.pokemon.length, 0);
    const regularHome = DATA.boxes.reduce((sum, box) => sum + box.pokemon.filter(p => getStatus(box.id, p.id, 'regular') === 3).length, 0);
    const shinyHome = DATA.boxes.reduce((sum, box) => sum + box.pokemon.filter(p => getStatus(box.id, p.id, 'shiny') === 3).length, 0);
    const regularProgress = document.querySelector('#regular-progress');
    const shinyProgress = document.querySelector('#shiny-progress');
    regularProgress.max = total; regularProgress.value = regularHome;
    shinyProgress.max = total; shinyProgress.value = shinyHome;
    document.querySelector('#regular-home-count').textContent = `${regularHome} / ${total}`;
    document.querySelector('#shiny-home-count').textContent = `${shinyHome} / ${total}`;
    for (const [selector, count] of [
      ['#target-count', targetCount],
      ['#transfer-count', transferCount],
      ['#favourites-count', favouriteCount]
    ]) {
      const badge = document.querySelector(selector);
      badge.textContent = count;
      badge.hidden = count === 0;
    }
  }

  function statusIcon(status) {
    if (status === 1) return '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="7.5"></circle><circle cx="12" cy="12" r="3"></circle><path d="M12 2v3M12 19v3M2 12h3M19 12h3"></path></svg>';
    if (status === 2) return '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 4v12"></path><path d="m7.5 8.5 4.5-4.5 4.5 4.5"></path><path d="M5 15.5v2.25A2.25 2.25 0 0 0 7.25 20h9.5A2.25 2.25 0 0 0 19 17.75V15.5"></path></svg>';
    if (status === 3) return '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m5.5 12.5 4 4 9-9"></path></svg>';
    return '';
  }

  function updateCardVisual(button, pokemon, status, favouriteMode = false, mode = activeMode) {
    const region = REGION_STARTS.get(pokemon.dex);
    const statusName = STATUS_NAMES[status];
    button.className = `pokemon ${statusName}`;
    button.classList.toggle('favourite', favouriteMode && favourites[mode][pokemon.id]);
    button.dataset.label = pokemon.name;
    button.title = `${pokemon.name}: ${statusName}`;
    button.setAttribute('aria-label', button.title);
    button.innerHTML = `${region ? `<div class="region-pill">${region}</div>` : ''}${favouriteMode ? '<span class="favourite-mark" aria-hidden="true">★</span>' : ''}<span class="status">${statusIcon(status)}</span>${imageMarkup(pokemon, mode, 'alt=""')}<small>${pokemon.name}</small>`;
    addImageFallbacks(button);
  }

  function refreshBoxMeta(section, box) {
    const boxMeta = section.querySelector('.box-meta');
    if (!boxMeta) return;
    const regularHome = box.pokemon.filter(p => getStatus(box.id, p.id, 'regular') === 3).length;
    const shinyHome = box.pokemon.filter(p => getStatus(box.id, p.id, 'shiny') === 3).length;
    const visiblePokemon = section.querySelectorAll('.pokemon-grid .pokemon').length;
    const existingMatchCount = boxMeta.querySelector('.match-count');
    const matchMeta = existingMatchCount ? `<span class="match-count">${visiblePokemon} match${visiblePokemon === 1 ? '' : 'es'}</span>` : '';
    boxMeta.innerHTML = `${matchMeta}${progressDonut('regular', regularHome, box.pokemon.length)}${progressDonut('shiny', shinyHome, box.pokemon.length)}`;
  }

  function refreshVisibleBoxMeta(box) {
    boxesEl.querySelectorAll('.box').forEach(section => {
      if (section.dataset.boxId === box.id) refreshBoxMeta(section, box);
    });
  }

  function removeEmptySection(section) {
    if (section.querySelector('.pokemon-grid .pokemon')) return;
    const heading = section.previousElementSibling;
    const next = section.nextElementSibling;
    section.remove();
    if (heading?.classList.contains('box-section-title') && (!next || next.classList.contains('box-section-title'))) heading.remove();
  }

  function removeQueueSectionWithoutMatches(section, queueStatus) {
    if (queueStatus === null) return;
    const selector = queueStatus === 1 ? '.pokemon.target' : '.pokemon.caught';
    if (section.querySelector(selector)) return;
    const heading = section.previousElementSibling;
    const next = section.nextElementSibling;
    section.remove();
    if (heading?.classList.contains('box-section-title') && (!next || next.classList.contains('box-section-title'))) heading.remove();
  }

  function syncEmptyState() {
    const hasBoxes = boxesEl.querySelector('.box') !== null;
    const hasSearchQuery = normalizeSearch(searchQuery) !== '';
    emptyEl.hidden = hasBoxes || (view === 'search' && !hasSearchQuery);
  }

  function closeStatusMenu() {
    const menu = document.querySelector('#pokemon-status-menu');
    menu?.dismissListeners?.();
    menu?.remove();
    document.querySelector('#pokemon-status-backdrop')?.remove();
  }

  function showStatusMenu(button, box, pokemon, mode) {
    closeStatusMenu();
    const backdrop = document.createElement('div');
    backdrop.id = 'pokemon-status-backdrop';
    backdrop.className = 'pokemon-status-backdrop';
    backdrop.addEventListener('pointerdown', event => { event.preventDefault(); event.stopPropagation(); });
    backdrop.addEventListener('pointerup', event => { event.preventDefault(); event.stopPropagation(); });
    backdrop.addEventListener('click', event => { event.preventDefault(); event.stopPropagation(); closeStatusMenu(); });
    backdrop.addEventListener('contextmenu', event => { event.preventDefault(); closeStatusMenu(); });
    document.body.append(backdrop);
    const menu = document.createElement('div');
    menu.id = 'pokemon-status-menu';
    menu.className = 'pokemon-status-menu';
    menu.setAttribute('role', 'group');
    menu.setAttribute('aria-label', `Set ${pokemon.name} status`);
    const current = getStatus(box.id, pokemon.id, mode);
    menu.innerHTML = STATUS_NAMES.map((name, index) => `<button type="button" class="pokemon-status-option ${name}${index === current ? ' selected' : ''}" data-status="${index}" aria-label="${name}" aria-pressed="${index === current}"><span class="status">${index === 0 ? '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6 6 18"/></svg>' : statusIcon(index)}</span><span>${name}</span></button>`).join('');
    document.body.append(menu);
    const rect = button.getBoundingClientRect();
    const menuRect = menu.getBoundingClientRect();
    menu.style.left = `${Math.max(8, Math.min(window.innerWidth - menuRect.width - 8, rect.left + rect.width / 2 - menuRect.width / 2))}px`;
    menu.style.top = `${Math.max(8, rect.top >= menuRect.height + 12 ? rect.top - menuRect.height - 8 : Math.min(window.innerHeight - menuRect.height - 8, rect.bottom + 8))}px`;
    const dismiss = event => { if (event.key === 'Escape') closeStatusMenu(); };
    menu.dismissListeners = () => {
      document.removeEventListener('keydown', dismiss, true);
    };
    document.addEventListener('keydown', dismiss, true);
    menu.querySelectorAll('[data-status]').forEach(option => option.addEventListener('click', () => {
      const status = Number(option.dataset.status);
      if (status === 0) delete state[key(box.id, pokemon.id, mode)];
      else state[key(box.id, pokemon.id, mode)] = status;
      saveState();
      closeStatusMenu();
      render();
      if (button.closest('#pokemon-info-modal')) {
        button.className = `pokemon ${STATUS_NAMES[status]}`;
        button.querySelector('.status').innerHTML = statusIcon(status);
        button.setAttribute('aria-label', `${mode} status: ${STATUS_NAMES[status]}`);
      }
    }));
    menu.querySelector('[data-status]')?.focus();
  }

  function bindStatusMenu(button, box, pokemon, mode, openOnClick = false) {
    let timer = null;
    let pressed = false;
    let originX = 0;
    let originY = 0;
    button.addEventListener('pointerdown', event => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      originX = event.clientX;
      originY = event.clientY;
      pressed = false;
      timer = window.setTimeout(() => {
        timer = null;
        pressed = true;
        showStatusMenu(button, box, pokemon, mode);
      }, 550);
    });
    const cancel = () => { if (timer !== null) window.clearTimeout(timer); timer = null; };
    button.addEventListener('pointermove', event => {
      if (Math.hypot(event.clientX - originX, event.clientY - originY) > 8) cancel();
    });
    button.addEventListener('pointerup', cancel);
    button.addEventListener('pointercancel', cancel);
    button.addEventListener('contextmenu', event => { event.preventDefault(); cancel(); pressed = true; showStatusMenu(button, box, pokemon, mode); });
    button.addEventListener('click', event => {
      if (pressed) { pressed = false; event.preventDefault(); return; }
      if (openOnClick) showStatusMenu(button, box, pokemon, mode);
      else showPokemonInfo(pokemon, mode, box);
    });
  }

  function closePokemonInfo() {
    document.querySelector('#pokemon-info-modal')?.remove();
  }

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>\"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));
  }

  function typeBadgeMarkup(types = []) {
    return types.length
      ? `<div class="pokemon-info-types" aria-label="Types">${types.map(type => `<span class="type-badge"><img class="type-badge-main" src="images/types/scarlet-violet/${type}.png" alt="${titleCaseGame(type)} type" loading="lazy"></span>`).join('')}</div>`
      : '<p class="pokemon-info-types">Type information unavailable</p>';
  }

  function ownedGameEntriesMarkup(items, gameOf, rowMarkup, emptyMessage) {
    if (!items.length) return `<p>${emptyMessage}</p>`;
    const owned = new Set(gameFilter.owned);
    const ownedItems = items.filter(item => owned.has(gameChoiceId(gameOf(item))));
    const unownedItems = items.filter(item => !owned.has(gameChoiceId(gameOf(item))));
    return `${ownedItems.length ? ownedItems.map(rowMarkup).join('') : '<p>No entries for games you own.</p>'}`
      + (unownedItems.length
        ? `<button type="button" class="pokemon-info-unowned-toggle" aria-expanded="false">${unownedItems.length} Other Unowned Games</button><div class="pokemon-info-unowned-games" hidden>${unownedItems.map(rowMarkup).join('')}</div>`
        : '');
  }

  function regionalDexNumberMarkup(pokemon, game) {
    const species = pokemon.dexNumbers ? pokemon : nationalSpecies.find(entry => entry.id === baseSpeciesId(pokemon)) || pokemon;
    const numbers = species.dexNumbers || {};
    const editions = DATA.gameDexes?.[gameChoiceId(game)] || [];
    const matches = editions.filter(edition => numbers[edition.id] != null)
      .map(edition => ({ label: edition.label, number: numbers[edition.id] }));
    if (gameChoiceId(game) === 'pokopia') {
      for (const [edition, number] of Object.entries(numbers)) {
        if (edition !== 'pokopia' && edition.startsWith('pokopia-')) {
          matches.push({ label: titleCaseGame(edition.slice('pokopia-'.length)), number });
        } else if (edition === 'pokopia') {
          matches.push({ label: 'Pokopia', number });
        }
      }
    }
    if (!matches.length) return '<span class="pokemon-info-entry-number" aria-label="No regional Pokédex number">—</span>';
    return `<span class="pokemon-info-entry-number" title="${escapeHtml(matches.map(match => `${match.label} Pokédex`).join(', '))}">${matches.map(match => `<span>${matches.length > 1 ? `${escapeHtml(match.label)} ` : ''}#${escapeHtml(match.number)}</span>`).join('')}</span>`;
  }

  function findPokemonBox(pokemonId) {
    const box = DATA.boxes.find(candidate => candidate.pokemon.some(entry => entry.id === pokemonId));
    return box ? { box, pokemon: box.pokemon.find(entry => entry.id === pokemonId) } : null;
  }

  function evolutionMethodLabel(methods = []) {
    return methods.map(method => {
      const parts = [];
      if (method.trigger === 'level-up') parts.push('Level up');
      else if (method.trigger) parts.push(titleCaseGame(method.trigger));
      if (method.minLevel) parts.push(`Lv. ${method.minLevel}`);
      if (method.item) parts.push(titleCaseGame(method.item));
      if (method.minHappiness) parts.push(`${method.minHappiness} happiness`);
      if (method.minAffection) parts.push(`${method.minAffection} affection`);
      if (method.timeOfDay) parts.push(method.timeOfDay);
      if (method.location) parts.push(titleCaseGame(method.location));
      if (method.knownMoveType) parts.push(`${titleCaseGame(method.knownMoveType)} move`);
      return parts.join(' · ') || 'Special method';
    }).join(' / ');
  }

  function showPokemonInfo(pokemon, mode, sourceBox = findPokemonBox(pokemon.id)?.box) {
    closePokemonInfo();
    const evolution = evolutionBySpeciesForPopup(pokemon);
    const evolutionMarkup = evolution.length ? `<section><h3>Evolution</h3>${evolutionGridMarkup(evolution, pokemon)}</section>` : '';
    /* legacy evolution markup removed */
    /*
    ${evolution.map(branch => `<div class="evolution-branch">${branch.map((id, index) => {
      const target = findPokemonBox(id)?.pokemon || allPokemon.find(entry => entry.id === id);
      const current = baseSpeciesId(pokemon) === id;
      const method = index ? evolutionMethodLabel(evolutionMethodFor(branch[index - 1], id)) : '';
      const evolutionName = target?.name || titleCaseGame(id);
      const evolutionImage = `<img src="${imagePath(id, 'regular')}" alt="" loading="lazy">`;
      const [primaryMethod, ...methodDetails] = (method || 'Evolves').split(' · ');
      const methodMarkup = `<span class="evolution-method"><span class="evolution-trigger">${escapeHtml(primaryMethod)}</span>${methodDetails.length ? ` ${escapeHtml(methodDetails.join(' · '))}` : ''}</span>`;
      return `${index ? methodMarkup : ''}${current || !target ? `<span class="evolution-current">${evolutionImage}<span>${escapeHtml(evolutionName)}</span></span>` : `<button type="button" class="evolution-target" data-pokemon-id="${escapeHtml(target.id)}">${evolutionImage}<span>${escapeHtml(evolutionName)}</span></button>`}`;
    }).join('')}</div>`).join('')}</div></section>`
    */
    const infoBox = sourceBox ? sourceBox : findPokemonBox(pokemon.id)?.box;
    const statusButton = (statusMode, label) => {
      const status = infoBox ? getStatus(infoBox.id, pokemon.id, statusMode) : 0;
      return `<div class="pokemon-info-artwork-choice"><span>${label}</span><button type="button" class="pokemon ${STATUS_NAMES[status]}" data-info-mode="${statusMode}" data-mode="${statusMode}" data-box-id="${escapeHtml(infoBox?.id || '')}" data-pokemon-id="${escapeHtml(pokemon.id)}" aria-label="${label} status: ${STATUS_NAMES[status]}"><span class="status">${statusIcon(status)}</span><img src="${artworkPath(pokemon.id, statusMode)}" alt="${label} ${escapeHtml(pokemon.name)}"></button></div>`;
    };
    const locations = sortGameEntries(Object.entries(pokemon.locationsByGame || {}), ([game]) => game);
    const entries = sortGameEntries(pokemon.pokedexEntries || [], entry => entry.game);
    const statDefinitions = [
      ['hp', 'HP'], ['attack', 'Attack'], ['defense', 'Defense'],
      ['special-attack', 'Sp. Atk'], ['special-defense', 'Sp. Def'], ['speed', 'Speed']
    ];
    const statRows = statDefinitions.map(([stat, label]) => {
      const value = Number(pokemon.stats?.[stat] || 0);
      const width = Math.min(100, Math.max(0, value / 255 * 100));
      return `<div class="pokemon-stat pokemon-stat-${stat.replace('-', '-')}" aria-label="${label}: ${value}"><div class="pokemon-stat-track"><span class="pokemon-stat-bar" style="height:${width.toFixed(2)}%"></span></div><strong>${escapeHtml(label)}</strong><span>${value}</span></div>`;
    }).join('');
    const metadata = [
      ['Height', pokemon.height ? `${pokemon.height / 10} m` : '—'], ['Weight', pokemon.weight ? `${pokemon.weight / 10} kg` : '—'],
      ['Capture rate', pokemon.captureRate ?? '—'], ['Gender rate', pokemon.genderRate === -1 ? 'Genderless' : pokemon.genderRate ?? '—'],
      ['Hatch counter', pokemon.hatchCounter ?? '—'], ['Habitat', pokemon.habitat ? titleCaseGame(pokemon.habitat) : '—'], ['Colour', pokemon.colour ? titleCaseGame(pokemon.colour) : '—']
    ].map(([label, value]) => `<div><span>${label}</span><strong>${escapeHtml(value)}</strong></div>`).join('');
    const evolutionFamilyIds = new Set(evolution.flatMap(branch => branch.flatMap(id => {
      const entry = allPokemon.find(candidate => candidate.id === id);
      return [id, baseSpeciesId(entry || { id })];
    })));
    const formGroups = DATA.boxes
      .filter(box => box.id.startsWith('dex-') || box.id.startsWith('forms-'))
      .map(box => ({ box, pokemon: box.pokemon.filter(entry => evolutionFamilyIds.has(entry.id) || evolutionFamilyIds.has(baseSpeciesId(entry))) }))
      .filter(group => group.pokemon.length);
    const modal = document.createElement('div');
    modal.id = 'pokemon-info-modal';
    modal.className = 'chooser-backdrop pokemon-info-backdrop';
    modal.innerHTML = `<div class="chooser pokemon-info" role="dialog" aria-modal="true" aria-labelledby="pokemon-info-title">
      <div class="chooser-head"><h2 id="pokemon-info-title"><span class="pokemon-info-dex-number">#${String(nationalDexNumber(pokemon) || '').padStart(3, '0')}</span> ${escapeHtml(pokemon.name)}${pokemon.genus ? ` <span class="pokemon-info-genus">${escapeHtml(pokemon.genus)}</span>` : ''}</h2><button type="button" class="chooser-close" aria-label="Close Pokémon information">×</button></div>
      <div class="pokemon-info-main"><div class="pokemon-info-artwork">${statusButton('regular', 'Regular')}${statusButton('shiny', 'Shiny')}</div><div>${typeBadgeMarkup(pokemon.types)}<p class="pokemon-info-egg-groups"><span>Egg Groups:</span> ${pokemon.eggGroups?.map(titleCaseGame).join(' · ') || '—'}</p></div></div>
      ${evolutionMarkup}
      ${formGroups.length ? `<section class="pokemon-info-forms-section"><div class="pokemon-info-forms-head"><h3>Collected Forms</h3><div class="pokemon-info-forms-mode"><button type="button" data-forms-mode="regular" class="${mode === 'regular' ? 'active' : ''}">Regular</button><button type="button" data-forms-mode="shiny" class="${mode === 'shiny' ? 'active' : ''}">Shiny</button></div></div><div class="pokemon-info-forms"></div></section>` : ''}
      <section class="pokemon-info-stats-section"><h3>Stats</h3><div class="pokemon-info-stats">${statRows}</div><div class="pokemon-info-metadata">${metadata}</div></section>
      <section><h3>Game locations</h3><div class="pokemon-info-locations">${ownedGameEntriesMarkup(locations, ([game]) => game, ([game, places]) => `<div class="pokemon-info-game-row"><strong>${escapeHtml(titleCaseGame(game))}</strong><span>${places.map(escapeHtml).join(' · ')}</span></div>`, 'Location information unavailable.')}</div></section>
      <section><h3>Pokédex Entries</h3><div class="pokemon-info-entries">${ownedGameEntriesMarkup(entries, entry => entry.game, entry => `<div class="pokemon-info-game-row"><strong>${escapeHtml(titleCaseGame(entry.game))}</strong>${regionalDexNumberMarkup(pokemon, entry.game)}<span>${escapeHtml(entry.text)}</span></div>`, 'No Pokédex entries available.')}</div></section>
    </div>`;
    const close = () => closePokemonInfo();
    modal.querySelector('.chooser-close').addEventListener('click', close);
    modal.addEventListener('click', event => { if (event.target === modal) close(); });
    modal.querySelectorAll('.pokemon-info-unowned-toggle').forEach(toggle => toggle.addEventListener('click', () => {
      const rows = toggle.nextElementSibling;
      rows.hidden = !rows.hidden;
      toggle.setAttribute('aria-expanded', String(!rows.hidden));
    }));
    modal.querySelectorAll('.evolution-target').forEach(button => button.addEventListener('click', () => {
      const next = findPokemonBox(button.dataset.pokemonId);
      if (next) showPokemonInfo(next.pokemon, mode, next.box);
    }));
    modal.querySelectorAll('[data-info-mode]').forEach(button => {
      if (infoBox) bindStatusMenu(button, infoBox, pokemon, button.dataset.infoMode, true);
    });
    document.body.append(modal);
    const formsContainer = modal.querySelector('.pokemon-info-forms');
    if (formsContainer) {
      const renderForms = formMode => {
        formsContainer.replaceChildren();
        for (const group of formGroups) {
          const groupElement = document.createElement('div');
          groupElement.className = 'pokemon-info-form-group';
          const groupLabel = group.box.id.startsWith('dex-') ? `${group.box.title} (National Dex)` : `${group.box.title} box`;
          groupElement.innerHTML = `<h4>${escapeHtml(groupLabel)}</h4><div class="pokemon-grid"></div>`;
          const grid = groupElement.querySelector('.pokemon-grid');
          group.pokemon.forEach(form => grid.append(card(group.box, form, formMode, null, false)));
          formsContainer.append(groupElement);
        }
      };
      modal.querySelectorAll('[data-forms-mode]').forEach(button => button.addEventListener('click', () => {
        modal.querySelectorAll('[data-forms-mode]').forEach(option => option.classList.toggle('active', option === button));
        renderForms(button.dataset.formsMode);
      }));
      renderForms(mode);
    }
  }

  function evolutionBySpeciesForPopup(pokemon) {
    const base = baseSpeciesId(pokemon);
    const formBranches = (pokemon.evolutionBranches || []).filter(branch => branch.includes(pokemon.id));
    if (pokemon.id !== base && formBranches.length) {
      const roots = new Set(formBranches.map(branch => branch[0]));
      return [...new Map(allPokemon.flatMap(entry => entry.evolutionBranches || [])
        .filter(branch => roots.has(branch[0]))
        .map(branch => [branch.join('|'), branch])).values()];
    }
    if (defaultEvolutionLineSpecies.has(base)) {
      return nationalSpecies.find(entry => entry.id === base)?.evolutionBranches || [];
    }
    const family = base === 'milcery' || base === 'alcremie'
      ? new Set(allPokemon.filter(entry => entry.id === 'milcery' || entry.imageId === 'alcremie').map(entry => entry.id))
      : EVOLUTION_FAMILY_OVERRIDES.get(base)
        || [...EVOLUTION_FAMILY_OVERRIDES.values()].find(ids => ids.has(base))
        || new Set(evolutionLineBySpecies.get(base) || [base]);
    const branches = allPokemon
      .filter(entry => family.has(entry.id) || family.has(baseSpeciesId(entry)))
      .flatMap(entry => entry.evolutionBranches || []);
    return [...new Map(branches.map(branch => [branch.join('|'), branch])).values()]
      .filter(branch => family.size > 1
        ? branch.some(id => family.has(id))
        : branch.some(id => baseSpeciesId(allPokemon.find(entry => entry.id === id) || { id }) === base));
  }

  function evolutionMethodFor(fromId, toId) {
    const source = allPokemon.find(entry => entry.id === fromId) || nationalSpecies.find(entry => entry.id === fromId);
    return source?.evolutionDetails?.filter(detail => (!detail.from || detail.from === fromId) && detail.to === toId).flatMap(detail => detail.methods) || [];
  }

  function evolutionGridMarkup(branches, pokemon) {
    let sharedLength = 0;
    while (branches.every(branch => branch[sharedLength] && branch[sharedLength] === branches[0][sharedLength])) sharedLength++;
    const rows = Math.max(1, branches.length);
    const cells = [];
    const hasExactForm = branches.some(branch => branch.includes(pokemon.id));
    const nodeMarkup = id => {
      const target = findPokemonBox(id)?.pokemon || allPokemon.find(entry => entry.id === id);
      const image = `<img src="${imagePath(target?.imageId || id, 'regular')}" alt="" loading="lazy">`;
      const name = target?.name || titleCaseGame(id);
      const typeSymbols = target?.types?.length
        ? `<span class="evolution-types">${target.types.map(type => `<img src="images/types/scarlet-violet/symbols/${type}.png" alt="${titleCaseGame(type)} type" loading="lazy">`).join('')}</span>`
        : '';
      return pokemon.id === id || (!hasExactForm && baseSpeciesId(pokemon) === id) || !target
        ? `<span class="evolution-current">${image}<span>${escapeHtml(name)}</span>${typeSymbols}</span>`
        : `<button type="button" class="evolution-target" data-pokemon-id="${escapeHtml(target.id)}">${image}<span>${escapeHtml(name)}</span>${typeSymbols}</button>`;
    };
    const methodMarkup = (fromId, toId) => {
      const methods = evolutionMethodFor(fromId, toId);
      if (!methods.length) return '<span class="evolution-method"><span class="evolution-trigger">Evolves</span></span>';
      const groups = new Map();
      for (const method of methods) {
        if (method.description) {
          if (!groups.has(method.description)) groups.set(method.description, []);
          continue;
        }
        const trigger = method.trigger ? titleCaseGame(method.trigger) : 'Special method';
        const details = [];
        if (method.item) details.push(titleCaseGame(method.item));
        if (method.heldItem) details.push(`Holding ${titleCaseGame(method.heldItem)}`);
        if (method.minLevel) details.push(`Lv. ${method.minLevel}`);
        if (method.minHappiness) details.push(`${method.minHappiness} happiness`);
        if (method.minBeauty) details.push(`${method.minBeauty} beauty`);
        if (method.minAffection) details.push(`${method.minAffection} affection`);
        if (method.timeOfDay) details.push(`During ${titleCaseGame(method.timeOfDay)}`);
        if (method.needsOverworldRain) details.push('During Rain');
        if (method.turnUpsideDown) details.push('Turning Console Upside Down');
        if (method.location) details.push(titleCaseGame(method.location));
        if (method.region) details.push(titleCaseGame(method.region));
        if (method.knownMove) details.push(`Knowing ${titleCaseGame(method.knownMove)}`);
        if (method.knownMoveType) details.push(`Knowing a ${titleCaseGame(method.knownMoveType)} move`);
        if (method.gender !== undefined && method.gender !== null) {
          const genders = { 1: 'Female', 2: 'Male' };
          details.push(genders[method.gender] || String(method.gender));
        }
        if (method.partySpecies) details.push(`With ${titleCaseGame(method.partySpecies)} in party`);
        if (method.partyType) details.push(`With a ${titleCaseGame(method.partyType)} type in party`);
        if (method.usedMove) details.push(`Using ${titleCaseGame(method.usedMove)}`);
        if (method.tradeSpecies) details.push(`Trade for ${titleCaseGame(method.tradeSpecies)}`);
        if (method.minMoveCount) details.push(`${method.minMoveCount} move uses`);
        if (method.minSteps) details.push(`${method.minSteps} steps`);
        if (method.minDamageTaken) details.push(`${method.minDamageTaken} damage taken`);
        if (method.relativePhysicalStats !== undefined && method.relativePhysicalStats !== null) {
          const physicalStats = { '-1': 'Lower Attack', '0': 'Equal Attack and Defense', '1': 'Higher Attack' };
          details.push(physicalStats[String(method.relativePhysicalStats)] || String(method.relativePhysicalStats));
        }
        if (method.allowedNatures?.length) details.push(`Nature: ${method.allowedNatures.map(titleCaseGame).join(', ')}`);
        if (method.nearSpecialRock) details.push('Near a special rock');
        if (method.needsMultiplayer) details.push('With multiplayer');
        if (method.conditionExpression) {
          const condition = typeof method.conditionExpression === 'object'
            ? method.conditionExpression.expression
              + (method.conditionExpression.percentageChance !== null && method.conditionExpression.percentageChance !== undefined
                ? ` (${method.conditionExpression.percentageChance}% chance)` : '')
            : method.conditionExpression;
          details.push(`Condition: ${String(condition)}`);
        }
        if (!groups.has(trigger)) groups.set(trigger, []);
        for (const detail of details) if (!groups.get(trigger).includes(detail)) groups.get(trigger).push(detail);
      }
      return `<span class="evolution-method">${[...groups].map(([trigger, details]) => `<span class="evolution-method-group"><span class="evolution-trigger">${escapeHtml(trigger)}</span><span class="evolution-method-details">${details.map(escapeHtml).join('<br>')}</span></span>`).join('')}</span>`;
    };
    for (let index = 0; index < sharedLength; index++) {
      const shared = rows > 1 ? ' evolution-grid-shared' : '';
      const hasBranches = branches.length > 1 && branches.some(branch => branch.length > sharedLength);
      const source = index < sharedLength - 1 || hasBranches ? ' evolution-grid-source' : '';
      const branchSource = hasBranches && index === sharedLength - 1 ? ' evolution-grid-branch-source' : '';
      cells.push(`<div class="evolution-grid-cell evolution-grid-node${source}${branchSource}${shared}" style="grid-column:${index * 2 + 1};grid-row:1 / span ${rows}">${nodeMarkup(branches[0][index])}</div>`);
      if (index < sharedLength - 1) cells.push(`<div class="evolution-grid-cell evolution-grid-method${shared}" style="grid-column:${index * 2 + 2};grid-row:1 / span ${rows}">${methodMarkup(branches[0][index], branches[0][index + 1])}</div>`);
    }
    const startIndex = sharedLength > 0 ? sharedLength - 1 : 0;
    const start = sharedLength > 0 ? (sharedLength - 1) * 2 + 2 : 1;
    branches.forEach((branch, row) => {
      if (sharedLength === 0) {
        cells.push(`<div class="evolution-grid-cell evolution-grid-node" style="grid-column:1;grid-row:${row + 1}">${nodeMarkup(branch[0])}</div>`);
      }
      for (let index = startIndex; index < branch.length - 1; index++) {
        const column = (sharedLength === 0 ? 2 : start) + (index - startIndex) * 2;
        cells.push(`<div class="evolution-grid-cell evolution-grid-method evolution-grid-branch-method" style="grid-column:${column};grid-row:${row + 1}">${methodMarkup(branch[index], branch[index + 1])}</div>`);
        const source = index + 1 < branch.length - 1 ? ' evolution-grid-source' : '';
        cells.push(`<div class="evolution-grid-cell evolution-grid-node${source}" style="grid-column:${column + 1};grid-row:${row + 1}">${nodeMarkup(branch[index + 1])}</div>`);
      }
    });
    const columns = Math.max(...branches.map(branch => branch.length * 2 - 1), 1);
    return `<div class="evolution-grid" style="--evolution-columns:${columns};--evolution-rows:${rows}">${cells.join('')}</div>`;
  }

  function card(box, pokemon, mode, queueStatus, favouriteMode = false) {
    if (view === 'pokedex' && activeFilterGames() !== null && !pokemonAvailableInSelectedGames(pokemon)) {
      return lockedCard(box, pokemon, mode);
    }
    const status = getStatus(box.id, pokemon.id, mode);
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.boxId = box.id;
    button.dataset.pokemonId = pokemon.id;
    button.dataset.mode = mode;
    button.draggable = false;
    updateCardVisual(button, pokemon, status, favouriteMode, mode);
    const dexNumber = cardDexNumber(box, pokemon);
    if (dexNumber != null) button.insertAdjacentHTML('afterbegin', `<span class="dex-slot-number">${dexNumber}</span>`);
    bindStatusMenu(button, box, pokemon, mode);
    return button;
  }

  function cardDexNumber(box, pokemon) {
    if (box.dexEdition) return pokemon.dexNumbers?.[box.dexEdition];
    if (box.id.startsWith('dex-') || box.id.includes('-extra-')) return pokemon.dex;
    return null;
  }

  function lockedCard(box, pokemon, mode) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'pokemon locked';
    button.dataset.boxId = box.id;
    button.dataset.pokemonId = pokemon.id;
    button.dataset.mode = mode;
    button.title = `${pokemon.name}: unavailable in selected games. Open Pokémon information`;
    button.setAttribute('aria-label', button.title);
    const dexNumber = cardDexNumber(box, pokemon);
    button.innerHTML = `${dexNumber != null ? `<span class="dex-slot-number">${dexNumber}</span>` : ''}${imageMarkup(pokemon, mode, 'alt=""')}<span class="lock-icon" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false"><path d="M7 10V7a5 5 0 0 1 10 0v3"/><rect x="5" y="10" width="14" height="11" rx="2"/><circle cx="12" cy="15.5" r="1"/></svg></span><small>${escapeHtml(pokemon.name)}</small>`;
    addImageFallbacks(button);
    bindStatusMenu(button, box, pokemon, mode);
    return button;
  }

  function emptySlot() {
    const slot = document.createElement('div');
    slot.className = 'empty-slot';
    slot.setAttribute('aria-hidden', 'true');
    slot.innerHTML = '<svg viewBox="0 0 32 32" focusable="false"><path class="pokeball-fill" d="M4 16a12 12 0 0 1 24 0Z"></path><circle cx="16" cy="16" r="12"></circle><path d="M4 16h7.75M20.25 16H28"></path><circle class="pokeball-cutout" cx="16" cy="16" r="4.25"></circle></svg>';
    return slot;
  }

  function formGroupKey(pokemon) {
    const speciesId = baseSpeciesId(pokemon);
    const line = evolutionLineBySpecies.get(speciesId);
    return line ? `line:${line.join('|')}` : `species:${speciesId}`;
  }

  function speciesGroupKey(pokemon) {
    return `species:${baseSpeciesId(pokemon)}`;
  }

  function formLayoutGroups(pokemon) {
    const lineRuns = [];
    for (const entry of pokemon) {
      const groupKey = formGroupKey(entry);
      const previous = lineRuns[lineRuns.length - 1];
      if (previous?.key === groupKey) previous.pokemon.push(entry);
      else lineRuns.push({ key: groupKey, pokemon: [entry] });
    }

    const groups = [];
    for (const run of lineRuns) {
      if (run.pokemon.length <= 6) {
        groups.push(run);
        continue;
      }
      for (const entry of run.pokemon) {
        const groupKey = speciesGroupKey(entry);
        const previous = groups[groups.length - 1];
        if (previous?.key === groupKey) previous.pokemon.push(entry);
        else groups.push({ key: groupKey, pokemon: [entry] });
      }
    }
    return groups;
  }

  function appendPokemonGridItems(grid, box, pokemon, mode, queueStatus, options, filtered) {
    const columns = 6;
    if (box.dexEdition) {
      const byNumber = new Map(pokemon.map(entry => [entry.dexNumbers?.[box.dexEdition], entry]));
      for (let number = box.dexStart; number < box.dexStart + 30; number++) {
        const entry = byNumber.get(number);
        grid.append(entry && pokemonPassesDexVisibilityFilter(box, entry)
          ? card(box, entry, mode, queueStatus, false) : emptySlot());
      }
      return;
    }
    if (!box.id.startsWith('forms-')) {
      pokemon.forEach(p => grid.append(card(box, p, mode, queueStatus, options.favouriteMode)));
      if (!filtered) for (let i = pokemon.length; i < 30; i++) grid.append(emptySlot());
      return;
    }

    const groups = formLayoutGroups(pokemon);
    let used = 0;
    while (groups.length) {
      const rowRemainder = used % columns;
      const remaining = rowRemainder ? columns - rowRemainder : columns;
      let groupIndex = 0;
      if (remaining < columns && groups[0].pokemon.length > remaining) {
        const fillerIndex = groups.findIndex(group => group.pokemon.length <= remaining);
        if (fillerIndex > 0) groupIndex = fillerIndex;
        else {
          for (let i = 0; i < remaining; i++) {
            grid.append(emptySlot());
            used++;
          }
        }
      }
      const [group] = groups.splice(groupIndex, 1);
      group.pokemon.forEach(p => {
        grid.append(card(box, p, mode, queueStatus, options.favouriteMode));
        used++;
      });
    }
    if (!filtered) {
      const rowRemainder = used % columns;
      for (let i = rowRemainder; rowRemainder && i < columns; i++) grid.append(emptySlot());
    }
  }

  function progressDonut(kind, home, total) {
    const percent = (home / total) * 100;
    const complete = home === total;
    const label = `${kind === 'regular' ? 'Regular' : 'Shiny'} Home progress`;
    const tick = '<svg viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path d="M5 10.4 8.4 14 15 6"></path></svg>';
    return `<span class="progress-donut ${kind} ${complete ? 'complete' : ''}" role="progressbar" aria-label="${label}" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${home}" style="--progress:${percent}%">${complete ? tick : ''}</span>`;
  }

  function boxTitleSprite(pokemon, mode) {
    if (!pokemon) return '';
    return `<span class="box-title-sprite" title="${pokemon.name}" aria-hidden="true">${imageMarkup(pokemon, mode, 'alt=""')}</span>`;
  }

  function boxTitle(box, pokemon, mode, queueStatus) {
    const first = pokemon[0];
    const title = `${box.title}${queueStatus !== null && mode === 'shiny' ? ' Shiny' : ''}`;
    return `${boxTitleSprite(first, mode)}<span class="box-title">${title}</span>`;
  }

  function boxRegionPills(regions) {
    if (!regions?.length) return '';
    return `<div class="box-region-pills">${regions.map(region => `<div class="region-pill">${region}</div>`).join('')}</div>`;
  }

  function boxPanel(box, mode, queueStatus, options = {}) {
    const pokemon = options.pokemon || box.pokemon;
    const forceOpen = options.forceOpen || false;
    const filtered = pokemon.length !== box.pokemon.length;
    const showMatchCount = options.showMatchCount || filtered;
    const panelKey = queueStatus !== null ? `${box.id}-${mode}` : box.id;
    const isOpen = forceOpen || queueStatus !== null || openKey === panelKey;
    const regions = options.regions || [];
    const section = document.createElement('section');
    const queueClass = queueStatus === 1 ? 'queue-box target-box' : queueStatus === 2 ? 'queue-box transfer-box' : '';
    section.className = `box ${regions.length ? 'region-start' : ''} ${isOpen ? 'open' : ''} ${queueClass} ${forceOpen ? 'forced-open' : ''}`;
    section.dataset.panelKey = panelKey;
    section.dataset.boxId = box.id;
    if (queueStatus === null && !forceOpen) renderedPanels.set(panelKey, { box, mode, queueStatus, options: { ...options } });
    const regularHome = box.pokemon.filter(p => getStatus(box.id, p.id, 'regular') === 3).length;
    const shinyHome = box.pokemon.filter(p => getStatus(box.id, p.id, 'shiny') === 3).length;
    const matchMeta = showMatchCount ? `<span class="match-count">${pokemon.length} match${pokemon.length === 1 ? '' : 'es'}</span>` : '';
    const boxMeta = `${matchMeta}${progressDonut('regular', regularHome, box.pokemon.length)}${progressDonut('shiny', shinyHome, box.pokemon.length)}`;
    section.innerHTML = `<button class="box-head" type="button" aria-expanded="${isOpen}" ${queueStatus !== null ? 'aria-disabled="true"' : ''}>${boxRegionPills(regions)}${boxTitle(box, pokemon, mode, queueStatus)}<span class="box-meta">${boxMeta}</span><span class="chevron" aria-hidden="true"><svg viewBox="0 0 20 20" focusable="false"><path d="M5 8l5 5 5-5" /></svg></span></button>`;
    addImageFallbacks(section);
    if (queueStatus === null && !forceOpen) section.querySelector('.box-head').addEventListener('click', () => toggleBoxPanel(panelKey));
    if (isOpen) {
      const body = document.createElement('div'); body.className = 'box-body';
      if (queueStatus === null) mode = activeMode;
      const grid = document.createElement('div'); grid.className = 'pokemon-grid';
      appendPokemonGridItems(grid, box, pokemon, mode, queueStatus, options, filtered);
      body.append(grid); section.append(body);
    }
    return section;
  }

  function rerenderBoxPanel(panelKey) {
    const panel = renderedPanels.get(panelKey);
    const currentSection = [...boxesEl.querySelectorAll('.box')].find(section => section.dataset.panelKey === panelKey);
    if (!panel || !currentSection) return;
    currentSection.replaceWith(boxPanel(panel.box, panel.mode, panel.queueStatus, panel.options));
  }

  function toggleBoxPanel(panelKey) {
    const previousOpenKey = openKey;
    openKey = openKey === panelKey ? null : panelKey;
    rerenderBoxPanel(panelKey);
    if (previousOpenKey && previousOpenKey !== panelKey) rerenderBoxPanel(previousOpenKey);
  }

  function appendBoxGroup(title, boxes, queueStatus = null, favouriteMode = false) {
    const panels = [];
    const labelledRegions = new Set();
    for (const box of boxes) {
      if (queueStatus === null) {
        const filteredPokemon = favouriteMode ? box.pokemon : box.pokemon.filter(pokemon => pokemonPassesDexVisibilityFilter(box, pokemon));
        if (filteredPokemon.length) {
          const regions = box.id.startsWith('dex-')
            ? regionsInPokemon(filteredPokemon).filter(region => {
              if (labelledRegions.has(region)) return false;
              labelledRegions.add(region);
              return true;
            })
            : [];
          panels.push(boxPanel(box, activeMode, null, { pokemon: filteredPokemon, favouriteMode, forceOpen: favouriteMode, showMatchCount: !favouriteMode && gameFilter.missingOnly, regions }));
        }
      }
      else for (const mode of ['regular', 'shiny']) {
        const matchingPokemon = box.pokemon.filter(p => getStatus(box.id, p.id, mode) === queueStatus);
        if (matchingPokemon.length) {
          const regions = box.id.startsWith('dex-')
            ? regionsInPokemon(matchingPokemon).filter(region => {
              const key = `${mode}:${region}`;
              if (labelledRegions.has(key)) return false;
              labelledRegions.add(key);
              return true;
            })
            : [];
          panels.push(boxPanel(box, mode, queueStatus, { regions }));
        }
      }
    }
    if (!panels.length) return;
    const heading = document.createElement('h2');
    heading.className = 'box-section-title';
    heading.textContent = title;
    boxesEl.append(heading, ...panels);
  }

  function appendGameDex(game) {
    const heading = document.createElement('h2');
    heading.className = 'box-section-title';
    heading.textContent = nationalBoxHeading();
    boxesEl.append(heading);
    const editions = DATA.gameDexes?.[game] || [];
    const numberedIds = new Set(nationalSpecies
      .filter(pokemon => editions.some(edition => pokemon.dexNumbers?.[edition.id]))
      .map(pokemon => pokemon.id));
    const sections = [];
    let hasBox = false;
    const addPanel = box => {
      if (!hasBox && (!openKey || !openKey.startsWith(`game-${game}-`))) openKey = box.id;
      hasBox = true;
      sections.push(boxPanel(box, activeMode, null));
    };
    for (const edition of editions) {
      const requiredDlc = DLC_DEX_REQUIREMENTS[edition.id];
      if (requiredDlc && !gameFilter.owned.includes(requiredDlc)) continue;
      const byStart = new Map();
      for (const pokemon of nationalSpecies) {
        const number = pokemon.dexNumbers?.[edition.id];
        if (!number) continue;
        const start = Math.floor((number - 1) / 30) * 30 + 1;
        if (!byStart.has(start)) byStart.set(start, []);
        byStart.get(start).push(pokemon);
      }
      if (!byStart.size) continue;
      const title = document.createElement('h3');
      title.className = 'game-dex-title';
      const count = [...byStart.values()].reduce((total, pokemon) => total + pokemon.length, 0);
      title.textContent = `${edition.label} Pokedex (${count})`;
      sections.push(title);
      for (const start of [...byStart.keys()].sort((a, b) => a - b)) {
        const box = { id: `game-${game}-${edition.id}-${start}`, title: `${start}–${start + 29}`,
          pokemon: byStart.get(start), dexEdition: edition.id, dexStart: start };
        addPanel(box);
      }
    }
    const extra = nationalSpecies.filter(pokemon =>
      !numberedIds.has(pokemon.id)
      && pokemon.pokedexEntries?.some(entry => entry.game === game)
      && pokemonAvailableInSelectedGames(pokemon));
    if (extra.length) {
      const title = document.createElement('h3');
      title.className = 'game-dex-title';
      title.textContent = `Obtainable outside the regional Pokedex (${extra.length})`;
      sections.push(title);
      const byStart = new Map();
      for (const pokemon of extra) {
        const start = Math.floor((pokemon.dex - 1) / 30) * 30 + 1;
        if (!byStart.has(start)) byStart.set(start, []);
        byStart.get(start).push(pokemon);
      }
      for (const start of [...byStart.keys()].sort((a, b) => a - b)) {
        const box = { id: `game-${game}-extra-${start}`, title: `National ${start}–${start + 29}`,
          pokemon: byStart.get(start) };
        addPanel(box);
      }
    }
    boxesEl.append(...sections);
    if (!hasBox) heading.remove();
  }

  function favouriteSlot(label, slot, candidates, category, favouriteLabel = label, chooserAction = openChooser) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'pokemon home favourite-slot';
    button.setAttribute('aria-label', label);
    button.dataset.slot = slot;
    const selected = pokemonById(favouriteValue(slot));
    if (selected) {
      button.classList.add('filled');
      button.innerHTML = `${imageMarkup(selected, activeMode, 'alt=""')}<small class="favourite-name">${selected.name}</small><small class="favourite-category">${category}</small>`;
    } else {
      button.innerHTML = `<span class="favourite-image-placeholder" aria-hidden="true"><svg viewBox="0 0 32 32" focusable="false"><path class="pokeball-fill" d="M4 16a12 12 0 0 1 24 0Z"></path><circle cx="16" cy="16" r="12"></circle><path d="M4 16h7.75M20.25 16H28"></path><circle class="pokeball-cutout" cx="16" cy="16" r="4.25"></circle></svg></span><small class="favourite-name">Choose...</small><small class="favourite-category">${category}</small>`;
    }
    const newCount = newCandidates(slot, candidates).length;
    if (newCount) button.innerHTML += `<span class="new-pill">${newCount} New</span>`;
    addImageFallbacks(button);
    button.addEventListener('click', () => chooserAction(favouriteLabel, slot, candidates));
    return button;
  }

  function candidateList(kind, value, stage = 0) {
    let candidates;
  
    if (kind === 'starter') {
      candidates = [...new Set(
        (DATA.starterGroups || [])
          .flatMap(group => group.pokemon.filter((_, index) => index % 3 === stage))
      )]
        .map(pokemonById)
        .filter(Boolean);
  
    } else if (kind === 'group') {
      candidates = (favouriteGroups.find(group => group.id === value)?.pokemon || [])
        .map(pokemonById)
        .filter(Boolean);
  
    } else if (kind === 'region') {
      candidates = chooserPokemon.filter(pokemon =>
        !excludedFavouriteGroupIds.has(pokemon.id) &&
        regionForPokemon(pokemon) === value
      );
  
    } else if (kind === 'colour') {
      candidates = chooserPokemon;
  
    } else {
      candidates = chooserPokemon.filter(pokemon =>
        !excludedFavouriteGroupIds.has(pokemon.id) &&
        pokemon.types?.[0] === value
      );
    }
  
    return candidates;
  }

  function openChooser(label, slot, candidates) {
    const newIds = new Set(newCandidates(slot, candidates).map(pokemon => pokemon.id));
    const sortedCandidates = [...candidates].sort((first, second) => Number(newIds.has(second.id)) - Number(newIds.has(first.id)));
    chooser = { label, slot, candidates: sortedCandidates, page: 0, newIds };
    renderChooser();
  }

  function openColourChooser() {
    const candidates = candidateList('colour');
    const newIds = {};
    for (const colour of FAVOURITE_COLOURS) {
      newIds[colour] = new Set(newCandidates(`colour-${colour.toLowerCase()}`, candidates).map(pokemon => pokemon.id));
    }
    const sortedCandidates = [...candidates].sort((first, second) => {
      const firstNew = Object.values(newIds).some(ids => ids.has(first.id));
      const secondNew = Object.values(newIds).some(ids => ids.has(second.id));
      return Number(secondNew) - Number(firstNew);
    });
    chooser = { colour: true, candidates: sortedCandidates, page: 0, newIds };
    renderColourChooser();
  }

  function renderColourChooser() {
    document.querySelector('#favourite-chooser')?.remove();
    const modal = document.createElement('div');
    modal.id = 'favourite-chooser';
    modal.className = 'chooser-backdrop';
    modal.innerHTML = '<div class="chooser colour-chooser" role="dialog" aria-modal="true" aria-labelledby="chooser-title"><div class="chooser-head"><h2 id="chooser-title">Choose Colour Favourites</h2><button type="button" class="chooser-close" aria-label="Close chooser">×</button></div><p class="chooser-instruction">Drag a Pokémon onto the colour it should replace.</p><div class="colour-favourites"></div><div class="chooser-grid"></div><div class="chooser-actions"><button type="button" class="chooser-prev">Previous</button><span class="chooser-page"></span><button type="button" class="chooser-next">Next</button></div></div>';
    const favouritesGrid = modal.querySelector('.colour-favourites');
    for (const colour of FAVOURITE_COLOURS) {
      const slot = `colour-${colour.toLowerCase()}`;
      const target = document.createElement('div');
      target.className = 'colour-favourite-target';
      target.dataset.slot = slot;
      target.innerHTML = `<strong>${colour}</strong>`;
      const selected = pokemonById(favouriteValue(slot));
      if (selected) target.innerHTML += `${imageMarkup(selected, activeMode, 'alt=""')}<small>${selected.name}</small>`;
      else target.innerHTML += '<span>Choose...</span>';
      addImageFallbacks(target);
      target.addEventListener('dragover', event => event.preventDefault());
      target.addEventListener('drop', event => {
        event.preventDefault();
        const pokemon = pokemonById(event.dataTransfer.getData('text/plain'));
        if (pokemon) { saveFavourite(slot, pokemon); render(); renderColourChooser(); }
      });
      favouritesGrid.append(target);
    }
    const grid = modal.querySelector('.chooser-grid');
    const start = chooser.page * 30;
    for (const pokemon of chooser.candidates.slice(start, start + 30)) {
      const option = document.createElement('button');
      option.type = 'button';
      option.draggable = true;
      const isNew = [...Object.values(chooser.newIds)].some(ids => ids.has(pokemon.id));
      option.className = `pokemon home chooser-pokemon ${isColourFavourite(pokemon.id) ? 'selected' : ''} ${isNew ? 'new' : ''}`;
      option.dataset.pokemonId = pokemon.id;
      option.innerHTML = `${imageMarkup(pokemon, activeMode, 'alt=""')}<small>${pokemon.name}</small>`;
      addImageFallbacks(option);
      option.addEventListener('dragstart', event => event.dataTransfer.setData('text/plain', pokemon.id));
      let dragPreview = null;
      let activeTarget = null;
      const clearTouchDrag = () => {
        dragPreview?.remove();
        activeTarget?.classList.remove('drag-target');
        dragPreview = null;
        activeTarget = null;
      };
      const updateTouchDrag = event => {
        if (!dragPreview) return;
        dragPreview.style.left = `${event.clientX}px`;
        dragPreview.style.top = `${event.clientY}px`;
        const target = document.elementFromPoint(event.clientX, event.clientY)?.closest('.colour-favourite-target');
        if (target === activeTarget) return;
        activeTarget?.classList.remove('drag-target');
        activeTarget = target && modal.contains(target) ? target : null;
        activeTarget?.classList.add('drag-target');
      };
      option.addEventListener('pointerdown', event => {
        if (event.pointerType === 'mouse') return;
        event.preventDefault();
        dragPreview = document.createElement('div');
        dragPreview.className = 'touch-drag-preview';
        dragPreview.innerHTML = `${imageMarkup(pokemon, activeMode, 'alt=""')}<strong>${pokemon.name}</strong>`;
        addImageFallbacks(dragPreview);
        modal.append(dragPreview);
        updateTouchDrag(event);
        option.setPointerCapture(event.pointerId);
      });
      option.addEventListener('pointermove', event => {
        if (event.pointerType !== 'mouse') updateTouchDrag(event);
      });
      option.addEventListener('pointerup', event => {
        if (event.pointerType === 'mouse') return;
        const target = document.elementFromPoint(event.clientX, event.clientY)?.closest('.colour-favourite-target');
        const dropTarget = target && modal.contains(target) ? target : null;
        clearTouchDrag();
        if (!dropTarget) return;
        saveFavourite(dropTarget.dataset.slot, pokemon);
        render();
        renderColourChooser();
      });
      option.addEventListener('pointercancel', clearTouchDrag);
      grid.append(option);
    }
    const pages = Math.ceil(chooser.candidates.length / 30);
    modal.querySelector('.chooser-page').textContent = pages > 1 ? `Page ${chooser.page + 1} of ${pages}` : '';
    modal.querySelector('.chooser-prev').hidden = pages === 1;
    modal.querySelector('.chooser-next').hidden = pages === 1;
    modal.querySelector('.chooser-prev').disabled = chooser.page === 0;
    modal.querySelector('.chooser-next').disabled = chooser.page >= pages - 1;
    modal.querySelector('.chooser-prev').addEventListener('click', () => { chooser.page--; renderColourChooser(); });
    modal.querySelector('.chooser-next').addEventListener('click', () => { chooser.page++; renderColourChooser(); });
    modal.querySelector('.chooser-close').addEventListener('click', closeColourChooser);
    modal.addEventListener('click', event => { if (event.target === modal) closeColourChooser(); });
    document.body.append(modal);
  }

  function closeColourChooser() {
    for (const colour of FAVOURITE_COLOURS) {
      const slot = `colour-${colour.toLowerCase()}`;
      const seen = favourites.seen[activeMode][slot] || {};
      for (const pokemonId of chooser.newIds[colour]) seen[pokemonId] = true;
      favourites.seen[activeMode][slot] = seen;
    }
    saveFavourites();
    chooser = null;
    document.querySelector('#favourite-chooser')?.remove();
    render();
  }

  function renderChooser() {
    document.querySelector('#favourite-chooser')?.remove();
  
    const modal = document.createElement('div');
    modal.id = 'favourite-chooser';
    modal.className = 'chooser-backdrop';
  
    modal.innerHTML = `
      <div class="chooser" role="dialog" aria-modal="true" aria-labelledby="chooser-title">
        <div class="chooser-head">
          <h2 id="chooser-title"></h2>
          <button type="button" class="chooser-close" aria-label="Close chooser">×</button>
        </div>
  
        <div class="chooser-selected"></div>
  
        <div class="chooser-grid"></div>
  
        <div class="chooser-actions">
          <button type="button" class="chooser-prev">Previous</button>
          <span class="chooser-page"></span>
          <button type="button" class="chooser-next">Next</button>
        </div>
      </div>
    `;
  
    modal.querySelector('#chooser-title').textContent = 'Choose a Favourite';
  
    const selected = pokemonById(favouriteValue(chooser.slot));
    const selectedEl = modal.querySelector('.chooser-selected');
  
    selectedEl.innerHTML = selected
      ? `
        <span>${chooser.label}</span>
        ${imageMarkup(selected, activeMode, 'alt=""')}
        <strong>${selected.name}</strong>
      `
      : `
        <span>${chooser.label}</span>
        <strong>None selected</strong>
      `;
  
    const grid = modal.querySelector('.chooser-grid');
    addImageFallbacks(selectedEl);
    const start = chooser.page * 30;
  
    for (const pokemon of chooser.candidates.slice(start, start + 30)) {
      const option = document.createElement('button');
      const collected = isCollected(pokemon);
      const isNew = chooser.newIds.has(pokemon.id);
  
      option.type = 'button';
  
      option.className = [
        'pokemon',
        'home',
        'chooser-pokemon',
        pokemon.id === favouriteValue(chooser.slot) ? 'selected' : '',
        isNew ? 'new' : '',
        !collected ? 'unobtained' : ''
      ].filter(Boolean).join(' ');
  
      option.innerHTML = `
        ${imageMarkup(pokemon, activeMode, 'alt=""')}
        <small>${pokemon.name}</small>
        ${isNew ? '<span class="new-pill chooser-new-pill">!</span>' : ''}
      `;
      addImageFallbacks(option);
  
      if (collected) {
        option.addEventListener('click', () => {
          saveFavourite(chooser.slot, pokemon);
          render();
          renderChooser();
        });
      } else {
        option.disabled = true;
        option.setAttribute('aria-label', `${pokemon.name} — not obtained`);
  
      }
  
      grid.append(option);
    }
  
    const pages = Math.ceil(chooser.candidates.length / 30);
  
    modal.querySelector('.chooser-page').textContent =
      pages > 1 ? `Page ${chooser.page + 1} of ${pages}` : '';
  
    modal.querySelector('.chooser-prev').hidden = pages === 1;
    modal.querySelector('.chooser-next').hidden = pages === 1;
  
    modal.querySelector('.chooser-prev').disabled = chooser.page === 0;
    modal.querySelector('.chooser-next').disabled = chooser.page >= pages - 1;
  
    modal.querySelector('.chooser-prev').addEventListener('click', () => {
      chooser.page--;
      renderChooser();
    });
  
    modal.querySelector('.chooser-next').addEventListener('click', () => {
      chooser.page++;
      renderChooser();
    });
  
    modal.querySelector('.chooser-close').addEventListener('click', closeChooser);
  
    modal.addEventListener('click', event => {
      if (event.target === modal) closeChooser();
    });
  
    document.body.append(modal);
  }

  function closeChooser() {
    const seen = favourites.seen[activeMode][chooser.slot] || {};
    for (const pokemonId of chooser.newIds) seen[pokemonId] = true;
    favourites.seen[activeMode][chooser.slot] = seen;
    saveFavourites();
    chooser = null;
    document.querySelector('#favourite-chooser')?.remove();
    render();
  }

  function favouriteBox(title, content) {
    const section = document.createElement('section');
    section.className = 'box favourite-box';
    const head = document.createElement('div');
    head.className = 'favourite-box-head';
    head.innerHTML = `<span class="box-title">${title}</span>`;
    section.append(head, content);
    return section;
  }

  function appendFavouriteBox(title, content) {
    boxesEl.append(favouriteBox(title, content));
  }

  function appendFavouriteGroups() {
    if (favouriteGroups.length) {
      const groups = document.createElement('div');
      groups.className = 'favourite-choice-grid';
      let pendingDivider = null;
      for (const group of favouriteGroups) {
        if (group.divider) pendingDivider = group.divider;
        const candidates = candidateList('group', group.id);
        if (!candidates.length) continue;
        if (pendingDivider) {
          const divider = document.createElement('div');
          divider.className = 'favourite-group-divider';
          divider.textContent = pendingDivider;
          groups.append(divider);
          pendingDivider = null;
        }
        groups.append(favouriteSlot(group.label, `group-${group.id}`, candidates, group.label, `Favourite ${group.label}`));
      }
      if (groups.children.length) appendFavouriteBox('Groups', groups);
    }

    const regions = document.createElement('div');
    regions.className = 'favourite-choice-grid';
    for (const region of [...new Set(REGION_STARTS.values())]) {
      const candidates = candidateList('region', region);
      if (candidates.length) regions.append(favouriteSlot(region, `region-${region.toLowerCase()}`, candidates, region, `Favourite ${region} Pokemon`));
    }
    if (regions.children.length) appendFavouriteBox('Region', regions);

    const types = document.createElement('div');
    types.className = 'favourite-choice-grid';
    for (const type of [...new Set(allPokemon.map(pokemon => pokemon.types?.[0]).filter(Boolean))].sort()) {
      const category = type[0].toUpperCase() + type.slice(1);
      const candidates = candidateList('type', type);
      if (candidates.length) types.append(favouriteSlot(type, `type-${type}`, candidates, category, `Favourite ${category} Type`));
    }
    if (types.children.length) appendFavouriteBox('Type', types);

    const colours = document.createElement('div');
    colours.className = 'favourite-choice-grid';
    const caughtPokemon = candidateList('colour');
    for (const colour of FAVOURITE_COLOURS) colours.append(favouriteSlot(colour, `colour-${colour.toLowerCase()}`, caughtPokemon, colour, `Favourite ${colour} Pokemon`, openColourChooser));
    appendFavouriteBox('Colour', colours);
  }

  function appendSearchGroup(title, boxes) {
    const query = normalizeSearch(searchQuery);
    if (!query) return;
    const matchesSearch = searchMatcher(query);
    const panels = [];
    const labelledRegions = new Set();
    for (const box of boxes) {
      const matches = box.pokemon.filter(matchesSearch);
      if (matches.length) {
        const regions = box.id.startsWith('dex-')
          ? regionsInPokemon(matches).filter(region => {
            if (labelledRegions.has(region)) return false;
            labelledRegions.add(region);
            return true;
          })
          : [];
        panels.push(boxPanel(box, activeMode, null, { pokemon: matches, forceOpen: true, showMatchCount: true, regions }));
      }
    }
    if (!panels.length) return;
    const heading = document.createElement('h2');
    heading.className = 'box-section-title';
    heading.textContent = title;
    boxesEl.append(heading, ...panels);
  }

  function syncGameFilterControls() {
    dexFilterPanel.hidden = view !== 'pokedex';
    dexFilterPanel.querySelectorAll('[data-missing-only]').forEach(button => {
      button.classList.toggle('active', String(gameFilter.missingOnly) === button.dataset.missingOnly);
    });
    gameFilterSource.replaceChildren(
      new Option('Pokemon Home', 'all'),
      new Option('All Games I Own', 'owned')
    );
    const selectableOwnedGames = gameFilter.owned.filter(game => !DLC_GAME_IDS.has(game));
    for (const game of selectableOwnedGames) {
      gameFilterSource.append(new Option(titleCaseGame(game), game));
    }
    if (gameFilter.source !== 'all' && gameFilter.source !== 'owned' && !selectableOwnedGames.includes(gameFilter.source)) {
      gameFilter.source = 'owned';
      saveGameFilter();
    }
    gameFilterSource.value = gameFilter.source;
  }

  function renderOwnedGamesChooser() {
    const modal = document.createElement('div');
    modal.className = 'chooser-backdrop';
    modal.innerHTML = `
      <div class="chooser games-chooser" role="dialog" aria-modal="true" aria-labelledby="games-chooser-title">
        <div class="chooser-head">
          <h2 id="games-chooser-title">Games I Own</h2>
          <button type="button" class="chooser-close" aria-label="Close chooser">×</button>
        </div>
        <div class="games-list"></div>
        <div class="chooser-actions">
          <button type="button" class="games-clear">Clear</button>
          <span class="chooser-page">${gameFilter.owned.length} owned</span>
          <button type="button" class="games-done">Done</button>
        </div>
      </div>
    `;
    const list = modal.querySelector('.games-list');
    const remaining = new Set(allGames);
    const gameChoice = game => {
      const owned = gameFilter.owned.includes(game);
      const label = document.createElement('label');
      label.className = `game-choice ${owned ? 'owned' : ''}`;
      label.innerHTML = `<input type="checkbox" value="${game}" ${owned ? 'checked' : ''}><span>${titleCaseGame(game)}</span><b>Owned</b>`;
      return label;
    };
    const appendGeneration = (title, regions) => {
      const groups = regions.map(region => region.filter(game => remaining.has(game))).filter(region => region.length);
      if (!groups.length) return;
      const section = document.createElement('section');
      section.className = 'games-generation';
      const heading = document.createElement('h3');
      heading.textContent = title;
      section.append(heading);
      for (const group of groups) {
        const row = document.createElement('div');
        row.className = 'games-region';
        for (const game of group) {
          row.append(gameChoice(game));
          remaining.delete(game);
        }
        section.append(row);
      }
      list.append(section);
    };
    for (const group of GAME_GROUPS) appendGeneration(group.title, group.regions);
    if (remaining.size) {
      appendGeneration('Other Games', [[...remaining]]);
    }
    const close = () => { modal.remove(); syncGameFilterControls(); render(); };
    list.addEventListener('change', event => {
      if (event.target.type !== 'checkbox') return;
      if (event.target.checked && !gameFilter.owned.includes(event.target.value)) gameFilter.owned.push(event.target.value);
      if (!event.target.checked) gameFilter.owned = gameFilter.owned.filter(game => game !== event.target.value);
      event.target.closest('.game-choice')?.classList.toggle('owned', event.target.checked);
      gameFilter.owned = sortGames(gameFilter.owned);
      modal.querySelector('.chooser-page').textContent = `${gameFilter.owned.length} owned`;
      saveGameFilter();
    });
    modal.querySelector('.games-clear').addEventListener('click', () => {
      gameFilter.owned = [];
      modal.querySelectorAll('.game-choice input').forEach(input => { input.checked = false; });
      modal.querySelectorAll('.game-choice').forEach(label => { label.classList.remove('owned'); });
      modal.querySelector('.chooser-page').textContent = '0 owned';
      saveGameFilter();
    });
    modal.querySelector('.games-done').addEventListener('click', close);
    modal.querySelector('.chooser-close').addEventListener('click', close);
    modal.addEventListener('click', event => { if (event.target === modal) close(); });
    document.body.append(modal);
  }

  function render() {
    renderedPanels = new Map();
    boxesEl.replaceChildren();
    searchPanel.hidden = view !== 'search';
    favouritePanel.hidden = view !== 'favourites';
    dexActions.hidden = view !== 'pokedex';
    syncGameFilterControls();
    syncModeControls();
    document.body.classList.toggle('favourites-view', view === 'favourites');
    document.body.classList.toggle('searching', view === 'search');
    const nationalDex = DATA.boxes.filter(box => box.id.startsWith('dex-'));
    const forms = DATA.boxes.filter(box => box.id.startsWith('forms-'));
    if (view === 'favourites') {
      appendFavouriteGroups();
    } else if (view === 'search') {
      appendSearchGroup(nationalBoxHeading(), nationalDex);
      appendSearchGroup('Pokémon Forms', forms);
    } else if (view === 'pokedex' && gameFilter.source !== 'all' && gameFilter.source !== 'owned') {
      appendGameDex(gameFilter.source);
    } else {
      if (openKey?.startsWith('game-')) openKey = nationalDex[0]?.id || null;
      const queueStatus = view === 'target' ? 1 : view === 'transfer' ? 2 : null;
      appendBoxGroup(nationalBoxHeading(), nationalDex, queueStatus);
      appendBoxGroup('Pokémon Forms', forms, queueStatus);
    }
    const hasBoxes = boxesEl.querySelector('.box') !== null;
    const hasSearchQuery = normalizeSearch(searchQuery) !== '';
    emptyEl.querySelector('h2').textContent = view === 'search' ? 'No matches' : view === 'target' ? 'No targets' : view === 'pokedex' ? 'No available Pokémon' : 'All transferred';
    emptyEl.querySelector('p').textContent = view === 'search' ? 'Try a different Pokémon or form name.' : view === 'target' ? 'Mark Pokémon as targets in the Dex to focus on them here.' : view === 'pokedex' ? 'Adjust your games or switch back to All.' : 'No caught Pokémon are waiting for Home.';
    emptyEl.hidden = hasBoxes || (view === 'search' && !hasSearchQuery);
    updateCounts();
  }

  dexFilterPanel.addEventListener('click', event => {
    const button = event.target.closest('[data-missing-only]');
    if (!button) return;
    gameFilter.missingOnly = button.dataset.missingOnly === 'true';
    saveGameFilter();
    render();
  });
  gameFilterSource.addEventListener('change', () => {
    gameFilter.source = gameFilterSource.value;
    saveGameFilter();
    render();
  });
  document.addEventListener('click', event => {
    const button = event.target.closest('.mode-control [data-mode]');
    if (!button || button.dataset.mode === activeMode) return;
    activeMode = button.dataset.mode;
    render();
  });
  manageOwnedGames.addEventListener('click', renderOwnedGamesChooser);
  searchInput.addEventListener('input', () => { searchQuery = searchInput.value; render(); });
  searchPanel.addEventListener('submit', e => e.preventDefault());
  document.querySelector('.dock').addEventListener('click', e => {
    const button = e.target.closest('[data-view]'); if (!button) return;
    view = button.dataset.view;
    document.querySelectorAll('.dock button').forEach(b => b.classList.toggle('active', b === button));
    render();
    if (view === 'search') searchInput.focus();
    window.scrollTo({top: 0, behavior: 'smooth'});
  });
  render();
})();
