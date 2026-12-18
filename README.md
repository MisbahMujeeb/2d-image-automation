# 2d-images

Product wizard for Codex 2D printable-area images. Own folder and git repo, separate from `datasheet-verify`.

Product ID → datasheets + Flyeralarm photos → Codex 2D images (by hand) → **one Claude call** → printable-area constant + live preview.

Standalone. Does not change `dp-backend` or any FE. Constants are **copy-paste only**.

## Run

```bash
# Terminal 1 — your Nest API (needed for product, datasheets, upload, compare)
cd drop-printers/dp-backend && yarn start:dev

# Terminal 2
cd drop-printers/2d-images && yarn wizard   # runs the tests first
# or: yarn wizard:watch  (tests rerun on changes, restarts when wizard-server.ts changes)
```

Open http://localhost:9097

## Flow

1. **Product** — paste shop-owner JWT, enter product ID, Load. Shows Flyeralarm ID, catalog type, unique datasheets (all are sent in the one Claude call; identical PDFs sent once; untick to leave one out; limit ≈ 100 pages / 30 MB total).
2. **Reference photo + prompt** — first photo auto-selected (click another to change). *Copy selected photo* + *Copy prompt* → paste both into Codex.
3. **Paste generated images** — click the big box, ⌘V (or drop). Each image becomes a 1024×1024 PNG and is uploaded right away to S3 via `POST /files/product-printable-area` (same API as the overlay page). Label first image = front, then back, …
   - Every product is separate. Old constants and images already on S3 are not reused. *Run all* always generates new Codex images for this product.
   - **Image style** (Codex box): *thumbnail* = gray fills (custom-size products, `imageUrl: ''`), *printable-area image* = white fills. *Auto* picks thumbnail for "Custom sizes" catalog type, otherwise the white printable-area image.
4. **Analyze with Claude** — one call: datasheets + your 2D images + `reference/constants-reference.md`. Claude returns the views, picks which image each view uses, and marks the print spot on it.
5. **Constant + preview** — TS code (editable → *Apply code edits*), 800×600 preview using the shop-owner canvas math. Drag to move, scroll to resize.
   - *Compare with API* — side-by-side with `printable-areas-by-product` (reference only).
   - *Place test order* — placeholder, next phase.

## Data / safety

| Goes to | What |
|---|---|
| Claude (your Claude Code login, CLI with **all tools disabled**, temp folder) | selected datasheet PDFs, your 2D images, product name, reference file |
| Local Nest API only | your JWT |
| Nowhere | `.env`, OpenAI/Gemini keys (not used), DB data |

The Claude CLI is found automatically (PATH, `~/.claude/local`, or the VS Code extension). Override with `CLAUDE_BIN=/path/to/claude`.
Other env: `WIZARD_PORT` (default 9097), `API_BASE_URL` (default `http://localhost:8080/api/v1`).

## Rule regression check (`yarn eval`)

Changed a rule and want proof it did not break products you already approved?

```bash
yarn eval --dry    # free: which approved products now get a different rule set
yarn eval          # re-runs ONLY those with Claude and diffs against the approved answer (wizard must be running)
yarn eval --all    # re-run everything (after changing prompt code in wizard-server.ts)
yarn eval accept 6 # approve a product's latest analysis as its baseline
```

A baseline is created automatically when you save a product to the output file. It is stored in `evals/<id>/baseline.json` (git-ignored). Products whose rule fingerprint did not change are skipped, so editing one category costs nothing for the others. Each re-run is saved as a new copy (`evals/<id>/latest.json`, history in `evals/<id>/runs/`) and compared with the old baseline; the baseline only changes when you `yarn eval accept <id>`. Report: `evals/_last-run.md`.

## Dataset check without the model (`yarn dataset`)

A free check on a fixed set of products, 2 per category, stored in `datasets/<category>/<id>.json`. It needs no model and no running wizard.

```bash
yarn dataset               # check all (changes nothing)
yarn dataset add           # fill categories that have fewer than 2 from approved baselines
yarn dataset add 789       # reload a product from its approved baseline
yarn dataset update 789    # accept the new result as expected (--all for every product)
```

For each product it compares the category, the rule lines and the constant. The constant is rebuilt by the `wizard.html` code from the saved model answer.

A rule edit shows up as "rules changed" but does not change the rebuilt constant. Run `yarn eval` to see what the model answers with the new rules. The fixed prompt text in `wizard-server.ts` is not checked.

Categories without a dataset product are listed as "Not checked". To cover one, save a product from it in the wizard, then run `yarn dataset add`.

## Reference file

`reference/constants-reference.md` — canvas rules + 13 real products (one per pattern). Edit freely.
Rebuild examples from the current constants:

```bash
yarn dump-constants
python3 build-reference.py > reference/constants-reference.md
```

## Placement → constant (done in code, not by Claude)

- `on_image`: image box (px on the 2D image) → `left/top` = box centre on canvas (`80 + x·640/w`, `y·600/h`), `dpi = min(boxW·25.4/widthMm, boxH·25.4/heightMm)`, `imageUrl` = that image.
- `flat`: `imageUrl: ''`, `dpi = 500·25.4/longestMm`, FE centres it.
- `custom_size`: margin only, no width/height/dpi.

## Engine for step 3

Next to "Analyze" (and in the batch settings) there is an **Engine** choice, saved in the browser:

- **Claude for step 3 (Codex draws the images)** — default. Codex draws the 2D images, Claude reads the datasheets.
- **Codex for all steps** — Codex draws the images and also reads the datasheets (the Claude model list is greyed out; Codex uses the model of your ChatGPT app).

## Rules

**1. Shared core, once** — `rules/_core.md` and `rules/thumbnail.md` (`scope: general`) hold the rules every product gets. They live only in `rules/`; category folders do not copy them. Editing them changes every category on purpose.

**2. Categories add their own rules** — `rules/categories/<name>/` holds `category.json` (which products: `productCategory`, a regex on the category names the product API returns in `GET /products/:id` → `categories`, never the product id or name; optional `catalog`, `type`, `options`, `families`, `exclude`, and a `priority`; lower number wins) plus one rule file named after the category (e.g. `bags/bags.md`) with only the rules that category needs; add a second file only for a special case. A product that matches a category gets the shared core plus that folder's files, and none of the other shared specific files. Editing a category file never changes another category, so the others need no re-test. Rule numbers in a category must not reuse the core numbers (a test checks this). `yarn rules` prints the core fingerprint and each category's prompt **fingerprint**: if it did not change, the prompt is byte-for-byte the same. Step 3 shows the category and fingerprint of each run.

Make a new category with `yarn new-category <name> --like <existing category | family:a,b> --products 1,2 --match "regex" --priority 50`. It copies only that category's own files, never the core.

**3. Fallback** — a product that matches no category gets the shared core plus the `scope: specific` files in `rules/*.md` for its families. A family (`rules/families.json`) is found from the product name, Flyeralarm type, option names, and — with the top-bar "Rules" setting on — from the datasheets (Codex reads them and names the families). `yarn test` checks all rule files, categories and `families.json`.

