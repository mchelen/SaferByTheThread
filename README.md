# Saved by the Thread

Reading the fine print so you don’t have to.

**Live site:** https://mchelen.github.io/SaferByTheThread/

Saved by the Thread is an independent guide to what babies’ and young children’s things (birth to 5 years) are made of. Nothing is sold here: every listing links to the maker’s or a store’s own page. Each listing is a materials checklist built from what the maker or store says: what it is made with, what the page states it is free of, which parts no page describes, and which parts fall outside the default filters. The site reports what makers and stores say; it does not rate safety or risk.

The catalog covers seven departments (Toys, Beds & bedding, Feeding, Clothing & shoes, Bath & diapering, Furniture & decor, Strollers & gear) and 54 product types, with 819 listings as of 2026-12-07. It grows every day through the automated pipeline described below.

Visitors browse by department, product type, brand or material, search, and narrow results with one row of filter chips: product type, age range, brand, materials, tests and certifications, price, shipping and where the shop ships from. The Materials filter is one tree (natural fibres, wood, rubber, plastic and synthetics, added treatments and their kinds) where a checked material is included and an unchecked one is left out. Defaults favour natural materials; latex and leather are included by default too. Items a filter sets aside stay one click away behind “Show them”. Product pages show the checklist grouped by material, photos, prices with US shipping where the store states it, store ratings, Save, Share and Compare.

This repository is the source of truth for the site. GitHub Pages publishes `main` at the address above, and every open pull request at `pr/<number>/`.

## Contents

- [The research data rule](#the-research-data-rule)
- [Files](#files)
- [Run it locally](#run-it-locally)
- [Tests and checks](#tests-and-checks)
- [Deploys and pull request previews](#deploys-and-pull-request-previews)
- [Catalog automation](#catalog-automation)
- [Price check](#price-check)
- [Data](#data)
- [Adding listings](#adding-listings)
- [Glossary](#glossary)
- [Tone](#tone)

## The research data rule

Take the maker at their word, and record nothing else. `npm run check` (`tools/check.js`) enforces it on every listing, and `tools/ingest.js` enforces it on every automated draft.

- A part whose material the maker’s or store’s page names is **stated**, and goes under Made with (`uses`). Only parts whose material is named go there: “fleece lining”, “padding” or “frame” name a construction or a job, not a material, so they go under Not stated (`unconfirmed`) as “Fibre of the fleece lining”.
- A part no page describes is **not stated**: it goes under `unconfirmed`, its fact is `"unknown"`, and it is tagged in the listing’s `unstated` map so cards can say “Not stated: thread · zipper”. Missing tests or certificates also go under Not stated.
- Never record a guess. Words such as “probably”, “likely” or “usually” in a checklist line fail the check; general context about a product type belongs in the type’s `intro`.
- Each part sits in one list only. Synthetic and composite-wood parts go under Flagged parts (`outside`), never under Made with, so a product with a hidden synthetic part never reads as natural.
- Record every product read, including ones that miss the default filters. Only out-of-scope products (not for children up to 5) and duplicates are left out, in `research/rejected.json`.
- No word that takes a side (“safe”, “toxic”, “best”, “avoid”, “top pick”). `tools/ingest.js` holds back a draft with one outside quotation marks. See [Tone](#tone).

The full listing schema is under [Data](#data).

## Files

- `index.html`, `assets/styles.css`, `assets/app.js`: the site. Plain HTML, CSS and JavaScript; no build step. `app.js` renders every page from the data below and uses clean URLs (`/shop`, `/a/<aisle>`, `/c/<product type>`, `/b/<brand>`, `/p/<product>`, `/search?q=`, `/brands`, `/glossary/<term>`, `/about`, `/saved`, `/compare`). Filters and sort live in the query string (`cat`, `brand`, `price`, `mat`, `std`, `age`, `ship`, `sort`, `all`; `m` and `strict` only when the material filters differ from the defaults). Old `#/…` links still land on the right page, and so do old department and type links (`/d/toys` and `/a/play` → `/a/toys`, `/c/pads` → `/c/protectors`) through the `was` lists below.
- `404.html`: GitHub Pages serves it for any path with no file; it sends the browser to `index.html` with the requested path in `?p=`, and `app.js` restores it. This is how the clean URLs work on a static host (a deep link does answer with a 404 status before the hand-off). On the published site that only happens for addresses with no page of their own (search, Saved, Compare, filtered links): `tools/prerender.js` runs at deploy and writes a real page for every product, type, department, brand, material and glossary term, with its own title, description, canonical address, share preview and JSON-LD, plus `sitemap.xml` and `robots.txt`, so search engines see a 200 and the page's text.
- `assets/catalog.js`: turns `data.json` into the catalog the shop filters on (price parsing, materials and age facets, the material-rule evaluation, glossary term linking). Shared by the browser and `tools/check.js`.
- `data.json`: every listing (schema 4), the product types and aisles, the filter criteria and the "questions makers can answer" list.
- `glossary.json` / `glossary.md`: the materials glossary, generated by `glossary_build.py`.
- `img/`: the saved store photos, `img/<key>.jpg` (640 px JPEG). The site keeps its own copy of every photo a store shows for a product (`photos` in each listing); `node tools/photos.js --write [--only <id>]` fetches them for listings that have none yet (`--refresh` to fetch again).
- `tools/check.js`: validates the data (run in CI). `tools/ratings.js`: reads star ratings from store pages for the price check. `tools/serve.js`: a local server that behaves like GitHub Pages (used by the browser tests). `tools/bundle.js`: writes a single-file copy of the site for hosts that serve one HTML file. `tools/prices.js`: checks store pages for current prices (see "Price check"). `tools/prerender.js`: writes a page per address, `sitemap.xml` and `robots.txt` at deploy. `tools/visual.js`, `tools/visual-report.js`: the visual regression runner and its report.
- `tests/unit/`: `node --test` tests for `catalog.js`, the data, the catalog pipeline, photos, prerendering, prices and ratings. `tests/e2e/`: Playwright smoke tests of the site in Chromium. `tests/visual/`: screenshot comparisons of the key pages (see its README).
- `docs/`: design notes (taxonomy, filter grouping, materials at a glance, e-commerce patterns, home page options, usability review), the automation guide and PR screenshots.
- `CHANGELOG.md`, `CONTRIBUTING.md`, `.github/pull_request_template.md`: release notes and PR conventions.
- `research/photo-urls.tsv`: photo source URLs from the original toy research.
- `tools/discover.js`, `tools/snapshot.js`, `tools/ingest.js`, `tools/photos.js`, `research/` and `.github/workflows/catalog-daily.yml`: the automated catalog pipeline (finding new products on watched stores, saving page text, checking listing drafts against it word for word, saving every store photo). See `docs/automation.md`.

## Run it locally

```sh
npm run serve                  # node tools/serve.js; then open http://localhost:8000/
```

The server hands paths without a file to `404.html`, as GitHub Pages does, so the clean URLs work. Any other static server works for the home page, but a deep link such as `/c/balls` needs that hand-off (or the server must answer it with `index.html`). Opening `index.html` straight from disk won't load the data (browsers block `fetch` on `file://`); use the server or `node tools/bundle.js` and open `dist/index.html`.

## Tests and checks

```sh
npm ci                         # installs Playwright 1.56.1 and sharp; Node 22 or later
npm run check                  # tools/check.js: validates data.json and glossary.json
npm test                       # unit tests (node --test tests/unit/*.test.js), no network
npx playwright install chromium
npm run test:e2e               # browser smoke tests (tests/e2e/), against tools/serve.js
npm run test:all               # check + unit + e2e
npm run test:visual            # visual regression, in Docker (tests/visual/README.md)
npm run test:visual:update     # retake the screenshots that changed
node tools/bundle.js dist      # optional single-file build
```

What each one covers:

- **`npm run check`** (`tools/check.js`, exit code 1 on any problem): the schema version; that every listing’s type, criteria, standards and glossary terms exist; the research data rule above (stated materials only in Made with, construction words and guesses rejected, remarks about tests or claims kept out of Flagged parts); and that every filter’s glossary link names the same thing as the filter.
- **Unit tests** (`tests/unit/`): the catalog rules in `assets/catalog.js` (filters, facets, age bands, glossary linking), the data (`data.test.js` pins the listing count and how many listings meet the default filters, so any PR that adds or changes listings updates both numbers, and checks that more than 85% of Made with chips link a glossary term), the draft check in `ingest.js`, photo handling, prerendering, and the price and rating parsers.
- **Browser smoke tests** (`tests/e2e/shop.test.js`): Playwright in Chromium against the local server, covering navigation, the filter chip row and drawer, search, product pages, Share, Compare and the bugs fixed so far. Bug fixes start with a test here (or a unit test) that reproduces the bug. Some tests pin catalog counts (the filter drawer’s “Show N results”, the `/c/balls` count), which change when listings change.
- **Visual regression** (`tests/visual/`): pixel comparisons of the key pages at desktop (1280×900) and phone (390×844) sizes, against PNGs in `tests/visual/screenshots/`. They run on frozen fixture data, so new listings never change a screenshot; only changes to `index.html`, `404.html`, `assets/` and `img/` do. An intended change to how a page looks fails the check until the screenshots are updated in the same PR: run `npm run test:visual:update` and commit the PNGs, or add the `update-screenshots` label to the PR, which retakes them in CI, commits them and re-runs the checks. Check the changed PNGs before merging; an unexpected one is a bug.

CI (`.github/workflows/ci.yml`) runs three jobs on every pull request and every push to `main`: **Data check and unit tests**, **Browser smoke tests** (on `ubuntu-24.04`, where Playwright 1.56.1 can install its browser) and **Visual regression**. A failed visual comparison uploads a report and comments on the PR with the changed images. See CONTRIBUTING.md for PR conventions (Conventional Commits titles, the PR template, a CHANGELOG line).

## Deploys and pull request previews

`.github/workflows/pages.yml` deploys on every push to `main`, on every pull request change and on demand. Each run rebuilds the whole site from `main` plus every open pull request from this repository, so one deploy never removes another’s preview:

- `main` is published at the site root, and each open pull request at `pr/<number>/`, with the preview link posted as a comment on the PR. Closing a PR removes its preview on the next deploy.
- `.github`, `tests`, `tools` and `research` are left out of the published copy.
- Asset URLs get the run id as a version stamp (`assets/app.js?v=<run>`), so browsers fetch fresh files after each deploy.
- `tools/prerender.js` writes a real page for every product, product type, department, brand, material and glossary term, plus `sitemap.xml` and `robots.txt`. Previews are marked `noindex`.

Pages is set to deploy from GitHub Actions (repository Settings → Pages → Source: GitHub Actions).

## Catalog automation

The catalog grows without anyone editing `data.json` by hand. Full details are in `docs/automation.md`.

| What | When | What it does |
|---|---|---|
| `catalog-daily.yml` (GitHub Action) | every day 06:00 UTC | `tools/discover.js` reads the stores in `research/watchlist.json` (Shopify, WooCommerce or sitemap) and queues new products that match a product type in `research/candidates.json`; `tools/ingest.js` adds any listing drafts whose quotes match their saved pages; `tools/photos.js` saves photos; then it validates, opens a pull request, merges it and redeploys. |
| Daily Claude research session | every day 07:47 UTC | Reads up to 15 product pages from the queue (or the web, for thin product types), saves each page’s text with `tools/snapshot.js`, writes a draft in `research/drafts/` quoting the page for every claim, runs `tools/ingest.js`, `tools/photos.js`, the check and both test suites, and opens a pull request titled `catalog: <n> new listings <date>`, merged when CI is green. |
| `price-check.yml` (GitHub Action) | Mondays 09:00 UTC | Re-reads every store page for price, shipping and rating, and opens or updates the “Price check: <date>” pull request when anything changed. See below. |

Automated pull requests are merged without a human review once their checks pass. Snapshots (`research/snapshots/`) keep the exact page text each listing’s claims were checked against.

## Price check

`.github/workflows/price-check.yml` runs `tools/prices.js` every Monday at 09:00 UTC (and on demand from the Actions tab, where an optional `limit` input checks only the first N products). The tool fetches every product URL in `data.json` with a browser-like User-Agent and a 20 s timeout, pausing between requests to the same store, and reads the price from JSON-LD `Product`/`offers`, then `product:price:amount` / `og:price:amount` meta tags, then `itemprop="price"`, and for Shopify URLs (`/products/<handle>`) from `<origin>/products/<handle>.js` or `.json`, which names every variant. When a page sells several sizes or options at different prices, the tool picks the one the listing means: a `?variant=<id>` in the product URL, then the product's `variant` hint, then the variant whose title shares the most words with the product name ("Crib", "Soft Sole", "16 x 32"), then the variant priced as recorded; a rule only decides when every variant it picks has the same price. When nothing decides, the product is reported under "Needs a look" with every price on the page and nothing is rewritten. The page's own words about shipping ("Free shipping on orders $99+", "$8.95 flat rate shipping", "Shipping calculated at checkout", or JSON-LD `shippingDetails` for the US) are read into the product's `shipping` field, which the product page shows next to the store. A change counts when the page's USD price differs from the recorded one by more than 2% and more than $1; prices in other currencies are listed without judgement. The same run reads the page's star rating and review count into the product's `rating` (`tools/ratings.js`): JSON-LD `AggregateRating`, the Judge.me review widget, Shopify's reviews metafield, Okendo product data or the Loox badge in the page, and, when only a review app that loads in the browser is there, Yotpo's or Junip's public widget endpoint with the store's public key from the page; schema.org microdata last. A rating with no reviews is none; a page that was read and no longer shows a rating loses it, while a page that could not be read keeps the last one. Pages that block the request (Etsy and Amazon return 403) or carry no structured price are reported, never fatal; the exit code is always 0.

```sh
node tools/prices.js --limit 8 --report /tmp/price-report.md   # try a few, print a Markdown report
node tools/prices.js --write --report price-report.md          # the job's command
node --test "tests/unit/*.test.js"                                  # parser tests, no network
```

Flags: `--limit N` (first N products), `--only id,id` (only these listings), `--concurrency N` (default 4), `--report FILE` (Markdown: summary line, table of changes with the variant each price came from, products that need a look, pages not found or errored), `--write` (update `data.json`). With `--write`, the dollar amount inside a recorded `price` text is replaced only when that text holds exactly one dollar amount and the page's price is in USD (so "$39.50, free US shipping" becomes "$42, free US shipping", while "$24 to $27.50" or "£30" are left for a person to update), every product whose price was found gets `price_checked: "YYYY-MM-DD"`, and `updated` moves to today when a price text changed. The file is written with the same formatting, so the diff is small.

When `data.json` changed, the workflow pushes the branch `prices/auto-update` and opens a pull request into `main` titled "Price check: <date>" with the report as its body; if that pull request already exists it force-pushes the branch and edits the body. For `gh pr create` to work with the workflow's `GITHUB_TOKEN`, enable "Allow GitHub Actions to create and approve pull requests" under repository Settings → Actions → General → Workflow permissions. The report is also kept as a workflow artifact; `price-report.md` is not committed.

## Data

`data.json` top level: `schema: 4`, `updated`, `ask`, `criteria_groups`, `criteria`, `standards`, `aisles`, `types`, `entries`.

Product type is the main axis. Every listing names one `type`; `types` lists them, and `aisles` are only the menu: each aisle lists the types it shows, and a type can sit in more than one aisle (the first aisle that lists it is its home in breadcrumbs). Adding a product type is one entry in `types` plus its id in one or more aisles.

- `types`: `{id, title, short, intro?, outro?, ages: {min_months, max_months}, room?, contact?, was?}`. `ages` is the usual age range for the type; the Age range filter uses it for listings without a maker's age rating. `room` (nursery, kitchen, bath, outdoors) and `contact` (mouth, food, skin, sleep, hands) describe the type for later facets. `was` lists old type ids that should redirect here. `short` is the name on photo tiles and in the Product type filter; `match` is the pattern discovery uses to sort new products into the type.
- `aisles`: `{id, title, types: [type ids], was?}`, the departments in menu order (see `docs/taxonomy.md`). `was` lists old department and aisle ids (`/d/<id>` and `/a/<id>` redirect). A department shows once a type it is the first home of has listings.
- `criteria_groups`: `{id, title}`, families of kinds in the Materials tree (Plastic and synthetics, Added treatments), each one checkbox that opens into its kinds; a group whose criteria are all `require` without `under` is the Tests & certifications group.

`criteria` are the material filters, each `{id, short, label, help, kind, default, term, group, under?, sub?, keeps?}`. `under` names a material (`wood`, `wool`, `latex`, `leather`, `silicone`) whose row the filter nests under, and `sub` names the kind the filter leaves out, as shown under its material or family ("Plywood, MDF or veneer", "In small parts"); in the Materials tree a checked kind is a criterion that is off. `standards` take the same `under`/`sub` to nest under a material, and `filter` (a criterion id) when a test filter already covers them, which keeps them out of the filters. Material families (Natural fibres) are `MATERIAL_GROUPS` in `assets/catalog.js`. A filter with `under` also names, in `keeps`, the kind of that material it keeps ("Solid wood", "Untreated wool"); the material's page (`/m/wood`) shows it as a picture pill next to "All wood", and a standard with `under` shows there by its `sub`.

- `kind: "avoid"`: when on, a listing misses if its fact is `"no"`. `"unknown"` only counts when the visitor unticks "Parts whose material isn’t stated" at the end of the Materials tree.
- `kind: "require"`: when on, a listing misses unless its fact is `"yes"` (silicone testing, organic, tanning).
- `kind: "contains"`: when on, listings whose `contains` lists that id miss (latex, leather; both off by default).

Every filter works one way: on = hide items that don't meet it. Labels name what gets hidden. A criterion only judges listings that carry a fact for it, so a new criterion (such as `flame`, added flame retardant chemicals) starts with facts where the checklist already records them and fills in as listings are re-read.

`standards` lists the certifications and test schemes the Standards facet offers: `{id, label, term}`.

`entries` are the listings, in any order (the site orders them by aisle and type). A listing is one product, or several products from the same brand that share the same materials.

Listing fields:

- `id` (unique slug), `type` (a `types` id), `brand`, `line`
- the checklist, as short noun phrases: `uses` (materials named), `free` (stated absent), `unconfirmed` (no page says), `outside` (flagged parts: plastic lid, synthetic foam, unnamed paint, treated wool)
- `uses` lists only parts whose material the page names. A part named by its construction or job alone ("fleece lining", "padding", "waterproof backing", "frame") fails `npm run check`: it goes under `unconfirmed` ("Fibre of the fleece lining"), tagged in `unstated`, with the fact `"unknown"`. Fleece, felt, textile, foam and padding are constructions, not fibres.
- `outside` names parts and materials only. A remark about testing, a certificate or what a page claims ("LFGB certificate not published") fails `npm run check`: what is not stated goes under `unconfirmed`, tagged in `unstated` (for the silicone filter, `silicone`); other remarks go in `note`.
- `unstated` (optional): which `unconfirmed` parts leave each `"unknown"` fact open, as `{criterion id: [unconfirmed texts]}`, so cards and product pages can say "Not stated: thread · glue" instead of naming the filter. A fact with no entry falls back to the filter's wording.
- Checklist text says what pages say. A guess about a part ("probably plastic", "often polyester", "looks like silicone") fails `npm run check`: list the part under `unconfirmed` with its fact `"unknown"`, and put general context about the product type in its `intro`.
- `facts`: `{criterion id: "yes" | "no" | "unknown"}` for every criterion that applies (omit ones that don't)
- `contains`: `["latex"]` for natural rubber or latex foam, `["leather"]` for leather, suede, sheepskin
- `standards`: ids from the top-level `standards` list that the maker or store names
- `age`: `{min_months, max_months?, text}` when a maker or store states an age rating; without one the listing takes its type's `ages`
- `quote` (verbatim store-page text) or `evidence`; optional `note`
- `img` (main photo key), `img_src` (URL the photo came from); `photos`: optional `[{key, src}]`, every store photo in page order, with `img` equal to the first `key`
- `products`: list of `{name, url, store, price, ships_from, note?, variant?, price_checked?}`. `price` is the text from the store page (the site parses the first dollar amount; pounds, euros, NZ and Canadian dollars are converted roughly). `ships_from` is `"US"`, a country name, or `null` when not recorded. `shipping` is what the store page says about shipping, written by the price check ("Free shipping on orders over $99, $8.95 below"). `variant` is an optional hint for the price check: words from the store's option name ("16 x 32", "Hard Sole") when the page sells several prices and the product name doesn't say which. `price_checked` is the date the price check last found a price on the page. `rating` is the star rating the store page shows, written by the price check: `{value, count, via, checked}` (`value` out of 5, `count` reviews, `via` where on the page it was read: `json-ld`, `judge.me`, `shopify`, `okendo`, `loox`, `yotpo`, `junip` or `microdata`, `checked` the date). The product's `url` is the page the reviews are on. The site shows the rating from the store with the most reviews on cards and at the top of the product page, and each store's or option's own rating in the buy box.

The "Made with" facet is derived from `uses` and `outside` by the patterns in `assets/catalog.js` (`MATERIALS`). The Age range facet (birth to 6 months, 6 to 12 months, 12 to 24 months, 2 to 3 years, 3 to 5 years, 5 years and up) matches every band a listing's age range overlaps: from the maker's rating, open-ended up to the type's upper age, or the type's `ages` when no rating is recorded.

## Adding listings

New listings normally arrive through the daily pipeline in `docs/automation.md`: a draft in `research/drafts/` with a quote from the saved page for every claim, checked and added by `tools/ingest.js`. By hand:

1. Add the entry to `entries` in `data.json` with its `type` and every field above (add the type to `types` and an aisle first if it is new). Record items that miss the default rules too; nothing is left out of the data.
2. Save its photos with `node tools/photos.js --write --only <id>` (or save `img/<key>.jpg`, 640 px max JPEG, and set `img`).
3. `node tools/check.js`, then open the site locally and look at the listing.
4. Commit and push; Pages redeploys from `main`.

## Glossary

Edit `glossary_build.py`, then run `python3 -I glossary_build.py .` to regenerate `glossary.json` and `glossary.md`. Checklist chips link to terms through the `TERM_KEYS` list in `assets/catalog.js`; when you add chip wording or a new term, add or extend its pattern there.

## Tone

The site takes no position on safety or risk. It helps parents and guardians navigate information and choices. Write facts: what a maker says an item is made of, what it says is absent, what nobody states. No "top pick", "skip", "avoid", "safe".
