const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const extensionDir = process.env.EXTENSION_DIR || __dirname;

(async () => {
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    executablePath: process.env.CHROMIUM_PATH,
    args: [`--disable-extensions-except=${extensionDir}`, `--load-extension=${extensionDir}`]
  });
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(2500);
    await page.route('https://makerworld.com/**', route => route.fulfill({
      contentType: 'text/html; charset=utf-8',
      body: '<div class="search-input" style="position:sticky;top:0;display:flex;z-index:1"><div class="search-icon-box"><svg width="16" height="16"></svg></div><input type="text"></div><main><a href="/en/models/123-test"><img>Skadis bracket</a><a href="/en/collections/456">Shelf</a></main>'
    }));
    const launcher = page.locator('.search-input #mw-advanced-button');
    await page.route('https://makerworld.com/fr/**', route => route.fulfill({
      contentType: 'text/html; charset=utf-8',
      body: `<div class="search-input"><div class="input-wrapper">
        <button class="search-icon-box"><span>Search</span></button><input type="text">
        </div></div><main>
        <a href="/fr/models/1"><img>Pegboard wall mount system</a>
        <a href="/fr/models/2"><img>IKEA system</a>
        <a href="/fr/models/3"><img>SKÅDIS system</a>
        <a href="/fr/models/4"><img>Pegboard hook</a></main>
        <script>
          document.querySelector('input').value = new URLSearchParams(location.search).get('keyword') || '';
          document.querySelector('input').onkeydown = e => {
            if (e.key === 'Enter') document.title = 'Native search';
          };
        </script>`
    }));
    await page.goto('https://makerworld.com/fr/home');
    const search = page.locator('.search-input input');
    await launcher.click();
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#mw-advanced-search').isVisible(), false);
    await search.fill('snap-fit C++');
    await search.press('Enter');
    assert.equal(await page.title(), 'Native search');
    await launcher.click();
    await page.getByRole('checkbox', { name: /Auto-load/ }).uncheck();
    await page.getByRole('checkbox', { name: /Collections/ }).check();
    await search.fill('pegboard +system -skadis, -ikea');
    await search.press('Enter');
    await page.waitForURL('https://makerworld.com/fr/search?keyword=pegboard');
    await launcher.click();
    assert.equal(await search.inputValue(), 'pegboard +system -skadis, -ikea');
    assert.equal(await page.locator('[data-field=all]').inputValue(), 'system');
    assert.equal(await page.locator('[data-field=excluded]').inputValue(), 'skadis, ikea');
    assert.equal(await page.getByRole('checkbox', { name: /Auto-load/ }).isChecked(), false);
    assert.equal(await page.getByRole('checkbox', { name: /Collections/ }).isChecked(), true);
    assert.deepEqual(await page.locator('main a:visible').allTextContents(), ['Pegboard wall mount system']);
    await search.fill('snap-fit pegboard +"wall mount" -"desk stand"');
    await page.getByText('Search', { exact: true }).click();
    await page.waitForURL('https://makerworld.com/fr/search?keyword=snap-fit+pegboard');
    await page.getByText('Pegboard hook').waitFor({state: 'hidden'});
    assert.deepEqual(await page.locator('main a:visible').allTextContents(), ['Pegboard wall mount system']);
    assert.equal(await search.inputValue(), 'snap-fit pegboard +"wall mount" -"desk stand"');
    await search.fill('pegboard +"wall mount"');
    await search.press('Enter');
    await page.waitForURL('https://makerworld.com/fr/search?keyword=pegboard');
    await launcher.click();
    assert.equal(await search.inputValue(), 'pegboard +"wall mount"');
    // Hydration writes the URL keyword back to the existing input without an input event.
    await search.evaluate(input => { input.value = 'pegboard'; });
    await page.waitForFunction(() => document.querySelector('.search-input input').value === 'pegboard +"wall mount"');
    await search.evaluate(input => {
      const replacement = input.cloneNode();
      replacement.value = 'pegboard';
      input.replaceWith(replacement);
    });
    await page.waitForFunction(() => document.querySelector('.search-input input').value === 'pegboard +"wall mount"');
    await page.getByText('Clear filters').click();
    assert.equal(await search.inputValue(), 'pegboard');
    await search.fill('new draft');
    await page.getByText('Clear filters').click();
    assert.equal(await search.inputValue(), 'new draft');
    await page.reload();
    assert.equal(await page.locator('main a:visible').count(), 4);
    console.log('Native search, Enter, icon, quoted phrases and reset passed');
    // Native tab, sort and filter controls change the URL without replacing the document.
    await page.goto('https://makerworld.com/fr/search/models?keyword=box&orderBy=downloadCount&model_tag=custom&page=3');
    await search.fill('pegboard +system -ikea');
    await search.press('Enter');
    await page.waitForURL(url => url.searchParams.get('keyword') === 'pegboard');
    const target = new URL(page.url());
    assert.equal(target.pathname, '/fr/search/models');
    assert.equal(target.searchParams.get('orderBy'), 'downloadCount');
    assert.equal(target.searchParams.get('model_tag'), 'custom');
    assert.equal(target.searchParams.has('page'), false);
    await launcher.click();
    await page.getByRole('checkbox', { name: /Auto-load/ }).uncheck();
    await launcher.click();
    await page.evaluate(() => {
      history.pushState({}, '', '/fr/search/models?keyword=pegboard&orderBy=likes&model_tag=custom');
      document.querySelector('.search-input input').value = 'pegboard';
      const grid = document.querySelector('main');
      grid.prepend(grid.children[2]);
    });
    await page.waitForFunction(() => document.querySelector('.search-input input').value === 'pegboard +system -ikea');
    assert.deepEqual(await page.locator('main a:visible').allTextContents(),
      ['SKÅDIS system', 'Pegboard wall mount system']);
    await page.evaluate(() => {
      history.pushState({}, '', '/fr/search/collections?keyword=pegboard');
      document.querySelector('.search-input input').value = 'pegboard';
      document.querySelector('main').innerHTML =
        '<a href="/fr/collections/1">Shelf system</a><a href="/fr/collections/2">IKEA system</a>';
    });
    await page.waitForFunction(() => document.querySelector('.search-input input').value === 'pegboard +system -ikea');
    await page.getByText('IKEA system').waitFor({state: 'hidden'});
    assert.deepEqual(await page.locator('main a:visible').allTextContents(), ['Shelf system']);
    // A newly loaded batch should be filtered by the next paint.
    assert.equal(await page.evaluate(async () => {
      const card = document.createElement('a');
      card.href = '/fr/collections/3';
      card.textContent = 'IKEA shelf system';
      document.querySelector('main').append(card);
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      return card.getClientRects().length;
    }), 0);
    await page.goBack();
    assert.equal(new URL(page.url()).searchParams.get('model_tag'), 'custom');
    await page.goForward();
    assert.equal(new URL(page.url()).pathname, '/fr/search/collections');
    await search.fill('unfinished draft');
    await page.evaluate(() => history.replaceState({}, '', '?keyword=pegboard&orderBy=likes'));
    await page.waitForTimeout(300);
    assert.equal(await search.inputValue(), 'unfinished draft');
    console.log('Native sort, filter, tab, history, result order and draft checks passed');
    for (const path of ['/en/search/models?keyword=test', '/en/models/123-test', '/en', '/search']) {
      await page.goto('https://makerworld.com' + path);
      console.log(path, 'launcher visible:', await launcher.isVisible());
      if (path === '/en') await page.evaluate(() => history.pushState({}, '', '/en/search/models'));
      assert.ok(await launcher.isVisible(), 'missing launcher on ' + path);
    }
    await launcher.click();
    await page.locator('[data-field=excluded]').fill('skadis');
    await page.getByText('Skadis bracket').waitFor({ state: 'hidden' });
    assert.ok(await page.getByText('Shelf').isVisible());
    await launcher.click();
    await page.evaluate(() => history.pushState({}, '', '/en/models/123-test'));
    await page.getByText('Skadis bracket').waitFor();
    await page.evaluate(() => history.pushState({}, '', '/en/search/models'));
    await page.getByText('Skadis bracket').waitFor({ state: 'hidden' });
    await launcher.click();
    await page.getByText('Clear filters').click();
    assert.ok(await page.getByText('Skadis bracket').isVisible());
    const model = (id, title) => `
      <div id="slot-${id}"><div class="card-wrapper"><div class="js-design-card">
        <a href="/en/models/${id}"><img></a>
        <div class="design-bottom-row"><a href="/en/models/${id}">${title}</a><img>Creator</div>
      </div></div></div>`;
    await page.locator('main').evaluate((grid, html) => {
      grid.style.display = 'grid';
      grid.style.gridTemplateColumns = 'repeat(2, 200px)';
      grid.innerHTML = html;
    }, model(1, 'Hooks') + model(2, 'IKEA SKÅDIS Pegboard') + '<a href="/en/collections/789">Shelf</a>');
    await page.locator('[data-field=all]').fill('skadis, ikea, IKEA,');
    await page.getByText('Hooks').waitFor({ state: 'hidden' });
    assert.match(await page.locator('.mw-status').innerText(), /1 of 3/);
    assert.equal(await page.locator('#slot-1').boundingBox(), null);
    assert.equal((await page.locator('#slot-2').boundingBox()).x, (await page.locator('main').boundingBox()).x);
    await page.getByText('Clear filters').click();
    await page.locator('[data-field=excluded]').fill('skadis, ikea');
    await page.locator('#slot-2').waitFor({ state: 'hidden' });
    assert.ok(await page.getByText('Hooks').isVisible());
    await page.getByText('Clear filters').click();
    const campaign = page.getByRole('checkbox', { name: /Crowdfunded/ });
    const notice = page.getByText('MakerWorld Advanced Search: No loaded results match', { exact: false });
    const loading = page.getByText('Loading more results and applying your filters. Please wait.', { exact: false });
    const autoLoad = page.getByRole('checkbox', { name: /Auto-load/ });
    await autoLoad.uncheck();
    const appendCampaign = () => page.locator('main').evaluate(grid => {
      grid.insertAdjacentHTML('beforeend', `
        <div class="card-wrapper"><a href="/en/crowdfunding/235-grid"><img></a>
        <a href="/en/crowdfunding/235-grid">Adaptive Grid</a></div>`);
    });
    await appendCampaign();
    await page.getByText('4 of 4 loaded cards').waitFor();
    assert.equal(await campaign.isChecked(), false);
    await campaign.check();
    await page.getByText('3 of 4 loaded cards').waitFor();
    assert.equal(await page.getByText('Adaptive Grid').isVisible(), false);
    await page.locator('[data-field=all]').fill('adaptive');
    await launcher.click();
    await notice.waitFor();
    await page.locator('main').evaluate(grid => grid.insertAdjacentHTML('beforeend',
      '<a href="/en/collections/321">Adaptive tools</a>'));
    await notice.waitFor({ state: 'hidden' });
    await launcher.click();
    await page.getByText('Clear filters').click();
    assert.equal(await campaign.isChecked(), false);
    assert.ok(await page.getByText('Adaptive Grid').isVisible());
    await campaign.check();
    await launcher.click();
    await appendCampaign();
    await page.waitForFunction(() => [...document.querySelectorAll('a[href*="/crowdfunding/"]')]
      .every(link => !link.getClientRects().length));
    await launcher.click();
    await page.locator('[data-field=all]').fill('absent');
    await notice.waitFor();
    await page.getByText('Clear filters').click();
    assert.equal(await notice.isVisible(), false);
    console.log('Crowdfunding, no matches, late results and clearing passed');
    const makerLab = page.getByRole('checkbox', { name: /MakerLab/ });
    const collections = page.getByRole('checkbox', { name: /Collections/ });
    assert.equal(await collections.isChecked(), false);
    await page.evaluate(() => {
      document.body.insertAdjacentHTML('afterbegin', '<nav><a href="/en/collections/42">Saved items</a></nav>');
    });
    const discover = page.getByRole('checkbox', { name: /Discover more/ });
    await page.locator('main').evaluate(grid => grid.insertAdjacentHTML('beforeend',
      '<div id="suggestions"><div data-trackid="search-discover-pegboard"><a href="/en/search?keyword=box">Related searches</a></div></div>'));
    assert.ok(await page.getByText('Related searches').isVisible());
    await discover.check();
    assert.equal(await page.locator('#suggestions').boundingBox(), null);
    await page.getByText('6 of 6 loaded cards').waitFor();
    await collections.check();
    assert.ok(await page.getByText('Saved items').isVisible());
    assert.equal(await page.getByText('Shelf').isVisible(), false);
    assert.ok(await page.getByText('Hooks').isVisible());
    await launcher.click();
    await page.locator('main').evaluate(grid => grid.insertAdjacentHTML('beforeend',
      '<a href="/en/collections/991-box">Box collection</a>'));
    await page.getByText('Box collection').waitFor({ state: 'hidden' });
    await launcher.click();
    await campaign.check();
    await makerLab.check();
    await page.getByText('2 of 7 loaded cards').waitFor();
    await page.getByText('Clear filters').click();
    assert.ok(await page.getByText('Box collection').isVisible());
    assert.ok(await page.getByText('Related searches').isVisible());
    assert.equal(await collections.isChecked(), false);
    console.log('Collections, combined filters and late arrivals passed');
    const insertLab = () => page.locator('main').evaluate(grid => grid.insertAdjacentHTML('beforeend',
      '<div data-trackid="makerlab-card-119"><a href="/en/makerlab/laserBoxMaker?from=search"><div class="card-wrapper">Just Launched Laser Box Maker</div></a></div>'));
    await page.locator('main').evaluate(grid => { grid.innerHTML = '<a href="/en/models/42"><img>MakerLab box</a>'; });
    await appendCampaign();
    await insertLab();
    await page.getByText('3 of 3 loaded cards').waitFor();
    assert.equal(await makerLab.isChecked(), false);
    assert.equal(await campaign.isChecked(), false);
    const labSlots = page.locator('[data-trackid^="makerlab-card-"]:visible');
    await makerLab.check();
    assert.equal(await labSlots.count(), 0);
    assert.ok(await page.getByText('Adaptive Grid').isVisible());
    await campaign.check();
    await page.getByText('1 of 3 loaded cards').waitFor();
    assert.ok(await page.getByText('MakerLab box').isVisible());
    await campaign.uncheck();
    await launcher.click();
    await insertLab();
    await page.waitForFunction(() => document.querySelectorAll('[data-trackid].mw-filter-hidden').length === 2);
    await launcher.click();
    await page.getByText('Clear filters').click();
    assert.equal(await labSlots.count(), 2);
    await page.locator('[data-field=all]').fill('adaptive');
    await page.getByText('1 of 4 loaded cards').waitFor();
    assert.ok(await page.getByText('Adaptive Grid').isVisible());
    await page.getByText('Clear filters').click();
    console.log('Independent MakerLab and campaign toggles passed');
    await page.locator('main').evaluate(grid => {
      grid.innerHTML = Array.from({length: 500}, (_, i) =>
        `<a href="/en/models/${i}"><img>${i < 3 ? 'Locking' : 'Plain'} box</a>`).join('');
    });
    for (let i = 0; i < 10; i++) await appendCampaign();
    await page.getByText('510 of 510 loaded cards').waitFor();
    await page.locator('[data-field=all]').fill('locking');
    await page.getByText('3 of 510 loaded cards').waitFor();
    // Lazy content can change in response to visibility changes.
    const writes = await page.evaluate(async () => {
      const grid = document.querySelector('main');
      const badge = document.createElement('span');
      let count = 0;
      const observer = new MutationObserver(records => {
        count += records.length;
        badge.textContent = String(count);
      });
      observer.observe(grid, { attributes: true, attributeFilter: ['class'], subtree: true });
      grid.append(badge);
      await new Promise(resolve => setTimeout(resolve, 1100));
      observer.disconnect();
      return count;
    });
    assert.equal(writes, 0, 'unchanged cards should not repeatedly change visibility');
    await page.getByText('Clear filters').click();
    console.log('510 cards, unchanged visibility writes:', writes);
    await autoLoad.check();
    // Simulate MakerWorld appending a page when its end marker enters view.
    await page.getByText('Clear filters').click();
    await page.locator('main').evaluate(grid => {
      grid.style.gridAutoRows = '220px';
      const marker = document.createElement('div');
      marker.style.height = '40px';
      grid.after(marker);
      let id = 100;
      function appendBatch() {
        for (let i = 0; i < 14; i++) {
          const card = document.createElement('a');
          card.href = '/en/models/' + id++;
          card.innerHTML = '<img>' + (i < 8 ? 'Hook' : 'Shelf');
          grid.append(card);
        }
      }
      grid.replaceChildren();
      appendBatch();
      new IntersectionObserver(entries => {
        if (entries.some(entry => entry.isIntersecting) && id < 142) appendBatch();
      }).observe(marker);
    });
    await page.evaluate(() => scrollTo(0, 100));
    await page.locator('[data-field=all]').fill('hook');
    await page.getByText('24 of 42 loaded cards').waitFor({ timeout: 6000 });
    assert.equal(await page.evaluate(() => scrollY), 100);
    await page.evaluate(() => scrollTo(0, 0));
    assert.equal(await page.locator('main a:visible').count(), 24);
    assert.equal(await loading.isVisible(), false);
    assert.equal(await notice.isVisible(), false);
    console.log('Two more batches filtered, scroll restored');
    await page.locator('[data-field=all]').fill('shelf');
    await page.getByRole('button', { name: 'Stop' }).waitFor();
    assert.ok(await loading.isVisible());
    assert.equal(await notice.isVisible(), false);
    const spinner = () => launcher.evaluate(icon =>
      getComputedStyle(icon, '::after').animationName === 'mw-loading' &&
      getComputedStyle(icon.querySelector('svg')).visibility === 'hidden');
    assert.ok(await spinner());
    assert.ok(await page.locator('.search-icon-box svg').isVisible());
    const scrollBeforeToggle = await page.evaluate(() => scrollY);
    await launcher.click();
    assert.ok(await spinner());
    await launcher.click();
    assert.ok(scrollBeforeToggle > 0);
    assert.equal(await page.evaluate(() => scrollY), scrollBeforeToggle);
    await page.getByRole('button', { name: 'Stop' }).click();
    assert.equal(await page.evaluate(() => scrollY), 0);
    assert.equal(await spinner(), false);
    assert.equal(await loading.isVisible(), false);
    assert.equal(await notice.isVisible(), false);
    await page.locator('[data-field=all]').fill('unknown');
    await page.getByText('0 of 42 loaded cards').waitFor();
    assert.ok(await loading.isVisible());
    assert.equal(await notice.isVisible(), false);
    await page.getByRole('button', { name: 'Stop' }).waitFor();
    assert.ok(await loading.isVisible());
    assert.equal(await notice.isVisible(), false);
    await page.getByText('No new cards loaded.').waitFor({ timeout: 7500 });
    assert.equal(await page.locator('main a:visible').count(), 0);
    assert.equal(await spinner(), false);
    assert.ok(await notice.isVisible());
    assert.equal(await loading.isVisible(), false);
    const banner = await page.locator('#mw-result-notice').boundingBox();
    const gridBounds = await page.locator('main').boundingBox();
    assert.ok(banner.y + banner.height <= gridBounds.y);
    assert.equal(banner.x, gridBounds.x);
    console.log('Search spinner, inline notice, Stop and no-growth timeout passed');
    const auto = page.getByRole('checkbox', { name: /Auto-load/ });
    await auto.uncheck();
    await page.locator('[data-field=all]').fill('hook');
    await page.locator('[data-field=any]').fill('hook');
    await page.getByText('24 of 42 loaded cards').waitFor();
    await page.locator('[data-field=all]').fill('shelf');
    await page.locator('[data-field=any]').fill('');
    await page.getByText('18 of 42 loaded cards').waitFor();
    await page.evaluate(() => {
      const grid = document.querySelector('main');
      window.addEventListener('scroll', () => {
        if (scrollY + innerHeight < document.documentElement.scrollHeight - 1) return;
        grid.style.paddingBottom = (parseInt(grid.style.paddingBottom || '0') + 500) + 'px';
        grid.append(grid.lastElementChild.cloneNode(true));
      });
    });
    await page.waitForTimeout(1200);
    assert.equal(await page.evaluate(() => scrollY), 0);
    await auto.check();
    await page.getByText('Auto-load limit reached.').waitFor({ timeout: 8000 });
    assert.equal(await page.evaluate(() => scrollY), 0);
    console.log('Opt-out and attempt limit passed');
    await page.reload();
    await launcher.click();
    assert.equal(await campaign.isChecked(), false);
    assert.equal(await makerLab.isChecked(), false);
    await appendCampaign();
    await insertLab();
    await page.getByText('4 of 4 loaded cards').waitFor();
    assert.ok(await page.getByText('Adaptive Grid').isVisible());
    assert.equal(await labSlots.count(), 1);
    await page.locator('[data-field=all]').fill('absent');
    await page.getByText(/Loading more · 1/).waitFor();
    await page.evaluate(() => {
      const grid = document.querySelector('main');
      let id = 100;
      const stream = setInterval(() => {
        grid.insertAdjacentHTML('beforeend', `<a href="/en/models/${id++}"><img>Box</a>`);
        if (id === 120) clearInterval(stream);
      }, 300);
    });
    await page.getByText('Auto-load limit reached.').waitFor({ timeout: 8000 });
    assert.equal(await page.locator('main a:visible').count(), 0);
    assert.ok(await loading.isVisible(), 'MakerWorld is still adding cards after the fifth scroll');
    assert.equal(await notice.isVisible(), false);
    await page.getByText('0 of 24 loaded cards').waitFor();
    await notice.waitFor({ timeout: 4000 });
    assert.equal(await loading.isVisible(), false);
    console.log('Fresh defaults and continuous loading limit passed');

    // MakerWorld can keep loading on its own after all five scrolls are spent.
    await page.evaluate(() => {
      const grid = document.querySelector('main');
      const section = document.createElement('section');
      grid.before(section);
      section.innerHTML = '<div></div><div class="MuiStack-root"><svg></svg></div>' +
        '<div style="height:40px"></div><div><h1 aria-label="Keep scrolling">Showing results</h1></div>';
      section.firstElementChild.append(grid);
    });
    await loading.waitFor();
    assert.ok(await spinner());
    await page.evaluate(() => document.querySelector('.MuiStack-root').remove());
    await page.getByText(/Loading paused after 24 cards/).waitFor({ timeout: 7000 });
    assert.equal(await notice.isVisible(), false);
    await page.evaluate(() => {
      const grid = document.querySelector('main');
      grid.insertAdjacentHTML('beforeend', '<a href="/en/models/800"><img>Another box</a>');
    });
    await loading.waitFor();
    await page.evaluate(() => document.querySelector('main').parentElement.nextElementSibling.remove());
    await notice.waitFor();
    assert.equal(await spinner(), false);
    await page.evaluate(() => document.querySelector('main').insertAdjacentHTML('beforeend',
      '<a href="/en/models/801"><img>Previously absent model</a>'));
    await notice.waitFor({ state: 'hidden' });
    assert.ok(await page.getByText('Previously absent model').isVisible());
    console.log('Site spinner, paused loading, completion and late match passed');
  } finally {
    await context.close();
  }
})();
