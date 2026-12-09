# 2d-images

Product wizard for Codex 2D printable-area images. Own folder and git repo, separate from `datasheet-verify`.

Product ID → datasheets + Flyeralarm photos → Codex 2D images (by hand) → **one Claude call** → printable-area constant + live preview.

Standalone. Does not change `dp-backend` or any FE. Constants are **copy-paste only**.

## Run

```bash
# Terminal 1 — your Nest API (needed for product, datasheets, upload, compare)
cd drop-printers/dp-backend && yarn start:dev

# Terminal 2
cd drop-printers/2d-images && yarn wizard
```

Open http://localhost:9097

## Flow

1. **Product** — paste shop-owner JWT, enter product ID, Load. Shows Flyeralarm ID, catalog type, unique datasheets (all are sent in the one Claude call; identical PDFs sent once; untick to leave one out; limit ≈ 100 pages / 30 MB total).
2. **Reference photo + prompt** — first photo auto-selected (click another to change). *Copy selected photo* + *Copy prompt* → paste both into Codex.
3. **Paste generated images** — click the big box, ⌘V (or drop). Each image becomes a 1024×1024 PNG and is uploaded right away to S3 via `POST /files/product-printable-area` (same API as the overlay page). Label first image = front, then back, …
   - **Reuse images from similar products** (top of step 3): products with a similar name (+ same category) that already have images, from your constants (live, read-only) and S3 (`GET /files/product-printable-area`). Click a picture or *Use these*. Reused images keep their existing S3 URL (no re-upload). *Run all* reuses the best match when it is ≥ 60% (changeable), otherwise uses Codex.
   - **Image style** (Codex box): *thumbnail* = gray fills (custom-size products, `imageUrl: ''`), *printable-area image* = white fills. *Auto* picks thumbnail for "Custom sizes" catalog type or when the best similar product is thumbnail-only.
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
