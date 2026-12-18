# 2D Images Wizard: APIs, data sources and agents

For developers. Shows what the wizard calls, why, and whether the result comes from **our backend/DB**, **Flyeralarm**, or an **AI agent**.

## 1. Where each piece of data comes from

| Data | Source | Call | Used for |
|---|---|---|---|
| Product (name, `flyer_product_id`, categories, `imageUrl`, white-label image, description HTML) | **Our DB** (Nest) | `GET /products/:id?region=` | Step 1; category matching for rules; first reference photos |
| Product variants and their attributes | **Our DB** (Nest) | `GET /products/:id/product-variants?region=` | Option list (sizes, materials…) used by the prompt and rule matching |
| Datasheet PDFs per variant | **Our backend** (`ai-image-generation` module), links to Flyeralarm datasheets | `GET /ai-image-generation/variant-datasheets?productId=&region=` | Sent to the analysis agent. If this fails, the wizard continues without them |
| Existing constants (to compare) | **Our DB** (Nest) | `GET /ai-image-generation/printable-areas-by-product?productId=` | *Compare with API* in step 5 (reference only) |
| All products list (id, name, categories) | **Our DB** (Nest) | `GET /products/all?region=&page=1&limit=20000` | Find similar products. Cached 6 hours in `.cache/` |
| Images already on S3 | **Our backend**, S3 | `GET /files/product-printable-area?region=` | Reuse images of near-identical products. Cached 10 min |
| Upload of a generated 2D image | **Our backend**, S3 | `POST /files/product-printable-area` (multipart: file, productId, region) | Step 3. Same API as the overlay page |
| Existing printable-area constants | **Local file** in the sibling `dp-backend` repo (`printable-area-images.constants.ts`) | read from disk | Examples in the prompt; similar products |
| Catalog row (type, category, link, orderable) | **Flyeralarm** | `GET https://rest.flyeralarm-esolutions.com/v2/catalog/browse/de` | Looks up by `flyer_product_id` (name match as fallback). Gives the catalog type (e.g. "Custom sizes"), which picks the image style. Cached 24 h |
| Product page photos, options, facts | **Flyeralarm** website | HTML fetch of the product page, via `/api/flyeralarm-images` | More reference photos and option names |
| Images and PDFs (proxy) | **Flyeralarm, S3, Cloudinary, Contentful** | `/api/image`, `/api/pdf` | Same-origin copies so the browser can copy to the clipboard and draw on a canvas. Only allow-listed hosts |

Reference photos in step 2 come from four places, in this order: our product `imageUrl` ("catalog image"), our white-label image, images in our description HTML, and the Flyeralarm page.

### Other Nest calls (CLI only)

| Data | Source | Call | Used for |
|---|---|---|---|
| Category tree | **Our DB** (Nest) | `GET /categories/main`, `/categories/main/:id/subcategories`, `/categories/subcategories/:id/children` (with `?region=`) | `yarn categories` only: prints every category (level 1 > 2 > 3) for writing rule matches. Needs `NEST_TOKEN` |

### The wizard's own local endpoints (http://localhost:9097)

The browser never calls Nest or Flyeralarm directly. It calls these, and the wizard server forwards the request.

| Endpoint | What it does | Forwards to |
|---|---|---|
| `GET /api/status` | Claude / Codex found, API base URL, default model | Nothing (local) |
| `GET /api/nest?path=` | Read-only proxy to Nest, so the browser avoids CORS. Sends the JWT as `Authorization: Bearer` | Nest |
| `GET /api/similar` | Similar products that already have 2D images | Nest (products list + S3 list) and the local constants file |
| `GET /api/catalog` | Flyeralarm catalog row by `flyer_product_id` or name | Flyeralarm catalog API (cached 24 h) |
| `GET /api/flyeralarm-images` | Photos, options and facts of the product page (only `flyeralarm.com` URLs) | Flyeralarm website |
| `GET /api/image`, `GET /api/pdf` | Same-origin copy of an image or datasheet PDF (allow-listed hosts only) | Flyeralarm, S3, Cloudinary, Contentful |
| `POST /api/upload` | Uploads a generated 2D image | Nest `POST /files/product-printable-area` |
| `POST /api/analyze`, `POST /api/stop` | Step 4 analysis, and stopping it | Claude or Codex CLI |
| `POST /api/codex-image`, `POST /api/codex-stop` | Draws a 2D image, and stopping it | Codex CLI |
| `GET /api/reference` | Reference file text (`reference/constants-reference.md`) | Local file |
| `GET /api/batch-results`, `POST /api/batch-save`, `POST /api/batch-remove` | Read, save and remove batch results | Local `output/` files |
| `GET /flow-rules.js` | Shared placement rules, served to the page | Local file |

## 2. Agents (AI)

Both run as **local CLIs** under your own logins. There is no Anthropic or OpenAI API key in the project.

| Agent | Job | How it runs |
|---|---|---|
| **Codex CLI** | Draws the 2D images from the reference photo and prompt. Optionally, reads the datasheets once and names the product families that pick the rules. | `codex exec`, read-only sandbox, in a temp folder. Uses the model of your ChatGPT app |
| **Claude Code CLI** | Step 4: reads the datasheets and your 2D images and returns the views, which image each view uses and the print box. | One call, all tools disabled, in a temp folder. Model chosen in the top bar (default: your Claude Code default; Opus, Sonnet, Haiku and Fable are listed) |

The engine setting decides who does step 4: **Claude** (default) or **Codex for all steps**.

What leaves the machine: the selected datasheets, your 2D images, the product name and the reference file go to the agent. The JWT goes only to the Nest API.

The constant is not written by the agent. The agent returns the boxes in pixels, and the wizard code turns them into `left/top/dpi` (see "Placement → constant" in the README).

## 2b. Shapes, flags and rotated spots (what the wizard code adds on top of the agent)

- **Non-rectangular shapes (drop flags):** the agent reads the shape from the datasheet drawing, so curves are approximate. Signage rule 38 (`rules/categories/signage/signage.md`) tells it to use the outer Datenformat as the size (e.g. 1105 x 3460 and 930 x 2000 mm), a view-level drop `path` (the Endformat outline, inside that frame) and a `blueLineArea` path (safety line) in the same frame. For exact curves, trace the paths from the datasheet PDF vectors by hand and check them in the overlay tool. This tracing is not automated.
- **Flag picture:** for flag products the wizard draws the 2D background itself (`flagScene` in `flow-rules.js`). Drop flags get the drop outline as the cloth, a dark pole along the straight edge and a cross foot. Other flags get a rectangle with a pole and boom.
- **Rotated spots (collar, sleeve, cuff):** the shop-owner app rotates around the top-left corner, with `left`/`top` as the centre of the unrotated box. The wizard shifts `left`/`top` (`rotatedAnchor`) so the spot lands where the agent measured it, and the preview rotates the same way.
- **Pocket:** textile rule 31 makes a sized pocket area (e.g. Brusttasche 30 x 30 mm) always become a view.

## 2c. Coverage and limits

- **No rules yet for books, calendars and ribbons.** There is no category folder for them under `rules/categories/` (existing: bags, boxes, displays, drinkware, headwear, lanyards, other-flat, pos-displays, print-products, signage, stickers-labels, textile). Products like these fall back to the shared core plus the family rules, or to the nearest category that matches by name (for example calendar sheets under print-products). Results for them are less reliable until a category is added (`yarn new-category`). The hand-made constants for books, calendars and ribbons already exist in `dp-backend` and are only used as examples.
- **Custom products with seeded datasheets work the same.** The wizard does not care where a datasheet came from. It asks our API (`/ai-image-generation/variant-datasheets`) and uses whatever PDFs it returns. If a custom product's datasheets are already seeded in our DB and returned by that API, it goes through the same steps as a Flyeralarm product. Flyeralarm itself is optional: with no catalog row or product page the wizard continues with our own product data and the seeded datasheets.

## 3. Config and secrets

| Setting | Where | Notes |
|---|---|---|
| `API_BASE_URL` | `.env` (loaded by `yarn wizard`) | Nest base URL (default `http://localhost:8080/api/v1`) |
| Nest JWT | Pasted in the wizard (kept in the browser) | Sent to Nest only. `yarn categories` reads `NEST_TOKEN` |
| `WIZARD_PORT`, `CLAUDE_BIN`, `CODEX_BIN` | env | Optional |
| `RULES_USE_FAMILIES` | env | `1` turns the family rules on |

`.env` and `evals/` are git-ignored.

## 4. Local files it writes

| Path | Content |
|---|---|
| `.cache/` | Flyeralarm catalog (24 h), product list (6 h) |
| `output/` | `testing-2d-automation-constant.ts` (all generated constants), `testing-2d-automation.json` (raw result per product), `testing-2d-automation-report.md` (status table), `selected-constants.ts` (hand-picked subset), `.backup-<time>.json` (before a remove). See overview.md for the flow into `dp-backend` |
| `evals/<id>/` | Approved baselines and re-runs for `yarn eval` |
| `datasets/<category>/<id>.json` | Fixed products for `yarn dataset` (committed) |

> **Note:** `yarn eval` (rule regression check, baselines in `evals/<id>/`) is added but not fully tested yet. Treat its results as a hint, not proof.
