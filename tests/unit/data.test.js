'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const S = require('../../assets/catalog.js');

const root = path.join(__dirname, '..', '..');
const data = JSON.parse(fs.readFileSync(path.join(root, 'data.json'), 'utf8'));
const gloss = JSON.parse(fs.readFileSync(path.join(root, 'glossary.json'), 'utf8'));

test('tools/check.js passes on the committed data', () => {
  const out = execFileSync('node', [path.join(root, 'tools/check.js')], { encoding: 'utf8' });
  assert.doesNotMatch(out, /PROBLEM/);
});

test('every glossary term id is unique and every criterion term exists', () => {
  const ids = gloss.sections.flatMap(s => s.terms.map(t => t.id));
  assert.equal(new Set(ids).size, ids.length);
  for (const c of data.criteria) if (c.term) assert.ok(ids.includes(c.term), `criterion ${c.id} → ${c.term}`);
});

test('the default rules keep the same set of listings as the published site', () => {
  const c = S.build(data);
  const on = Object.fromEntries(c.criteria.map(x => [x.id, !!x.default]));
  const ok = c.items.filter(i => S.evaluate(i, c.criteria, on, false).ok);
  // 64 of 122 met the defaults on 2026-10-18; 72 since 2026-10-20, when guessed materials ("probably plastic") became "not stated"; 79 of 137 after the 2026-10-20 daily research run; 88 of 152 after the 2026-10-21 run; 96 of 167 after the 2026-10-22 run; 104 of 182 after the 2026-10-23 run; 112 of 197 after the 2026-10-24 run; 123 of 212 after the 2026-10-25 run; 131 of 227 after the 2026-10-26 run; 137 of 242 after the 2026-10-27 run; 144 of 256 after the 2026-10-28 run; 153 of 270 after the 2026-10-29 run; 161 of 285 after the 2026-10-30 run; 168 of 298 after the 2026-10-31 run; 176 of 313 after the 2026-11-01 run; 183 of 326 after the 2026-11-02 run; 191 of 341 after the 2026-11-03 run; 200 of 355 after the 2026-11-04 run; 206 of 367 after the 2026-11-05 run; 216 of 380 after the 2026-11-06 run; 227 of 396 after the 2026-11-07 run; 233 of 409 after the 2026-11-08 run; 238 of 421 after the 2026-11-09 run; 249 of 436 after the 2026-11-10 run; 254 of 450 after the 2026-11-11 run; 259 of 464 after the 2026-11-12 run; 268 of 478 after the 2026-11-13 run; 275 of 490 after the 2026-11-14 run; 280 of 504 after the 2026-11-15 run; 289 of 519 after the 2026-11-16 run; 297 of 534 after the 2026-11-17 run; 305 of 549 after the 2026-11-18 run; 309 of 562 after the 2026-11-19 run; 319 of 576 after the 2026-11-20 run; 326 of 590 after the 2026-11-21 run; 334 of 604 after the 2026-11-22 run; 339 of 616 after the 2026-11-23 run; 348 of 631 after the 2026-11-24 run; 358 of 646 after the 2026-11-25 run; 364 of 661 after the 2026-11-26 run; 370 of 676 after the 2026-11-27 run; 377 of 691 after the 2026-11-28 run; 382 of 706 after the 2026-11-29 run; 392 of 721 after the 2026-11-30 run; 397 of 736 after the 2026-12-01 run; 404 of 751 after the 2026-12-02 run; 411 of 762 after the 2026-12-03 run; 420 of 776 after the 2026-12-04 run; 429 of 789 after the 2026-12-05 run; 436 of 804 after the 2026-12-06 run; 447 of 819 after the 2026-12-07 run; 453 of 831 after the 2026-12-08 run; 462 of 846 after the 2026-12-09 run; 467 of 860 after the 2026-12-10 run; 472 of 873 after the 2026-12-11 run; 479 of 886 after the 2026-12-12 run; 486 of 896 after the 2026-12-13 run; 490 of 909 after the 2026-12-14 run; 495 of 921 after the 2026-12-15 run; 500 of 935 after the 2026-12-16 run; 503 of 950 after the 2026-12-17 run; 510 of 965 after the 2026-12-18 run; 518 of 980 after the 2026-12-19 run; 524 of 995 after the 2026-12-20 run; 529 of 1007 after the 2026-12-21 run; 536 of 1018 after the 2026-12-22 run; 542 of 1030 after the 2026-12-23 run; 549 of 1045 after the 2026-12-24 run; 556 of 1060 after the 2026-12-25 run; 562 of 1074 after the 2026-12-26 run; 569 of 1088 after the 2026-12-27 run; 574 of 1103 after the 2026-12-28 run; 581 of 1118 after the 2026-12-29 run; 587 of 1131 after the 2026-12-30 run; 601 of 1146 after the 2026-12-31 run; 607 of 1161 after the 2027-01-01 run; 610 of 1175 after the 2027-01-02 run. Update both numbers when listings change.
  assert.equal(c.items.length, 1175);
  assert.equal(ok.length, 610);
});

test('every checklist chip links at least one glossary term where the term list covers it', () => {
  const known = Object.fromEntries(gloss.sections.flatMap(s => s.terms.map(t => [t.id, 1])));
  let chips = 0, linked = 0;
  for (const e of data.entries)
    for (const chip of e.uses) { chips++; if (S.termRuns(chip, known).some(r => r[1])) linked++; }
  assert.ok(linked / chips > 0.85, `${linked} of ${chips} "made with" chips link a term`);
});

test('index.html declares a title, viewport and the two scripts', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.match(html, /<title>Saved by the Thread<\/title>/);
  assert.match(html, /name="viewport"/);
  assert.match(html, /assets\/catalog\.js/);
  assert.match(html, /assets\/app\.js/);
  assert.match(html, /<!--INLINE-DATA-->/, 'bundle.js needs the inline-data marker');
});
