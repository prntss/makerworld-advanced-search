(() => {
  const panel = document.createElement('section');
  panel.id = 'mw-advanced-search';
  const name = 'MakerWorld Advanced Search';
  const icon = `<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" stroke-width="2" stroke-linecap="round">
    <path d="M3 6h4m4 0h10M3 12h10m4 0h4M3 18h6m4 0h8"/>
    <circle cx="9" cy="6" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="11" cy="18" r="2"/>
  </svg>`;
  const launcher = document.createElement('button');
  launcher.id = 'mw-advanced-button';
  launcher.type = 'button';
  launcher.innerHTML = icon;
  launcher.title = name;
  launcher.setAttribute('aria-label', name);
  launcher.setAttribute('aria-controls', panel.id);
  launcher.setAttribute('aria-expanded', 'false');
  panel.hidden = true;
  panel.setAttribute('aria-label', name);
  panel.innerHTML = `<div class="mw-fields">
    <div class="mw-heading">${icon}Advanced Search<button type="button" aria-label="Close advanced search">×</button></div>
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
    <footer><p class="mw-status" role="status"></p><button type="button">Clear filters</button></footer></div>`;
  const notice = document.createElement('div');
  notice.id = 'mw-result-notice';
  notice.setAttribute('role', 'status');
  notice.innerHTML = `${icon}<span><strong>${name}:</strong> </span>`;
  const noticeText = document.createTextNode('');
  notice.querySelector('span').append(noticeText);
  notice.hidden = true;
  document.body.append(panel);
  const typeFilters = [...panel.querySelectorAll('.mw-hide input:not([value="discover"])')];
  const hideDiscover = panel.querySelector('[value="discover"]');
  const hasTypeFilter = () => typeFilters.some(input => input.checked);
  function positionPanel() {
    if (panel.hidden) return;
    const rect = launcher.getBoundingClientRect();
    const below = rect.bottom + 10;
    const above = rect.top > innerHeight / 2;
    panel.style.left = Math.max(8, Math.min(rect.right - panel.offsetWidth, innerWidth - panel.offsetWidth - 8)) + 'px';
    panel.style.top = above ? 'auto' : Math.max(8, below) + 'px';
    panel.style.bottom = above ? Math.max(8, innerHeight - rect.top + 10) + 'px' : 'auto';
    panel.style.maxHeight = Math.max(100, above ? rect.top - 18 : innerHeight - below - 8) + 'px';
  }
  function mountLauncher() {
    const field = document.querySelector(searchInput);
    // Keep settings reachable on pages without the search header.
    if (field) field.after(launcher);
    else document.body.append(launcher);
    positionPanel();
  }
  function openPanel(open) {
    panel.hidden = !open;
    launcher.setAttribute('aria-expanded', String(open));
    update();
    positionPanel();
    if (open) inputs.all.focus({ preventScroll: true });
    else launcher.focus({ preventScroll: true });
  }
  launcher.addEventListener('mousedown', event => event.preventDefault());
  launcher.addEventListener('click', event => {
    event.stopPropagation();
    openPanel(panel.hidden);
  });
  panel.querySelector('.mw-heading button').addEventListener('click', () => openPanel(false));
  document.addEventListener('pointerdown', event => {
    if (!panel.hidden && !panel.contains(event.target) && !launcher.contains(event.target)) {
      panel.hidden = true;
      launcher.setAttribute('aria-expanded', 'false');
    }
  }, true);
  window.addEventListener('resize', positionPanel);
  window.addEventListener('scroll', positionPanel, { passive: true });
  function setLoading(busy) {
    launcher.setAttribute('aria-busy', String(busy));
    launcher.title = busy ? name + ' — Loading results' : name;
  }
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
  let awaitingResults = false;

  let resultsGrid, settleTimer;
  let lastBatchAt = -Infinity;

  // Filtering can keep MakerWorld's infinite-scroll trigger visible after our last scroll.
  // Watch the site's own footer and allow a quiet interval between batches.
  function siteState() {
    const footer = resultsGrid?.parentElement?.nextElementSibling;
    // At the end the heading replaces the loader and its scroll trigger.
    if (footer?.querySelector('h1[aria-label]')) return 'done';
    if (footer?.matches('.MuiStack-root:has(svg), [role="progressbar"]')) return 'loading';
    const hasMore = footer?.nextElementSibling?.querySelector('h1[aria-label]');
    const triggerVisible = hasMore && footer.getBoundingClientRect().top < innerHeight;
    const remaining = (triggerVisible ? 6000 : 1800) - (performance.now() - lastBatchAt);
    if (remaining <= 0) return hasMore ? 'paused' : 'done';
    settleTimer = setTimeout(update, Math.ceil(remaining));
    return 'loading';
  }

  function renderNotice() {
    clearTimeout(settleTimer);
    const scrolling = Boolean(run || fillTimer) && matches < 24;
    const state = scrolling ? 'loading' : loaded && !matches ? siteState() : 'done';
    if (!scrolling) setLoading(state === 'loading');
    notice.hidden = !loaded || (!scrolling && matches > 0);
    if (notice.hidden) return;
    const text = {
      loading: 'Loading more results and applying your filters. Please wait.',
      paused: `Loading paused after ${loaded} cards. More results may be available.`,
      done: 'No loaded results match your filters. Try changing or clearing them.'
    }[state];
    if (noticeText.data !== text) noticeText.data = text;
  }

  function resetFill(restore) {
    awaitingResults = false;
    clearTimeout(fillTimer);
    fillTimer = null;
    if (run && restore) window.scrollTo({ top: run.start, behavior: 'instant' });
    run = null;
  }

  function cancelFill(message = '', restore = true) {
    resetFill(restore);
    renderNotice();
    setText(progress, message);
  }

  function nextBatch() {
    if (matches >= 24 || !loaded || document.hidden) return cancelFill();
    if (run.attempts === 5) return cancelFill('Auto-load limit reached.');
    setLoading(true);
    run.attempts++;
    run.before = loaded;
    progress.replaceChildren(`Loading more · ${run.attempts}/5 `, stop);
    window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' });
    fillTimer = setTimeout(() => cancelFill('No new cards loaded.'), 5000);
  }

  function queueFill() {
    const submitted = awaitingResults;
    if (!automatic.checked) return cancelFill();
    resetFill(true);
    setText(progress, '');
    setLoading(Boolean(submitted && matches < 24));
    fillTimer = setTimeout(() => {
      update();
      if (!loaded || matches >= 24 || document.hidden) return cancelFill();
      run = { start: window.scrollY, attempts: 0 };
      nextBatch();
    }, 900);
    renderNotice();
  }
  // Carry filters across a single same-tab navigation without adding them to the URL.
  const pendingKey = 'mw-advanced-search:pending';
  const onSearchPage = () => /^\/(?:[^/]+\/)?search(?:\/|$)/.test(location.pathname);
  function submitSearch(event, input) {
    if (!input) return;
    const query = parseSearchQuery(input.value);
    if (!query) return;
    const locale = location.pathname.match(/^\/([a-z]{2}(?:-[a-z]+)?)(?:\/|$)/i)?.[1];
    // Keep the current result tab, sort order and native filters when refining a search.
    const url = onSearchPage() ? new URL(location.href) :
      new URL(locale ? `/${locale}/search` : '/search', location.origin);
    url.hash = '';
    url.searchParams.delete('page');
    url.searchParams.set('keyword', query.keyword);
    const hide = [...panel.querySelectorAll('.mw-hide input:checked')].map(toggle => toggle.value);
    try {
      sessionStorage.setItem(pendingKey, JSON.stringify({
        ...query, original: input.value, hide, auto: automatic.checked, created: Date.now()
      }));
    } catch {
      return; // Let MakerWorld handle the search if tab storage is blocked.
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    cancelFill('', false);
    setLoading(true);
    location.assign(url.href);
  }

  const searchInput = '.search-input input[type="text"]';
  let displayedQuery;
  function writeSearch(input, value) {
    input.value = value;
    // Keep the site's controlled input in sync without submitting a new search.
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }
  function restoreSearch() {
    if (!displayedQuery || !onSearchPage()) return;
    const { original, keyword } = displayedQuery;
    for (const input of document.querySelectorAll(searchInput)) {
      if (!input.value || input.value === keyword) writeSearch(input, original);
    }
  }
  // Hydration can reset .value on the same node without emitting an event.
  // Recheck briefly during startup and yield permanently to the first edit.
  let reconciliation = 0;
  function reconcileSearch() {
    const revision = ++reconciliation;
    const query = displayedQuery;
    restoreSearch();
    for (const delay of [150, 500, 1200, 2500, 5000, 10000]) {
      setTimeout(() => {
        if (revision === reconciliation && displayedQuery === query) restoreSearch();
      }, delay);
    }
  }
  function clearSearchTerms() {
    if (!displayedQuery) return;
    const { original, keyword } = displayedQuery;
    displayedQuery = null;
    for (const input of document.querySelectorAll(searchInput)) {
      if (input.value === original) writeSearch(input, keyword);
    }
  }
  window.addEventListener('focusin', event => {
    if (event.target.matches?.(searchInput)) restoreSearch();
  }, true);
  window.addEventListener('input', event => {
    if (event.isTrusted && event.target.matches?.(searchInput)) displayedQuery = null;
  }, true);
  window.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.isComposing || event.keyCode === 229 ||
        event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    if (event.target.matches?.(searchInput)) submitSearch(event, event.target);
  }, true);
  window.addEventListener('click', event => {
    if (event.target.closest?.('.search-input .clear-icon')) displayedQuery = null;
    const icon = event.target.closest?.('.search-input .search-icon-box');
    if (icon) submitSearch(event, icon.closest('.search-input').querySelector('input[type="text"]'));
  }, true);

  function takeSearch() {
    let query;
    try {
      const raw = sessionStorage.getItem(pendingKey);
      if (!raw) return;
      sessionStorage.removeItem(pendingKey);
      query = JSON.parse(raw);
    } catch {
      return;
    }
    if (!query || !onSearchPage() ||
        new URLSearchParams(location.search).get('keyword') !== query.keyword ||
        !(Date.now() - query.created < 60000) || !Array.isArray(query.hide)) return;
    if (typeof query.original === 'string') {
      displayedQuery = query;
      reconcileSearch();
    }
    inputs.all.value = query.all;
    inputs.excluded.value = query.excluded;
    for (const toggle of [...typeFilters, hideDiscover]) toggle.checked = query.hide.includes(toggle.value);
    automatic.checked = query.auto;
    return true;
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
    const previousCount = loaded;
    loaded = matches = 0;
    const hasTerms = Boolean(all.length || any.length || excluded.length);
    const filterCards = hasTypeFilter() || hasTerms;
    const active = filterCards || hideDiscover.checked;
    const onSearch = onSearchPage();
    if (!onSearch || !filterCards) {
      clearTimeout(settleTimer);
      resultsGrid = null;
      lastBatchAt = -Infinity;
      if (!run && !fillTimer) setLoading(false);
    }
    if (!onSearch) {
      notice.hidden = true;
      applyHidden(next);
      launcher.removeAttribute('data-active');
      setText(status, 'Search MakerWorld to apply these filters.');
      return;
    }
    launcher.toggleAttribute('data-active', active);
    if (!filterCards) notice.hidden = true;
    // Related searches occupy a grid slot but never count as results.
    if (hideDiscover.checked) {
      for (const strip of document.querySelectorAll('[data-trackid^="search-discover-"]')) {
        const slot = strip.parentElement;
        next.add(slot?.children.length === 1 && slot.parentElement &&
          getComputedStyle(slot.parentElement).display === 'grid' ? slot : strip);
      }
    }
    if (panel.hidden && !filterCards) return applyHidden(next);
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
      resultsGrid = cards.values().next().value?.parentElement;
      if (loaded > previousCount && (previousCount || awaitingResults || run)) {
        lastBatchAt = performance.now();
      }
      if (awaitingResults && loaded) queueFill();
      if (run && matches >= 24) cancelFill();
      else if (run && loaded > run.before) {
        // Schedule once per batch even if cards continue streaming in.
        run.before = Infinity;
        clearTimeout(fillTimer);
        fillTimer = setTimeout(nextBatch, 800);
      }
    }
    renderNotice();
    if (!notice.hidden) {
      // Keep one inline status above the grid as batches arrive.
      const grid = resultsGrid;
      if (grid && grid !== document.body && notice.nextElementSibling !== grid) grid.before(notice);
    }
    setText(status, cards.size ? `${matched} of ${cards.size} loaded cards` : 'No cards detected yet.');
  }
  function schedule() {
    if (!timer) timer = requestAnimationFrame(() => { timer = null; update(); });
  }
  window.addEventListener('pagehide', () => cancelFill('', false));
  window.navigation?.addEventListener('currententrychange', () => {
    if (displayedQuery && onSearchPage()) {
      if (new URLSearchParams(location.search).get('keyword') === displayedQuery.keyword) {
        reconcileSearch();
      } else {
        // A different native search should not inherit the previous query's operators.
        for (const key of ['all', 'excluded']) {
          if (inputs[key].value === displayedQuery[key]) inputs[key].value = '';
        }
        displayedQuery = null;
      }
    }
    cancelFill('', false);
    update();
  });
  function yieldToReader() { cancelFill('', false); }
  window.addEventListener('wheel', yieldToReader, { passive: true });
  window.addEventListener('touchmove', yieldToReader, { passive: true });
  window.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !panel.hidden) openPanel(false);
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
    clearSearchTerms();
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
    // The native spinner and end marker are siblings of the grid wrapper.
    if (!matches && target === resultsGrid?.parentElement?.parentElement &&
        target !== document.body) return true;
    if (target?.closest(resultSelector)) return true;
    return [...record.addedNodes, ...record.removedNodes].some(node =>
      node.nodeType === Node.ELEMENT_NODE && (node.matches(resultSelector) || node.querySelector(resultSelector)));
  }
  new MutationObserver(records => {
    // MakerWorld can replace the header after the results page first renders.
    if (!launcher.isConnected || records.some(record => [...record.addedNodes].some(node =>
      node.nodeType === Node.ELEMENT_NODE && (node.matches(searchInput) || node.querySelector(searchInput))))) {
      mountLauncher();
      restoreSearch();
    }
    if (timer || (panel.hidden && !hideDiscover.checked && !hasTypeFilter() &&
        !Object.values(inputs).some(input => input.value))) return;
    if (records.some(affectsResults)) schedule();
  }).observe(document.body, { childList: true, characterData: true, subtree: true });
  mountLauncher();
  awaitingResults = takeSearch();
  if (awaitingResults) {
    setLoading(true);
    fillTimer = setTimeout(() => cancelFill(), 10000);
  }
  update();
})();
