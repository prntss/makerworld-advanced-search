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
      contentType: 'text/html',
      body: '<main><a href="/en/models/123-test"><img>Skadis bracket</a><a href="/en/collections/456">Shelf</a></main>'
    }));
    const launcher = page.locator('#mw-advanced-search summary');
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
    await page.locator('[data-field=all]').fill('hook');
    await page.getByText('24 of 42 loaded cards').waitFor({ timeout: 6000 });
    assert.equal(await page.evaluate(() => scrollY), 0);
    assert.equal(await page.locator('main a:visible').count(), 24);
    console.log('Two more batches filtered, scroll restored');
    await page.locator('[data-field=all]').fill('shelf');
    await page.getByRole('button', { name: 'Stop' }).waitFor();
    assert.ok(await page.evaluate(() => scrollY > 0));
    await page.getByRole('button', { name: 'Stop' }).click();
    assert.equal(await page.evaluate(() => scrollY), 0);
    await page.locator('[data-field=all]').fill('unknown');
    await page.getByText('No new cards loaded.').waitFor({ timeout: 7500 });
    assert.equal(await page.locator('main a:visible').count(), 0);
    console.log('Stop and no-growth timeout passed');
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
  } finally {
    await context.close();
  }
})();
