# 2D Images Wizard: overview

A local tool that creates the printable-area constants for a product's 2D images (where on the product a customer can print, and on which image).

**In short:** product ID in → datasheets + Flyeralarm photos → 2D images drawn by Codex → Claude reads the datasheets and marks the print areas → ready-to-paste TypeScript constant + live preview.

It runs on your machine (`yarn wizard`, http://localhost:9097). It never changes `dp-backend` or the FE. Constants are copy-paste only.

## Sections and what each is for

| Section | Purpose |
|---|---|
| **Batch run** | Run many product IDs one after another, with pauses, retries and a wait on usage limits. Saves results to `output/testing-2d-automation-constant.ts` and a report. |
| **1. Product** | Load a product by ID. Shows its Flyeralarm ID, catalog type and the unique datasheets (untick any you don't want to send). |
| **2. Reference photo + prompt** | Pick the best product photo and copy it with the prompt into Codex. |
| **3. Paste generated images** | Paste the 2D images Codex made. Each one becomes a 1024×1024 PNG and is uploaded to S3 right away. Label them front, back, … |
| **4. Analyze** | One AI call reads the datasheets and your 2D images, lists the views and marks the print spot on each. |
| **5. Constant + preview** | The generated TS constant (editable) and a live preview. Drag to move, scroll to resize. *Compare with API* checks it against the existing constants. |
| **Top bar** | Pick the engine (Claude or Codex for step 4), the Claude model and how rules are picked. Pills show whether Claude, Codex and the API are reachable. |

## Output files (where the results go)

Every product saved from the wizard (single run or batch) is written to `output/`:

| File | What it is |
|---|---|
| `output/testing-2d-automation-constant.ts` | The generated constants of all successful products (`export const testing2dAutomationConstant = { <productId>: [ …views ] }`). This is the file to review and copy from. |
| `output/testing-2d-automation.json` | Raw result per product: the constant code, number of views, warnings, images (new / reused), time, attempts, or the error. The two files below are rebuilt from it. |
| `output/testing-2d-automation-report.md` | Status table per product: ok / failed, views, images, time, attempts, warnings or error. |
| `output/selected-constants.ts` | A subset picked from the constant file (for example the products that were checked and approved). Not written by the wizard code. |
| `output/testing-2d-automation*.backup-<time>.json` | Backup the wizard makes before it removes products from the batch output. |

How constants reach the backend: the wizard never writes to `dp-backend`. Constants are copy-paste only. In `dp-backend`, `src/ai-image-generation/constants/testing-products.constants.generated.ts` exports `TESTING_PRODUCTS` ("testing only: products under test"). It is spread last into `PRINTABLE_AREA_IMAGES_BY_PRODUCT`, so an entry there wins over the normal constants. Reviewed entries are copied from `output/testing-2d-automation-constant.ts` into that file by hand. A failed retry never overwrites a product that already succeeded.

## Rules and checks (behind the scenes)

| Part | Purpose |
|---|---|
| `rules/` | The instructions the AI follows: a shared core plus per-category rules (bags, boxes, textile, …). Editing one category doesn't affect the others. Examples: signage rule 38 makes drop-shaped flags use the outer Datenformat size and the real drop outline for the whole printable area and the blue safety line; textile rule 31 always adds a sized pocket area. |
| `yarn eval` | After a rule change, re-runs only the affected approved products and shows what changed. **Note: added but not fully tested yet.** Treat its results as a hint, not proof. |
| `yarn dataset` | Free check (no AI) on 2 products per category. |
| `yarn new-category` | Creates a new category from an existing one. |

More detail on where data comes from: [data-sources.md](data-sources.md).
