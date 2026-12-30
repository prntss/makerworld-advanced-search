(() => {
  const panel = document.createElement('section');
  panel.id = 'mw-advanced-search';
  panel.innerHTML = `<details><summary>
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M2 4h20l-8 9v6l-4 2v-8z"/></svg>
    <span>Filters</span></summary><div class="mw-fields">
    <label>Require all <input data-field="all" placeholder='pegboard "wall mount"'></label>
    <label>Require at least one <input data-field="any" placeholder="holder, bracket"></label>
    <label>Hide if any match <input data-field="excluded" placeholder="skadis, ikea"></label>
    <small>Use commas or spaces. Quote phrases.</small>
    <fieldset class="mw-hide">
      <legend>Hide</legend>
      <label><input type="checkbox" value="collections">Collections</label>
      <label><input type="checkbox" value="campaigns">Crowdfunded</label>
      <label><input type="checkbox" value="makerLab">MakerLab</label>
      <label><input type="checkbox" value="discover">Discover more</label>
    </fieldset>
    <label class="mw-auto"><input type="checkbox" checked> Auto-load up to 24 matches</label>
    <div class="mw-progress" role="status"></div>
    <footer><p class="mw-status" role="status"></p><button type="button">Clear filters</button></footer></div></details>`;
  document.body.append(panel);
  const details = panel.querySelector('details');
  const caption = panel.querySelector('summary span');
  const typeFilters = [...panel.querySelectorAll('.mw-hide input:not([value="discover"])')];
  const hideDiscover = panel.querySelector('[value="discover"]');
  const hasTypeFilter = () => typeFilters.some(input => input.checked);
  const inputs = Object.fromEntries([...panel.querySelectorAll('[data-field]')].map(el => [el.dataset.field, el]));
  const status = panel.querySelector('.mw-status');
  let hidden = new Set();
  function applyHidden(next) {
    // Showing every card before filtering can retrigger the site's lazy loading.
    for (const card of hidden) {
      if (!next.has(card)) card.classList.remove('mw-filter-hidden');
    }
    for (const card of next) {
      if (!card.classList.contains('mw-filter-hidden')) card.classList.add('mw-filter-hidden');
    }
    hidden = next;
  }

  function setText(element, text) {
    if (element.textContent !== text) element.textContent = text;
  }
  const automatic = panel.querySelector('.mw-auto input');
  const progress = panel.querySelector('.mw-progress');
  const stop = document.createElement('button');
  stop.type = 'button';
  stop.textContent = 'Stop';
  stop.addEventListener('click', () => cancelFill());
  let timer, fillTimer, run;
  let loaded = 0, matches = 0;

  function cancelFill(message = '', restore = true) {
    clearTimeout(fillTimer);
    if (run && restore) window.scrollTo({ top: run.start, behavior: 'instant' });
    run = null;
    progress.textContent = message;
  }

  function nextBatch() {
    if (matches >= 24 || !loaded || document.hidden) return cancelFill();
    if (run.attempts === 5) return cancelFill('Auto-load limit reached.');
    run.attempts++;
    run.before = loaded;
    progress.replaceChildren(`Loading more · ${run.attempts}/5 `, stop);
    window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' });
    fillTimer = setTimeout(() => cancelFill('No new cards loaded.'), 5000);
  }

  function queueFill() {
    cancelFill();
    if (!automatic.checked) return;
    fillTimer = setTimeout(() => {
      update();
      if (!loaded || matches >= 24 || document.hidden) return;
      run = { start: window.scrollY, attempts: 0 };
      nextBatch();
    }, 900);
  }
  function cardFor(link) {
    // The thumbnail and title share a card. Hide its grid slot so results reflow.
    const design = link.closest('.js-design-card');
    if (design) {
      const wrapper = design.closest('.card-wrapper') || design;
      const slot = wrapper.parentElement;
      if (slot?.children.length === 1 && slot.parentElement &&
          getComputedStyle(slot.parentElement).display === 'grid') return slot;
      return wrapper;
    }
    // Select the smallest enclosing element with one distinct model link and an image.
    if (link.querySelector('img') && link.textContent.trim()) return link;
    let node = link.parentElement;
    for (let i = 0; node && i < 7; i++, node = node.parentElement) {
      if (node.matches('main, body') || node.querySelector('a[href*="/collections/"]')) break;
      if (!node.querySelector('img')) continue;
      const links = [...node.querySelectorAll('a[href*="/models/"]')];
      const ids = new Set(links.map(a => (a.getAttribute('href') || '').match(/\/models\/(\d+)/)?.[1]).filter(Boolean));
      if (ids.size === 1 && (node.textContent || '').trim().length >= 3) return node;
      if (ids.size > 1) break;
    }
    return null;
  }
  function update() {
    const all = parseTerms(inputs.all.value), any = parseTerms(inputs.any.value), excluded = parseTerms(inputs.excluded.value);
    const next = new Set();
    loaded = matches = 0;
    const hasTerms = Boolean(all.length || any.length || excluded.length);
    const filterCards = hasTypeFilter() || hasTerms;
    const active = filterCards || hideDiscover.checked;
    const onSearch = /^\/(?:[^/]+\/)?search(?:\/|$)/.test(location.pathname);
    if (!onSearch) {
      applyHidden(next);
      caption.textContent = 'Filters';
      setText(status, 'Search MakerWorld to apply these filters.');
      return;
    }
    caption.textContent = active ? 'Filters on' : 'Filters';
    // Related searches occupy a grid slot but never count as results.
    if (hideDiscover.checked) {
      for (const strip of document.querySelectorAll('[data-trackid^="search-discover-"]')) {
        const slot = strip.parentElement;
        next.add(slot?.children.length === 1 && slot.parentElement &&
          getComputedStyle(slot.parentElement).display === 'grid' ? slot : strip);
      }
    }
    if (!details.open && !filterCards) return applyHidden(next);
    const links = [...document.querySelectorAll('a[href*="/models/"]')].filter(a => /\/models\/\d+/.test(a.getAttribute('href') || ''));
    const collections = new Set([...document.querySelectorAll('a[href*="/collections/"]')]
      .filter(link => /\/collections\/\d+/.test(link.pathname) && !link.closest('nav, header, footer, aside')));
    // Campaign thumbnails and titles both link to the same grid item.
    const campaigns = new Set([...document.querySelectorAll('a[href*="/crowdfunding/"]')]
      .filter(link => /\/crowdfunding\/\d+/.test(link.pathname))
      .map(link => link.closest('.card-wrapper')).filter(Boolean));
    const makerLab = new Set(document.querySelectorAll('[data-trackid^="makerlab-card-"]:has(a[href*="/makerlab/"])'));
    const groups = { collections, campaigns, makerLab };
    const excludedGroups = typeFilters.filter(input => input.checked).map(input => groups[input.value]);
    const cards = new Set([...links.map(cardFor).filter(Boolean), ...collections, ...campaigns, ...makerLab]);
    let matched = 0;
    for (const card of cards) {
      const excludedType = excludedGroups.some(group => group.has(card));
      if (!excludedType && (!hasTerms || matchesTerms(card.textContent || '', all, any, excluded))) matched++;
      else next.add(card);
    }
    applyHidden(next);
    if (filterCards) {
      loaded = cards.size;
      matches = matched;
      if (run && matches >= 24) cancelFill();
      else if (run && loaded > run.before) {
        // Schedule once per batch even if cards continue streaming in.
        run.before = Infinity;
        clearTimeout(fillTimer);
        fillTimer = setTimeout(nextBatch, 800);
      }
    }
    setText(status, cards.size ? `${matched} of ${cards.size} loaded cards` : 'No cards detected yet.');
  }
  function schedule() {
    if (!timer) timer = setTimeout(() => { timer = null; update(); }, 200);
  }
  details.addEventListener('toggle', update);
  window.navigation?.addEventListener('currententrychange', () => {
    cancelFill('', false);
    update();
  });
  function yieldToReader() { cancelFill('', false); }
  window.addEventListener('wheel', yieldToReader, { passive: true });
  window.addEventListener('touchmove', yieldToReader, { passive: true });
  window.addEventListener('keydown', event => {
    if (['PageUp', 'PageDown', 'Home', 'End', 'ArrowUp', 'ArrowDown', 'Escape'].includes(event.key)) yieldToReader();
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) cancelFill(); });
  automatic.addEventListener('change', queueFill);
  for (const input of Object.values(inputs)) input.addEventListener('input', () => { schedule(); queueFill(); });
  hideDiscover.addEventListener('change', update);
  for (const toggle of typeFilters) {
    toggle.addEventListener('change', () => { queueFill(); update(); });
  }
  panel.querySelector('footer button').addEventListener('click', () => {
    cancelFill();
    hideDiscover.checked = false;
    for (const toggle of typeFilters) toggle.checked = false;
    for (const input of Object.values(inputs)) input.value = '';
    update();
  });
  const resultSelector = [
    '[data-trackid^="search-discover-"]', '.card-wrapper', '.js-design-card', '[data-trackid^="makerlab-card-"]',
    'a[href*="/models/"]', 'a[href*="/collections/"]', 'a[href*="/crowdfunding/"]'
  ].join(',');
  function affectsResults(record) {
    const target = record.target.nodeType === Node.ELEMENT_NODE ? record.target : record.target.parentElement;
    if (panel.contains(target)) return false;
    if (target?.closest(resultSelector)) return true;
    return [...record.addedNodes, ...record.removedNodes].some(node =>
      node.nodeType === Node.ELEMENT_NODE && (node.matches(resultSelector) || node.querySelector(resultSelector)));
  }
  new MutationObserver(records => {
    if (timer || (!details.open && !hideDiscover.checked && !hasTypeFilter() &&
        !Object.values(inputs).some(input => input.value))) return;
    if (records.some(affectsResults)) schedule();
  }).observe(document.body, { childList: true, characterData: true, subtree: true });
  update();
})();
