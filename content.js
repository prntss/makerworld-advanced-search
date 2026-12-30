(() => {
  const panel = document.createElement('section');
  panel.id = 'mw-advanced-search';
  panel.innerHTML = `<details><summary>
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M2 4h20l-8 9v6l-4 2v-8z"/></svg>
    <span>Filters</span></summary><div class="mw-fields">
    <label>Require all <input data-field="all" placeholder='pegboard "wall mount"'></label>
    <label>Require at least one <input data-field="any" placeholder="holder, bracket"></label>
    <label>Hide if any match <input data-field="excluded" placeholder="skadis, ikea"></label>
    <small>Separate words with spaces or commas. Quote phrases.</small>
    <label class="mw-auto"><input type="checkbox" checked> Auto-load up to 24 matches</label>
    <div class="mw-progress" role="status"></div>
    <footer><p class="mw-status" role="status"></p><button type="button">Clear filters</button></footer></div></details>`;
  document.body.append(panel);
  const details = panel.querySelector('details');
  const caption = panel.querySelector('summary span');
  const inputs = Object.fromEntries([...panel.querySelectorAll('[data-field]')].map(el => [el.dataset.field, el]));
  const status = panel.querySelector('.mw-status');
  const hidden = new Set();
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
    for (const node of hidden) node.classList.remove('mw-filter-hidden');
    hidden.clear();
    loaded = matches = 0;
    const active = Boolean(all.length || any.length || excluded.length);
    if (!/^\/(?:[^/]+\/)?search(?:\/|$)/.test(location.pathname)) {
      caption.textContent = 'Filters';
      status.textContent = 'Search MakerWorld to apply these filters.';
      return;
    }
    caption.textContent = active ? 'Filters on' : 'Filters';
    if (!details.open && !active) return;
    const links = [...document.querySelectorAll('a[href*="/models/"]')].filter(a => /\/models\/\d+/.test(a.getAttribute('href') || ''));
    const collections = [...document.querySelectorAll('a[href*="/collections/"]')].filter(a => /\/collections\/\d+/.test(a.getAttribute('href') || ''));
    const cards = new Set([...links.map(cardFor).filter(Boolean), ...collections]);
    let matched = 0;
    for (const card of cards) {
      if (matchesTerms(card.textContent || '', all, any, excluded)) matched++;
      else { card.classList.add('mw-filter-hidden'); hidden.add(card); }
    }
    if (active) {
      loaded = cards.size;
      matches = matched;
      if (run && matches >= 24) cancelFill();
      else if (run && loaded > run.before) {
        run.before = loaded;
        clearTimeout(fillTimer);
        fillTimer = setTimeout(nextBatch, 800);
      }
    }
    status.textContent = cards.size ? `${matched} of ${cards.size} loaded cards` : 'No cards detected yet.';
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
  panel.querySelector('button').addEventListener('click', () => { cancelFill(); for (const input of Object.values(inputs)) input.value = ''; update(); });
  new MutationObserver(records => { if ((details.open || hidden.size || Object.values(inputs).some(input => input.value)) && records.some(r => !panel.contains(r.target))) schedule(); }).observe(document.body, { childList: true, subtree: true });
  update();
})();
