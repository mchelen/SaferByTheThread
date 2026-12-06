'use strict';
/* Browser smoke tests. Needs the playwright package and a Chromium (npx playwright install chromium).
   Serves the repository root on a free port with tools/serve.js, which hands clean URLs to 404.html
   exactly as GitHub Pages does, so no other server is needed. */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { serve } = require('../../tools/serve.js');

let server, base, browser;

before(async () => {
  server = await new Promise(r => serve(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch();
});
after(async () => { await browser.close(); server.close(); });

async function open(url, viewport) {
  const page = await browser.newPage({ viewport: viewport || { width: 1280, height: 900 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  // The 404 status of the hand-off page is expected; anything else logged as an error is not.
  page.on('console', m => { if (m.type() === 'error' && !/404 \(Not Found\)/.test(m.text())) errors.push(m.text()); });
  await page.goto(base + url, { waitUntil: 'networkidle' });
  page.errors = errors;
  return page;
}
const count = (page) => page.evaluate(() => document.querySelectorAll('.card').length);
// Opens one facet's dropdown from the chip row above the results.
async function chip(page, id) {
  await page.click(`.fbar [data-fchip="${id}"]`);
  await page.waitForSelector(`#fpop[data-group="${id}"]`);
}

test('home page renders product types, aisles, featured products and the menu', async () => {
  const page = await open('/');
  await page.waitForSelector('.dept .ttile');
  assert.equal(await page.locator('main .tiles').count(), 0, 'no separate category tiles: departments are the rows');
  assert.equal(await page.locator('.dept').count(), 7);
  assert.ok((await page.locator('.ttile').count()) >= 20, 'every product type has a picture tile under its category');
  assert.ok((await page.locator('.age-chip').count()) >= 4, 'age chips');
  assert.ok((await count(page)) >= 4, 'featured rail shows products');
  assert.ok((await page.locator('#cats .cat-item[data-dept]').count()) >= 4);
  await page.hover('#cats .cat-item[data-dept] .cat-a');
  await page.waitForSelector('#cats .cat-item.open .mega a');
  assert.deepEqual(page.errors, []);
  await page.close();
});

// Each department takes one row: its types sit on one line in a strip that scrolls sideways, with arrows on desktop
// and swiping on phones, and the page itself never scrolls sideways.
test('home page departments are one-row strips that scroll sideways', async () => {
  for (const vp of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) {
    const page = vp.width > 900 ? await open('/', vp) : await browser.newPage({ viewport: vp, hasTouch: true, isMobile: true });
    if (!page.errors) { page.errors = []; page.on('pageerror', e => page.errors.push(e.message)); await page.goto(base + '/', { waitUntil: 'networkidle' }); }
    await page.waitForSelector('.dept .strip .ttile');
    const rows = await page.$$eval('.dept .strip', l => l.map(s => new Set([...s.children].map(c => c.offsetTop)).size));
    assert.ok(rows.length >= 7 && rows.every(n => n === 1), 'every department strip holds a single line of tiles');
    const toys = '.dept[data-dept="toys"] .strip';
    assert.ok(await page.$eval(toys, s => s.scrollWidth > s.clientWidth + 20), 'toys has more types than fit');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'the page does not scroll sideways');
    if (vp.width > 900) {
      assert.equal(await page.$eval('.dept[data-dept="toys"] .s-arrow.prev', b => b.disabled), true, 'nothing to the left at first');
      await page.click('.dept[data-dept="toys"] .s-arrow.next');
      await page.waitForFunction(s => document.querySelector(s).scrollLeft > 100, toys);
      await page.waitForFunction(() => !document.querySelector('.dept[data-dept="toys"] .s-arrow.prev').disabled);
      await page.click('.dept[data-dept="toys"] .s-arrow.prev');
      await page.waitForFunction(s => document.querySelector(s).scrollLeft < 3, toys);
    } else {
      assert.equal(await page.$eval('.dept .s-arrow', b => getComputedStyle(b).display), 'none', 'phones swipe; no arrows');
      await page.$eval(toys, s => { s.scrollLeft = 300; });
      await page.waitForFunction(s => document.querySelector(s).scrollLeft > 100, toys);
    }
    assert.deepEqual(page.errors, []);
    await page.close();
  }
});

test('a type tile and an age chip on the home page open the matching listing', async () => {
  const page = await open('/');
  await page.click('main .ttile[href$="/c/balls"]');
  await page.waitForSelector('.card');
  assert.match(await page.textContent('h1'), /Balls/);
  assert.ok((await page.locator('.sibling-types .ttile').count()) >= 10, 'a type page shows its sibling types as tiles');
  assert.equal(await page.getAttribute('.sibling-types .ttile.on', 'href'), '/c/balls');
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  await page.click('.age-chip[href*="age=0-6m"]');
  await page.waitForSelector('.card');
  assert.match(page.url(), /age=0-6m/);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('the shop, search results, product pages and empty lists offer picture navigation', async () => {
  const page = await open('/shop');
  await page.waitForSelector('.card');
  const all = await page.locator('.sibling-types .ttile').count();
  assert.ok(all >= 20, 'the shop lists every type as a tile');
  await page.goto(base + '/search?q=wool', { waitUntil: 'networkidle' });
  await page.waitForSelector('.card');
  const hit = await page.locator('.sibling-types .ttile').count();
  assert.ok(hit >= 2 && hit < all, 'search results show only the types with matches');
  await page.goto(base + '/p/home-of-wool-organic-baby-play-mat', { waitUntil: 'networkidle' });
  await page.waitForSelector('.row-sec .ttile.on');
  assert.match(await page.textContent('.row-sec h2'), /More in/);
  await page.goto(base + '/saved', { waitUntil: 'networkidle' });
  await page.waitForSelector('.empty-tiles .tile');
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('clean URLs: a nested path loads through 404.html and keeps its path', async () => {
  const page = await open('/c/balls');
  await page.waitForSelector('.card');
  assert.equal(new URL(page.url()).pathname, '/c/balls');
  assert.match(await page.textContent('h1'), /Balls/);
  assert.match(await page.textContent('.toolbar .count'), /8 products · 7 set aside/);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('the shop lists the products that meet the default material filters and sets the rest aside', async () => {
  const page = await open('/shop');
  await page.waitForSelector('.card');
  assert.equal(await count(page), 24, 'first page of results');
  assert.match(await page.textContent('.toolbar .count'), /429 products · 360 set aside/);
  await page.click('[data-more]');
  assert.equal(await count(page), 48, '"Show more" adds a page');
  await page.click('.hidden-note button[data-toggle-all]');
  assert.match(await page.textContent('.toolbar .count'), /789 products/);
  assert.match(page.url(), /all=1/);
  assert.ok((await page.locator('.card .mchip.is-flag').count()) >= 1, 'set-aside products show a flagged material chip once shown');
  assert.equal(await page.locator('.card .fit').count(), 0, 'filter details stay in the chips, not as lines on cards');
  // A tap on a chip opens what a filter has against it; a tap elsewhere closes it.
  const flagged = page.locator('.card .mchip.is-flag').first();
  await flagged.click();
  assert.equal(await flagged.getAttribute('aria-expanded'), 'true');
  assert.ok(await flagged.locator('.mtip').isVisible(), 'the chip shows its details');
  await page.click('h1, .toolbar .count');
  assert.equal(await flagged.getAttribute('aria-expanded'), 'false');
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('material filters sit in the chip row like any other facet and change the results and the URL', async () => {
  const page = await open('/c/balls');
  await page.waitForSelector('.card');
  await chip(page, 'tested');
  const tested = await page.locator('#fpop input[data-crit]').count();
  await chip(page, 'mat');
  assert.equal(tested + await page.locator('#fpop input[data-crit]').count(), 15);
  await page.click('[data-tnode="s-treat"]');
  await page.check('#f-crit-color');
  assert.ok((await count(page)) > 7, 'allowing synthetic dyes brings painted balls in');
  assert.match(page.url(), /m=/);
  await page.uncheck('#f-crit-color');
  assert.equal(await count(page), 8);
  assert.doesNotMatch(page.url(), /m=/, 'the default set leaves the URL clean');
  await page.close();
});

test('facets, chips and sort work together', async () => {
  const page = await open('/shop');
  await page.waitForSelector('.card');
  await chip(page, 'cat');
  await page.check('#fpop input[data-facet="cat"][value="mats"]');
  assert.match(page.url(), /cat=mats/);
  assert.equal(await page.locator('#fc-cat.is-on').textContent(), 'Product type: Play mats', 'an active facet shows filled, with its choice');
  assert.equal(await page.locator('#fpop').count(), 1, 'the dropdown stays open while choosing');
  await page.selectOption('#sort', 'price-asc');
  const prices = (await page.locator('.card .price').allTextContents()).map(t => parseFloat(t.replace(/[^\d.]/g, '')));
  assert.ok(prices.length >= 2);
  assert.deepEqual(prices, prices.slice().sort((a, b) => a - b));
  await page.keyboard.press('Escape');
  await chip(page, 'cat');
  await page.uncheck('#fpop input[data-facet="cat"][value="mats"]');
  assert.doesNotMatch(page.url(), /cat=/);
  await page.goBack();
  await page.waitForTimeout(200);
  assert.match(page.url(), /cat=mats/, 'the back button restores the earlier filter');
  await page.close();
});

test('search suggests as you type and the results page lists matches', async () => {
  const page = await open('/');
  await page.waitForSelector('.card');
  await page.fill('#q', 'merino');
  await page.waitForSelector('#sugg a');
  assert.ok((await page.locator('#sugg a').count()) >= 2);
  await page.press('#q', 'Enter');
  await page.waitForSelector('h1:has-text("merino")');
  assert.equal(new URL(page.url()).pathname, '/search');
  assert.ok((await count(page)) >= 1);
  await page.close();
});

test('the material line names the parts no page describes', async () => {
  const page = await open('/p/toki-kids-organic-cotton-mat-40x40');
  await page.waitForSelector('.buybox .fit');
  const lines = (await page.locator('.buybox .fit').allTextContents()).join(' | ');
  assert.match(lines, /Not stated: lining under the cover · side zippers/, 'names the parts no page describes');
  assert.doesNotMatch(lines, /Not stated: Main materials/);
  await page.close();
});

test('product page shows the buy box, checklist, filter table and a glossary popover', async () => {
  const page = await open('/p/obasan-organic-crib-mattress');
  await page.waitForSelector('.pdp');
  assert.match(await page.textContent('.buybox h1'), /Organic Crib Mattress/);
  assert.ok((await page.locator('.offer .btn-buy').count()) >= 1);
  assert.match(await page.textContent('.offer .btn-buy'), /Buy at/);
  assert.ok(await page.evaluate(() => document.querySelector('.buybox .offers').compareDocumentPosition(document.querySelector('.buybox .made')) & Node.DOCUMENT_POSITION_FOLLOWING), 'store buttons come before the materials summary');
  assert.ok((await page.locator('.check .row').count()) >= 3);
  await page.click('.check .term-link');
  const pop = page.locator('#gpop');
  assert.equal(await pop.isVisible(), true);
  assert.match(await pop.textContent(), /Full entry/);
  await page.keyboard.press('Escape');
  assert.equal(await pop.isVisible(), false);
  assert.ok((await page.locator('#materials .ftable tbody tr').count()) >= 3, 'the materials section reads the product against each filter');
  assert.equal(await page.locator('#materials input').count(), 0, 'no filter switches on the product page');
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('save and compare keep lists across pages', async () => {
  const page = await open('/c/balls');
  await page.waitForSelector('.card');
  await page.click('.card .save-btn');
  assert.equal(await page.textContent('#saved-n'), '1');
  await page.click('.card .qv-btn');
  await page.waitForSelector('#qv:not([hidden])');
  await page.click('#qv [data-compare]');
  assert.equal(await page.textContent('#compare-n'), '1');
  await page.keyboard.press('Escape');
  await page.goto(base + '/saved', { waitUntil: 'networkidle' });
  await page.waitForSelector('.card');
  assert.equal(await count(page), 1);
  await page.goto(base + '/compare', { waitUntil: 'networkidle' });
  await page.waitForSelector('.cmp');
  assert.ok((await page.locator('.cmp th').count()) >= 2);
  await page.close();
});

test('brands and glossary pages render, and old hash links still land', async () => {
  const page = await open('/brands');
  await page.waitForSelector('.brand-list');
  assert.ok((await page.locator('.brand-list li').count()) > 90);
  await page.goto(base + '/glossary/superwash', { waitUntil: 'networkidle' });
  await page.waitForSelector('#t-superwash.hl');
  await page.goto(base + '/#/p/obasan-organic-crib-mattress', { waitUntil: 'networkidle' });
  await page.waitForSelector('.pdp');
  assert.equal(new URL(page.url()).pathname, '/p/obasan-organic-crib-mattress');
  await page.close();
});

test('phone width: a filtered list page and a narrow phone do not scroll sideways', async () => {
  // Active filters add a dot to "Filter & sort", which with the sort menu made the toolbar wider than a phone.
  let page = await open('/c/mattresses?mat=cotton,wool&m=none', { width: 390, height: 800 });
  await page.waitForSelector('.toolbar');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390, 'toolbar fits with active filters');
  await page.close();
  // Long unbroken brand names in two-column cards at 320 px.
  page = await open('/c/books', { width: 320, height: 700 });
  await page.waitForSelector('.card');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320, 'cards fit at 320 px');
  await page.close();
});

test('phone width: nothing overflows, and the filter drawer applies on "Show results"', async () => {
  const page = await open('/shop', { width: 390, height: 800 });
  await page.waitForSelector('.card');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390, 'no sideways scroll');
  assert.equal(await page.locator('#rail').isVisible(), false);
  await page.click('[data-drawer-open]');
  assert.equal(await page.locator('#rail').isVisible(), true);
  await page.click('[data-tnode="s-treat"]');
  await page.check('#f-crit-color');
  assert.match(await page.textContent('.drawer-foot [data-drawer-apply]'), /Show 445 results/);
  assert.match(await page.textContent('.toolbar .count'), /429 products/, 'results wait for Apply');
  await page.click('.drawer-foot [data-drawer-apply]');
  await page.waitForTimeout(300);
  assert.equal(await page.locator('#rail').isVisible(), false);
  assert.match(await page.textContent('.toolbar .count'), /445 products/);
  await page.click('#menu-open');
  assert.equal(await page.locator('#menu').isVisible(), true);
  await page.keyboard.press('Escape');
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('a shared saved list opens from its link and can be saved into this browser', async () => {
  const ids = 'home-of-wool-organic-baby-play-mat,kodo-kids-natural-wool-balls-6';
  const page = await open('/saved?ids=' + ids);
  await page.waitForSelector('.shared-note');
  assert.equal(await page.locator('.card').count(), 2);
  assert.equal(await page.evaluate(() => localStorage.getItem('sbtt-saved')), null, 'opening the link saves nothing');
  await page.click('[data-take]');
  await page.waitForSelector('.page-h [data-share]');
  assert.equal(new URL(page.url()).search, '');
  assert.deepEqual(JSON.parse(await page.evaluate(() => localStorage.getItem('sbtt-saved'))), ids.split(','));
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('product page compares the item with similar ones and keeps a buy bar in reach on phones', async () => {
  const page = await open('/p/home-of-wool-organic-baby-play-mat', { width: 390, height: 800 });
  await page.waitForSelector('.similar .cmp');
  assert.equal(await page.locator('.similar thead th.here').count(), 1);
  assert.ok((await page.locator('.similar thead th').count()) >= 3, 'at least one similar item');
  assert.ok(await page.locator('#buybar').isHidden(), 'hidden while the buy box is on screen');
  await page.evaluate(() => window.scrollTo(0, document.querySelector('#materials').offsetTop));
  await page.waitForSelector('#buybar:not([hidden])');
  assert.match(await page.textContent('#buybar'), /Buy at Home of Wool/);
  await page.goto(base + '/shop', { waitUntil: 'networkidle' });
  assert.ok(await page.locator('#buybar').isHidden(), 'gone on other pages');
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('the "This item" label does not push the current item\'s photo below the other photos in the similar items', async () => {
  for (const viewport of [{ width: 1280, height: 900 }, { width: 390, height: 800 }]) {
    const page = await open('/p/home-of-wool-organic-baby-play-mat', viewport);
    await page.waitForSelector('.similar .cmp');
    const tops = await page.evaluate(() => [...document.querySelectorAll('.similar thead th .ph')].map(p => Math.round(p.getBoundingClientRect().top)));
    assert.ok(tops.length >= 2, 'the current item and at least one similar item');
    assert.deepEqual(tops, tops.map(() => tops[0]), `photo tops line up at ${viewport.width}px`);
    assert.ok(await page.locator('.similar thead th.here .here-t').isVisible(), 'the label still shows');
    assert.deepEqual(page.errors, []);
    await page.close();
  }
});

test('scrolling the similar items sideways keeps the label column on top of photos, buttons and icons', async () => {
  const page = await open('/p/hevea-star-activity-ball-natural-rubber-colour', { width: 390, height: 800 });
  await page.waitForSelector('.similar .cmp');
  const hits = await page.evaluate(async () => {
    const box = document.querySelector('.similar .cmp');
    box.scrollIntoView();
    box.scrollLeft = 300;
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    // In every row, the middle of the label cell must show that cell, not an item scrolled under it.
    return { scrolled: box.classList.contains('scrolled'), cells: [...box.querySelectorAll('tr > :first-child')].map(c => {
      const r = c.getBoundingClientRect();
      window.scrollTo(0, window.scrollY + r.top - 200);
      const r2 = c.getBoundingClientRect();
      const at = document.elementFromPoint(r2.left + r2.width / 2, r2.top + Math.min(r2.height / 2, 30));
      return c.contains(at) || at === c ? 'ok' : (c.textContent.trim() || 'photo row') + ' covered by ' + at.className;
    }) };
  });
  assert.deepEqual(hits.cells.filter(h => h !== 'ok'), []);
  assert.ok(hits.scrolled, 'the table marks itself scrolled so the label column shows its edge');
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('a product with many photos keeps the page and the quick view inside a phone screen', async () => {
  const page = await open('/p/beaba-universal-warm-sleeping-bag', { width: 390, height: 800 });
  await page.waitForSelector('.gallery .thumbs');
  assert.ok((await page.locator('.gallery .g-slide').count()) >= 8, 'many photos');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390, 'no sideways scroll on the product page');
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(base + '/search?q=beaba', { waitUntil: 'networkidle' });
  await page.hover('.card');
  await page.click('.card .qv-btn');
  await page.waitForSelector('.qv .thumbs');
  const qv = await page.evaluate(() => {
    const d = document.querySelector('.qv'), cols = document.querySelectorAll('.qv-in > *');
    return { scroll: d.scrollWidth, client: d.clientWidth, text: cols[cols.length - 1].getBoundingClientRect().width };
  });
  assert.ok(qv.scroll <= qv.client + 1, 'quick view does not scroll sideways');
  assert.ok(qv.text >= 380, 'the thumbnail strip does not squeeze the text column: ' + qv.text);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('product photos swipe: arrows, thumbnails and the enlarged view all move through them', async () => {
  const page = await open('/p/beaba-universal-warm-sleeping-bag', { width: 1280, height: 900 });
  await page.waitForSelector('.gallery .g-track');
  const n = await page.locator('.gallery .g-slide').count();
  assert.match(await page.textContent('.gallery .g-count'), new RegExp('^1 / ' + n + '$'));
  assert.ok(await page.locator('.gallery .g-arrow.prev').isDisabled(), 'no previous photo on the first');
  await page.hover('.gallery .g-frame');
  await page.click('.gallery .g-arrow.next');
  await page.waitForFunction(() => document.querySelector('.gallery .g-count').textContent.startsWith('2 /'));
  assert.equal(await page.getAttribute('.gallery .thumb:nth-child(2)', 'aria-pressed'), 'true');
  await page.click('.gallery .thumb:nth-child(4)');
  await page.waitForFunction(() => document.querySelector('.gallery .g-count').textContent.startsWith('4 /'));
  await page.click('.gallery .g-slide:nth-child(4)');
  await page.waitForSelector('.lightbox .g-track');
  assert.match(await page.textContent('.lightbox .g-count'), /^4 \//, 'the enlarged view opens on the same photo');
  await page.keyboard.press('ArrowRight');
  await page.waitForFunction(() => document.querySelector('.lightbox .g-count').textContent.startsWith('5 /'));
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.lightbox').count(), 0);
  // A swipe on a phone moves one photo and the counter and thumbnails follow.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('.gallery .thumbs');
  await page.evaluate(() => { const t = document.querySelector('.gallery .g-track'); t.scrollTo({ left: t.clientWidth }); });
  await page.waitForFunction(() => document.querySelector('.gallery .g-count').textContent.startsWith('2 /'));
  assert.equal(await page.getAttribute('.gallery .thumb:nth-child(2)', 'aria-pressed'), 'true');
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('every Buy button has Save and Share beside it, and Share copies this site\'s product page link', async () => {
  const page = await open('/shop', { width: 1280, height: 900 });
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base });
  await page.waitForSelector('.card');
  const card = page.locator('.card').first(), id = await card.getAttribute('data-id');
  assert.equal(await card.locator('[data-save]').count(), 1);
  await card.locator('.share-btn').click();
  await page.click('#sharepop [data-share-opt="copy"]');
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), base + '/p/' + id);
  await page.goto(base + '/p/' + id, { waitUntil: 'networkidle' });
  await page.waitForSelector('.buybox');
  assert.equal(await page.locator('.buy-actions [data-share]').count(), 1);
  assert.ok((await page.locator('.similar .cmp-acts [data-save]').count()) >= 2, 'similar items table');
  assert.ok((await page.locator('.similar .cmp-acts [data-share]').count()) >= 2);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => window.scrollTo(0, document.querySelector('#materials').offsetTop));
  await page.waitForSelector('#buybar:not([hidden])');
  assert.equal(await page.locator('#buybar [data-save]').count(), 1);
  assert.equal(await page.locator('#buybar [data-share]').count(), 1);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390, 'the buy bar fits a phone');
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('Share opens a menu with copy link, email and social networks, all pointing at this site\'s page', async () => {
  const page = await open('/shop', { width: 1280, height: 900 });
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base });
  await page.waitForSelector('.card');
  const card = page.locator('.card').first(), id = await card.getAttribute('data-id'), url = base + '/p/' + id;
  const btn = card.locator('.share-btn');
  assert.equal(await btn.getAttribute('aria-expanded'), 'false');
  await btn.click();
  await page.waitForSelector('#sharepop:not([hidden])');
  assert.equal(await btn.getAttribute('aria-expanded'), 'true');
  const opts = await page.locator('#sharepop [data-share-opt]').evaluateAll(l => l.map(e => e.getAttribute('data-share-opt')));
  for (const k of ['copy', 'email', 'whatsapp', 'facebook', 'x', 'pinterest', 'instagram']) assert.ok(opts.includes(k), 'menu offers ' + k);
  const href = async (k) => decodeURIComponent(await page.getAttribute(`#sharepop [data-share-opt="${k}"]`, 'href'));
  assert.match(await href('email'), /^mailto:/);
  for (const k of ['email', 'whatsapp', 'facebook', 'x', 'pinterest']) assert.ok((await href(k)).includes(url), k + ' shares the product page on this site');
  assert.match(await href('pinterest'), /media=http.*\.(jpe?g|png|webp)/i, 'Pinterest gets the product photo');
  assert.equal(await page.getAttribute('#sharepop [data-share-opt="facebook"]', 'target'), '_blank');
  // The menu sits beside its button and inside the window.
  const box = await page.locator('#sharepop').boundingBox(), b = await btn.boundingBox();
  assert.ok(box.x >= 0 && box.x + box.width <= 1280 && Math.abs(box.y - (b.y + b.height + 8)) < 2, 'menu opens under the button');
  // Escape closes it and puts focus back on Share; a click outside closes it too.
  await page.keyboard.press('Escape');
  assert.ok(await page.locator('#sharepop').isHidden());
  assert.equal(await page.evaluate(() => document.activeElement.classList.contains('share-btn')), true);
  await btn.click(); await page.mouse.click(5, 5);
  assert.ok(await page.locator('#sharepop').isHidden());
  await btn.click(); await page.click('#sharepop [data-share-opt="copy"]');
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), url);
  assert.ok(await page.locator('#sharepop').isHidden());
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('on a phone Share opens a bottom sheet, and Instagram and More use the phone\'s share sheet', async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await page.addInitScript(() => { window.__shared = []; navigator.share = (d) => { window.__shared.push(d); return Promise.resolve(); }; });
  await page.goto(base + '/shop', { waitUntil: 'networkidle' });
  await page.waitForSelector('.card');
  const id = await page.locator('.card').first().getAttribute('data-id');
  await page.locator('.card').first().locator('.share-btn').click();
  await page.waitForSelector('#sharepop:not([hidden])');
  const box = await page.locator('#sharepop').boundingBox();
  assert.ok(box.x === 0 && Math.round(box.width) === 390 && Math.round(box.y + box.height) === 844, 'a sheet along the bottom');
  assert.ok(await page.locator('#sharescrim').isVisible(), 'the page behind is dimmed');
  for (const k of ['sms', 'more']) assert.equal(await page.locator(`#sharepop [data-share-opt="${k}"]`).count(), 1, 'phone menu offers ' + k);
  assert.match(decodeURIComponent(await page.getAttribute('#sharepop [data-share-opt="sms"]', 'href')), new RegExp('^sms:.*/p/' + id, 's'));
  await page.click('#sharepop [data-share-opt="instagram"]');
  assert.deepEqual(await page.evaluate(() => window.__shared.map(d => d.url)), [base + '/p/' + id]);
  assert.ok(await page.locator('#sharepop').isHidden());
  await page.locator('.card').first().locator('.share-btn').click();
  await page.click('#sharescrim', { position: { x: 20, y: 20 } });
  assert.ok(await page.locator('#sharepop').isHidden(), 'a tap on the dimmed page closes the sheet');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
  await page.close();
});

test('result pages put every filter in one row of chips, each opening its own dropdown', async () => {
  for (const url of ['/a/toys', '/c/balls', '/shop', '/search?q=wool', '/m/wood', '/b/senger-naturwelt']) {
    const page = await open(url);
    await page.waitForSelector('.card, .empty-state');
    assert.equal(await page.locator('.fbar').count(), 1, url + ': one filter row');
    const tops = await page.locator('.fbar-row > *').evaluateAll(l => l.map(e => Math.round(e.getBoundingClientRect().top)));
    assert.ok(tops.length >= 6 && new Set(tops).size === 1, url + ': the chips sit on one line');
    assert.equal(await page.locator('#rail .fgroup, .quick, .chips').count(), 0, url + ': no filter rail or extra chip rows beside it');
    assert.deepEqual(page.errors, []);
    await page.close();
  }
  const page = await open('/a/toys');
  await page.waitForSelector('.card');
  assert.equal(await page.locator('#fc-mat.is-on .cnt').count(), 1, 'the default material filters show on the Materials chip');
  await chip(page, 'price');
  assert.equal(await page.getAttribute('#fc-price', 'aria-expanded'), 'true');
  const box = await page.locator('#fpop').boundingBox(), c = await page.locator('#fc-price').boundingBox();
  assert.ok(Math.abs(box.x - c.x) < 2 && box.y > c.y + c.height - 1, 'the dropdown opens under its chip');
  await chip(page, 'age');
  assert.equal(await page.locator('#fpop').count(), 1, 'one dropdown at a time');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#fpop').count(), 0, 'Escape closes it');
  await chip(page, 'price');
  await page.click('h1');
  assert.equal(await page.locator('#fpop').count(), 0, 'a click elsewhere closes it');
  assert.equal(await page.locator('.fbar [data-clear-all]').count(), 0);
  await chip(page, 'price');
  await page.check('#fpop input[data-facet="price"]:not([disabled])');
  assert.equal(await page.locator('#fc-price.is-on').count(), 1);
  assert.equal(await page.textContent('#fc-all .cnt'), '1', 'the Filters chip counts what is on');
  await page.click('.fbar [data-clear-all]');
  assert.doesNotMatch(page.url(), /price=/, 'Clear all clears it');
  await page.close();
});

test('phone width: the chip row scrolls sideways and a chip opens a sheet from the bottom', async () => {
  const page = await open('/a/toys', { width: 390, height: 800 });
  await page.waitForSelector('.card');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390, 'no sideways scroll on the page');
  const row = await page.locator('.fbar-row').evaluate(r => ({ sw: r.scrollWidth, cw: r.clientWidth, x: getComputedStyle(r).overflowX }));
  assert.ok(row.sw > row.cw && row.x === 'auto', 'the chip row scrolls on its own');
  const tops = await page.locator('.fbar-row > *').evaluateAll(l => l.map(e => Math.round(e.getBoundingClientRect().top)));
  assert.equal(new Set(tops).size, 1, 'one line');
  await chip(page, 'mat');
  const sheet = await page.locator('#fpop').boundingBox();
  assert.ok(sheet.x === 0 && sheet.width === 390 && Math.round(sheet.y + sheet.height) === 800, 'a full-width sheet at the bottom');
  const before = await page.textContent('#res-count b');
  await page.click('#fpop [data-only="wood"]');
  assert.notEqual(await page.textContent('#res-count b'), before, 'changes apply straight away');
  assert.match(await page.textContent('#fpop .fpop-foot .btn'), /Show \d+ products?/);
  await page.click('#fpop .fpop-foot .btn');
  assert.equal(await page.locator('#fpop').count(), 0);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('changing a filter keeps the page, the open dropdown and its expanded list where they were', async () => {
  const page = await open('/shop', { width: 1280, height: 800 });
  await page.waitForSelector('.card');
  await page.evaluate(() => window.scrollTo(0, 600));
  await chip(page, 'brand');
  await page.click('#fpop .more-opts');
  await page.evaluate(() => { document.querySelector('#fpop .fpop-b').scrollTop = 200; });
  await page.waitForTimeout(100);
  const before = await page.evaluate(() => ({ y: window.scrollY, pop: document.querySelector('#fpop .fpop-b').scrollTop }));
  assert.equal(before.pop, 200);
  const first = await page.locator('.card').count();
  await page.evaluate(() => document.querySelector('#fpop .more-opts-wrap input[type=checkbox]').click());
  await page.waitForTimeout(300);
  const after = await page.evaluate(() => ({ y: window.scrollY, pop: document.querySelector('#fpop .fpop-b').scrollTop, cards: document.querySelectorAll('.card').length,
    expanded: !document.querySelector('#fpop .more-opts-wrap').hidden }));
  assert.ok(after.cards < first, 'the list narrowed');
  assert.equal(after.y, before.y, 'the page did not move');
  assert.equal(after.pop, 200, 'the dropdown did not move');
  assert.ok(after.expanded, 'the expanded brand list stayed expanded');
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('cards show shipping, and the quick filter, shipping facet and price + shipping sort work', async () => {
  const page = await open('/shop');
  await page.waitForSelector('.card .ship');
  assert.equal(await page.locator('.card').count(), await page.locator('.card .ship').count());
  assert.equal(await page.locator('.card').count(), await page.locator('.card a.card-buy[target="_blank"]').count(), 'every card links to its store');
  await page.click('.fbar [data-quick="deliv"][data-val="free"]');
  await page.waitForSelector('.fbar [data-quick="deliv"][aria-pressed="true"]');
  assert.match(new URL(page.url()).search, /deliv=free/);
  const lines = await page.locator('.card .ship').allTextContents();
  assert.ok(lines.length > 0 && lines.every(t => t === 'Free shipping'), 'only free-shipping products: ' + lines.join(', '));
  await chip(page, 'deliv');
  assert.equal(await page.locator('#f-deliv-free').isChecked(), true, 'the shipping checkbox follows the toggle');
  await page.selectOption('#sort', 'total');
  assert.match(new URL(page.url()).search, /sort=total/);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('old department and product type links land on the new aisle and type pages', async () => {
  const page = await open('/d/toys?price=u25');
  await page.waitForSelector('.card');
  assert.equal(new URL(page.url()).pathname, '/a/toys');
  assert.match(page.url(), /price=u25/, 'filters survive the redirect');
  await page.goto(base + '/a/sleep', { waitUntil: 'networkidle' });
  await page.waitForSelector('.card');
  assert.equal(new URL(page.url()).pathname, '/a/beds', 'the research-era aisles redirect to departments');
  assert.ok(await page.locator('.type-tiles .ttile-img img').count() >= 4, 'department pages show product types as photo tiles');
  await page.goto(base + '/c/pads', { waitUntil: 'networkidle' });
  await page.waitForSelector('h1');
  assert.equal(new URL(page.url()).pathname, '/c/protectors');
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('the filter panel is grouped into sections and the age range filter narrows the list', async () => {
  const page = await open('/shop');
  await page.waitForSelector('.card');
  await page.click('.fbar [data-drawer-open]');
  assert.deepEqual(await page.locator('#rail .rail-sec-h').allTextContents(), ['What it is', 'What it’s made of', 'Price and delivery']);
  assert.deepEqual(await page.locator('#rail .rail-sec:nth-of-type(2) .fgroup > summary').evaluateAll(s => s.map(x => x.firstChild.textContent)), ['Materials', 'Tests & certifications']);
  await page.keyboard.press('Escape');
  const before = await page.textContent('.toolbar .count');
  await chip(page, 'age');
  await page.check('#f-age-3-5y');
  assert.match(page.url(), /age=3-5y/);
  assert.notEqual(await page.textContent('.toolbar .count'), before);
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('the Materials tree: checked is included, unchecked is left out, parents follow their children', async () => {
  const page = await open('/shop');
  await page.waitForSelector('.card');
  await chip(page, 'mat');
  assert.equal(await page.locator('#f-crit-silicone').isVisible(), false, 'the silicone kind sits closed under Silicone');
  await page.click('[data-tnode="m-silicone"]');
  assert.equal(await page.locator('#tk-m-silicone #f-crit-silicone').isVisible(), true);
  assert.equal(await page.locator('#f-mat-wood').evaluate(x => x.indeterminate), true, 'wood is part-checked while plywood is left out');
  assert.equal(await page.locator('#f-matg-fibres').evaluate(x => x.indeterminate), true, 'natural fibres is part-checked while superwash wool is left out');
  await page.click('#f-matg-fibres');
  assert.equal(await page.locator('#f-mat-wool').evaluate(x => x.checked && !x.indeterminate), true, 'checking a part-checked family allows every kind under it');
  const total = async () => parseInt(await page.textContent('#res-count b'), 10);
  const allowed = await total();
  await page.click('#f-matg-fibres');
  assert.match(decodeURIComponent(page.url()), /mat=wood,latex,leather,plant-fill,silicone,metal/, 'the link lists what is included');
  assert.ok((await total()) < allowed, 'leaving out natural fibres hides products with any of them');
  await page.click('[data-tnode="g-fibres"]');
  await page.check('#f-mat-silk');
  assert.equal(await page.locator('#f-matg-fibres').evaluate(x => x.indeterminate), true, 'part of a family reads as part-checked');
  await page.check('#f-mat-wool');
  assert.match(decodeURIComponent(page.url()), /mat=wool/, 'checking wool includes it again');
  await page.click('[data-only="wood"]');
  assert.match(decodeURIComponent(page.url()), /mat=wood(&|$)/);
  assert.deepEqual(await page.locator('#fpop input[data-mat]').evaluateAll(l => l.filter(x => x.checked || x.indeterminate).map(x => x.dataset.mat)), ['wood'], 'only wood stays checked');
  await page.click('[data-tnode="m-wood"]');
  await page.click('#f-mat-wood');
  assert.equal(await page.locator('#tk-m-wood #f-crit-wood').isChecked(), true, 'checking part-checked wood allows plywood');
  await page.click('#f-mat-wood');
  assert.equal(await page.locator('#tk-m-wood #f-crit-wood').isChecked(), false, 'leaving out wood shows its kinds unchecked');
  await page.check('#tk-m-wood #f-crit-wood');
  assert.equal(await page.locator('#f-mat-wood').isChecked(), true, 'checking a kind includes its material again');
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('materials are a way in: home tiles, a material page with its kinds, the menu and the index', async () => {
  const page = await open('/');
  await page.waitForSelector('.mat-row .ttile');
  assert.ok((await page.locator('.mat-row .ttile').count()) >= 8, 'a picture tile per material');
  const pics = await page.locator('.mat-row .ttile img').evaluateAll(l => l.map(i => i.getAttribute('src')));
  assert.equal(new Set(pics).size, pics.length, 'no photo shown twice in the row');
  await page.click('.mat-row .ttile[href$="/m/wood"]');
  await page.waitForSelector('.card');
  assert.equal(await page.textContent('h1'), 'Wood');
  assert.equal(await page.getAttribute('.kind[data-kind="crit:wood"]', 'aria-pressed'), 'true', 'solid wood starts ticked, as its filter does');
  const solid = await count(page);
  await page.click('.kind[data-kind="*"]');
  assert.equal(await page.getAttribute('.kind[data-kind="*"]', 'aria-pressed'), 'true');
  assert.match(page.url(), /\/m\/wood\?m=/);
  assert.ok((await count(page)) >= solid, 'all wood shows at least as many');
  await page.click('.kind[data-kind="std:fsc"]');
  assert.match(page.url(), /std=fsc/);
  const types = await page.locator('.sibling-types .ttile').evaluateAll(l => l.map(a => a.getAttribute('href')));
  assert.ok(types.length > 1 && types.every(h => /^\/m\/wood\?cat=/.test(h)), 'type tiles stay on the material page');
  await page.goto(base + '/m/fibres', { waitUntil: 'networkidle' });
  await page.waitForSelector('.card');
  assert.ok((await page.locator('.kinds a.kind').count()) >= 4, 'a family opens into its members');
  await page.goto(base + '/m', { waitUntil: 'networkidle' });
  await page.waitForSelector('.mat-tiles .tile');
  assert.ok((await page.locator('.mat-tiles .tile').count()) >= 8);
  await page.hover('#cats .cat-item[data-dept="materials"] .cat-a');
  await page.waitForSelector('#cats .cat-item.open .mega a[href$="/m/wood"]');
  assert.deepEqual(page.errors, []);
  await page.close();
});

test('the header Filters button opens every filter from any page, at desktop and phone width', async () => {
  for (const viewport of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) {
    const page = await open('/about', viewport);
    await page.waitForSelector('.prose');
    await page.click('#nav-filters');
    await page.waitForSelector('body.drawer-on #rail');
    assert.equal(new URL(page.url()).pathname, '/shop');
    assert.equal(await page.locator('#rail .fgroup[data-group="mat"]').isVisible(), true, 'material filters are in it');
    await page.check('#f-age-3-5y');
    assert.doesNotMatch(page.url(), /age=/, 'changes wait for Show results');
    await page.click('[data-drawer-apply]');
    assert.match(page.url(), /age=3-5y/);
    assert.equal(await page.textContent('#filters-n'), '1');
    await page.click('#nav-filters');
    await page.waitForSelector('body.drawer-on #rail');
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => document.body.classList.contains('drawer-on')), false);
    assert.deepEqual(page.errors, []);
    await page.close();
  }
});

test('a category menu opened by hover stays open while the pointer rests on it (desktop)', async () => {
  // Bug: moving the mouse from the header (logo, search) onto a category opened its menu, which then
  // vanished 200 ms later, because a close timer started while crossing the header was never cleared.
  const page = await open('/');
  const items = page.locator('#cats .cat-item[data-dept]');
  for (const i of [0, (await items.count()) - 1]) {
    const item = items.nth(i);
    const bb = await item.locator('> .cat-a').boundingBox();
    // Start on the header above the category bar, as a person coming from the logo or search would.
    await page.mouse.move(bb.x + bb.width / 2, bb.y - 20);
    await page.waitForTimeout(300);
    await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2, { steps: 8 });
    await page.waitForTimeout(600);
    assert.ok(await item.evaluate(el => el.classList.contains('open')), `menu ${i} is still open while hovered`);
    assert.ok(await item.locator('.mega').isVisible(), `menu ${i} is visible while hovered`);
    // Moving down into the menu keeps it open.
    await page.mouse.move(bb.x + bb.width / 2 + 30, bb.y + bb.height + 60, { steps: 10 });
    await page.waitForTimeout(600);
    assert.ok(await item.locator('.mega').isVisible(), `menu ${i} stays open with the pointer inside it`);
    // Leaving for the page below closes it.
    await page.mouse.move(bb.x + bb.width / 2, 860, { steps: 4 });
    await page.mouse.move(10, 880, { steps: 4 });
    await page.waitForTimeout(400);
    assert.equal(await item.locator('.mega').isVisible(), false, `menu ${i} closes once the pointer leaves`);
  }
  assert.deepEqual(page.errors, []);
  await page.close();
});

// Bug (2026-11-04): Quick view was pinned to the bottom of the whole card, which since the card grew a Buy button
// put it on top of "Buy at store". It belongs on the photo, clear of the buy row, in every grid and rail.
test('Quick view sits on the photo and never covers the Buy button', async () => {
  for (const [url, width] of [['/shop', 1280], ['/shop', 1000], ['/shop', 700], ['/', 1280]]) {
    const page = await open(url, { width, height: 900 });
    await page.waitForSelector('.card .card-buy');
    const card = page.locator('.card:has(.card-buy)').first();
    await card.scrollIntoViewIfNeeded();
    await card.hover();
    await page.waitForTimeout(300);
    const box = await card.evaluate(c => {
      const r = el => { const b = c.querySelector(el).getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom }; };
      return { qv: r('.qv-btn'), buy: r('.card-buy'), ph: r('.ph'), vis: getComputedStyle(c.querySelector('.qv-btn')).opacity };
    });
    const hit = (a, b) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
    const at = `${url} at ${width}px`;
    assert.equal(box.vis, '1', `Quick view shows on hover (${at})`);
    assert.ok(!hit(box.qv, box.buy), `Quick view overlaps Buy at store (${at}): ${JSON.stringify(box)}`);
    assert.ok(box.qv.t >= box.ph.t && box.qv.b <= box.ph.b + 1, `Quick view sits on the photo (${at}): ${JSON.stringify(box)}`);
    assert.deepEqual(page.errors, []);
    await page.close();
  }
});
