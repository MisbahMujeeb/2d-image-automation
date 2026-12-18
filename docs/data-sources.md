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

## 2. Agents (AI)

Both run as **local CLIs** under your own logins. There is no Anthropic or OpenAI API key in the project.

| Agent | Job | How it runs |
|---|---|---|
| **Codex CLI** | Draws the 2D images from the reference photo and prompt. Optionally, reads the datasheets once and names the product families that pick the rules. | `codex exec`, read-only sandbox, in a temp folder. Uses the model of your ChatGPT app |
| **Claude Code CLI** | Step 4: reads the datasheets and your 2D images and returns the views, which image each view uses and the print box. | One call, all tools disabled, in a temp folder. Model chosen in the top bar (default: your Claude Code default; Opus, Sonnet, Haiku and Fable are listed) |

The engine setting decides who does step 4: **Claude** (default) or **Codex for all steps**.

What leaves the machine: the selected datasheets, your 2D images, the product name and the reference file go to the agent. The JWT goes only to the Nest API.

The constant is not written by the agent. The agent returns the boxes in pixels, and the wizard code turns them into `left/top/dpi` (see "Placement → constant" in the README).

## 2b. Non-rectangular shapes (e.g. drop flags)

The agent reads the shape from the datasheet drawing, so curves are approximate. Rule 38 (`rules/categories/signage/signage.md`) tells it to give the view a drop-shaped `path` (final-format outline, mm) plus a `blueLineArea` path (safety line) in the same frame. For exact curves, the paths can be traced from the datasheet PDF vectors by hand and checked in the overlay tool. This is not automated in the wizard.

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
| `output/` | Batch results (`testing-2d-automation-constant.ts`) and report |
| `evals/<id>/` | Approved baselines and re-runs for `yarn eval` |
| `datasets/<category>/<id>.json` | Fixed products for `yarn dataset` (committed) |
