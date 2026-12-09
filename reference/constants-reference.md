# Printable-area constants — reference for the product wizard

This file is sent to Claude on every wizard run. It teaches the shape of a constant entry
using real products from `dp-backend/src/ai-image-generation/constants/`.
Edit freely: add good finished products, remove bad ones. Regenerate the examples with
`yarn dump-constants && python3 build-reference.py > reference/constants-reference.md`, or edit by hand.

## 1. How the shop-owner canvas renders an entry

- Logical canvas is **800 × 600 px**.
- One product = an **array of views**. Each view is one printable area the user can design on.
- `width` / `height` are **millimetres** (finished size / Endformat, without bleed).
- Pixel size on canvas: `px = round(mm * dpi / 25.4)`.
- `left` / `top` = **centre** of the printable area on the canvas in px. If omitted the FE centres it (400, 300).
- `imageUrl` (non-empty) = background image. The FE stretches it to **640 × 600 px**, horizontally centred:
  image x → canvas `80 + x * 640 / imgW`, image y → canvas `y * 600 / imgH`.
  So on a 1024×1024 drawing: canvasX = 80 + x·0.625, canvasY = y·0.586.
- `imageUrl: ''` = no background; with `backgroundColor` / `backgroundStrokeColor` the FE draws a plain sheet.
- `thumbnail` = small image in the configurator strip (the generated 2D line-art image).
- `margin` = bleed (Beschnittzugabe) in mm per side. Never put the safety distance here.
- `path` (optional) = printable shape. Its bounding box is stretched to the area's px box.
- `rotation` degrees, `rounded: true` circle, `borderRadius` mm corner radius.

## 2. Guide lines (drawn by FE on top of the area)

| Field | Colour | Meaning |
|---|---|---|
| `blackLineArea` | dark solid | cut edge / outline (often `strokeDashArray: [], strokeWidth: 0.2`) |
| `blueLineArea` | light-blue dashed | safe area (Sicherheitsabstand) **or** panel cut hairlines |
| `redLineArea` | red dashed | fold, spine, hem, wrap, eyelet holes |
| `whiteLineArea` | grey dashed | end format when separate from the cut |
| _(no green key)_ | — | green lines in a datasheet (inner sides / inner edges) → put in `blackLineArea` if needed, never a `greenLineArea` |

**Datasheet line colour → key:** use the key with the same colour name — blue → `blueLineArea`, red → `redLineArea`, white → `whiteLineArea`, black → `blackLineArea`. Green has no key: inner-side green lines go into `blackLineArea` only when needed.
| `overlayImage` | filled shapes | eyelets, holes, hardware markers drawn on top |

Each line area is an object or an array. Forms:
- `{ width, height }` → centred rect (safe box), mm.
- `{ left, top, width, height }` → rect at mm offset from the area's top-left (hairline: width 1 or 5).
- `{ path }` → SVG path in the area's own units. Start with `M 0 0 L 0 0 M W H L W H` so the
  bounding box equals the full area, then draw the guide.

## 3. Datasheet → numbers (FLYERALARM, German labels)

| PDF label | Use |
|---|---|
| Endformat / B | `width` × `height` |
| Datenformat / A | Endformat + bleed (do NOT use as width/height) |
| Beschnittzugabe | `margin` (all sides unless the sheet says otherwise) |
| Sicherheitsabstand | safe inset → `blueLineArea` box: `width - 2*s`, `height - 2*s` |
| Falz / Knick / Rücken | fold/spine → `redLineArea` |
| Bahn / Bahnenschnitt | panel cuts → `blueLineArea` hairlines at P, 2P, … |
| Ösen | eyelets → `redLineArea` circles and/or `overlayImage` |

Units: cm × 10 = mm. Keep integers when the sheet uses integers.

## 4. Picking dpi and position

- **On a background image** (product photo/drawing): find the print spot on the image, convert its box
  to canvas px (section 1), then `dpi = min(boxWpx * 25.4 / widthMm, boxHpx * 25.4 / heightMm)`, and
  `left`/`top` = box centre in canvas px.
- **Flat product, no background**: `dpi ≈ 500 * 25.4 / longestSideMm` (round to 2 decimals), omit left/top
  or use ~400 / ~290.
- **Custom-size product** (size typed by the user): omit width/height/dpi/left/top completely.

## 5. Naming

- `name`: unique per view, describes side + size, e.g. `'front 3705 x 2265 mm'`, `'Print Area back'`.
- `displayName`: short label for the user, e.g. `'Front'`, `'Eyelets'`.

## 6. Real examples

### 6.1 Product 1233 — Textile / apparel on a background image, several sizes

Background image = the product photo/2D drawing (`imageUrl`). Each view is one printable spot on that image. `left`/`top` = centre of the spot on the 800×600 canvas; `dpi` is chosen so `width`/`height` mm cover the right pixel size on the drawing. Small vs large print = same centre, different mm size and dpi.

```ts
1233: [
  {
    name: 'front (small)',
    imageUrl: 'https://res.cloudinary.com/dakhcmvv7/image/upload/v1769532523/Hoptimists.png',
    left: 398,
    width: 30,
    height: 10,
    top: 210,
    dpi: 70,
  },
  {
    name: 'front (large)',
    imageUrl: 'https://res.cloudinary.com/dakhcmvv7/image/upload/v1769532523/Hoptimists.png',
    left: 398,
    width: 50,
    height: 25,
    top: 210,
    dpi: 45,
  },
],
```

### 6.2 Product 3203 — Bag with handles: rotated strips on a background image

Narrow areas follow the handles, so `rotation` (degrees) is used. Each handle is its own view with its own centre and dpi.

```ts
3203: [
  {
    name: 'left handle',
    imageUrl: 'https://s3.eu-central-1.amazonaws.com/dropprinters-staging/printable-area-images/de/3203/3203_bag.png',
    width: 300,
    height: 17,
    dpi: 23,
    top: 275,
    left: 485,
    rotation: 92,
  },
  {
    name: 'right handle',
    imageUrl: 'https://s3.eu-central-1.amazonaws.com/dropprinters-staging/printable-area-images/de/3203/3203_bag.png',
    width: 300,
    height: 17,
    dpi: 24,
    top: 270,
    left: 615,
    rotation: 87,
  },
],
```

### 6.3 Product 1192 — Round spot on a background image

`rounded: true` makes the printable area a circle/ellipse inside its width × height box.

```ts
1192: [
  {
    name: 'seat back',
    imageUrl: 'https://s3.eu-central-1.amazonaws.com/dropprinters-staging/printable-area-images/de/1192/toy.png',
    left: 165,
    top: 292,
    width: 50,
    height: 50,
    rounded: true,
    dpi: 24,
  },
],
```

### 6.4 Product 3837 — Non-rectangular shape on a background image (umbrella segment)

`path` defines the printable shape. The path bounding box is stretched to `width`×`height` mm at `dpi`, centred at `left`/`top`.

```ts
3837: [
  {
    name: 'canopy segment',
    imageUrl: 'https://s3.eu-central-1.amazonaws.com/dropprinters-staging/printable-area-images/de/3837/umbrella-two-gglr0z.png',
    left: 400,
    top: 440,
    width: 350,
    height: 130,
    dpi: 10,
    path: 'M25.31 680.22 L192.71 339.70 L826.39 339.70 L996.24 680.22 Z',
  },
],
```

### 6.5 Product 319 — Multi-panel display (Faltdisplay) with panel cut hairlines _(showing 1 of 3 views)_

`blueLineArea` array of 1 mm wide rects = panel cuts, offsets in mm from the printable area top-left. `margin` = bleed (Beschnitt) only.

```ts
319: [
  {
    name: 'full print dataformat 4032 x 2236',
    displayName: 'Full print',
    imageUrl: 'https://s3.eu-central-1.amazonaws.com/dropprinters-staging/printable-area-images/de/319/printable-area-1024%20%2834%29.png',
    thumbnail: 'https://s3.eu-central-1.amazonaws.com/dropprinters-staging/printable-area-images/de/91/91thumbnail.png',
    left: 416,
    top: 287,
    width: 4032,
    height: 2236,
    blueLineArea: [
      {
        left: 672,
        top: 0,
        width: 1,
        height: 2236,
      },
      {
        left: 1344,
        top: 0,
        width: 1,
        height: 2236,
      },
      {
        left: 2016,
        top: 0,
        width: 1,
        height: 2236,
      },
      {
        left: 2688,
        top: 0,
        width: 1,
        height: 2236,
      },
      {
        left: 3360,
        top: 0,
        width: 1,
        height: 2236,
      },
    ],
    dpi: 2.83,
    margin: {
      top: 5,
      left: 5,
      right: 5,
      bottom: 5,
    },
  },
],
```

### 6.6 Product 344 — Custom-size product, no margin

Custom products: NO width/height/dpi/left/top (the FE gets the size from the user). Only name, background colours, `imageUrl: ''` and `thumbnail`.

```ts
344: [
  {
    name: 'Print Area',
    backgroundColor: '#FAFAFA',
    backgroundStrokeColor: '#000000',
    imageUrl: '',
    thumbnail: 'https://s3.eu-central-1.amazonaws.com/dropprinters-staging/printable-area-images/de/139/139imgtwo.png',
  },
],
```

### 6.7 Product 1068 — Custom-size product with bleed margin, front + back

Same as above, plus `margin` in mm from the datasheet bleed. One view per printed side.

```ts
1068: [
  {
    name: 'Print Area',
    backgroundColor: '#FAFAFA',
    backgroundStrokeColor: '#000000',
    margin: {
      top: 6,
      bottom: 6,
      left: 6,
      right: 6,
    },
    imageUrl: '',
    thumbnail: 'https://s3.eu-central-1.amazonaws.com/dropprinters-staging/printable-area-images/de/272/Minimal%20Perspective%20Gray%20Panel.png',
  },
  {
    name: 'Print Area back',
    backgroundColor: '#FAFAFA',
    backgroundStrokeColor: '#000000',
    margin: {
      top: 6,
      bottom: 6,
      left: 6,
      right: 6,
    },
    imageUrl: '',
    thumbnail: 'https://s3.eu-central-1.amazonaws.com/dropprinters-staging/printable-area-images/de/272/Minimal%20Perspective%20Gray%20Panel.png',
  },
],
```

### 6.8 Product 80 — Plain flat print, no background, several sizes

Fully printable flat product: `imageUrl: ''`, no left/top (FE centres it), dpi chosen so the longest side is ~450–560 px.

```ts
80: [
  {
    name: 'front',
    imageUrl: '',
    width: 3020,
    height: 2020,
    dpi: 5,
    thumbnail: 'https://s3.eu-central-1.amazonaws.com/dropprinters-staging/printable-area-images/de/80/80_image.png',
  },
  {
    name: 'front',
    imageUrl: '',
    width: 1020,
    height: 2020,
    dpi: 6,
    thumbnail: 'https://s3.eu-central-1.amazonaws.com/dropprinters-staging/printable-area-images/de/80/80_image.png',
  },
],
```

### 6.9 Product 1335 — Brochure / book page with fold line _(showing 1 of 2 views)_

Black outline = cut edge, red = fold/spine, blue = safe area. Paths start with `M 0 0 L 0 0 M W H L W H` so their bounding box equals the full area (W×H in the same units as the path). Margin can differ per side (no bleed at the spine).

```ts
1335: [
  {
    name: 'Saddle-stitched brochure insert A4 right page, variant 459343',
    displayName: 'A4 right page',
    imageUrl: '',
    thumbnail: 'https://s3.eu-central-1.amazonaws.com/dropprinters-staging/printable-area-images/de/560/560-printable-area-1024.png',
    width: 210,
    height: 297,
    dpi: 45,
    margin: {
      top: 3,
      bottom: 3,
      left: 0,
      right: 3,
    },
    blackLineArea: [
      {
        path: 'M 0 0 L 0 0 M 210 297 L 210 297 M 0 0 h 210 v 297 h -210 Z',
        strokeDashArray: [],
        strokeWidth: 0.2,
      },
    ],
    redLineArea: [
      {
        path: 'M 0 0 L 0 0 M 210 297 L 210 297 M 0 0 V 297',
      },
    ],
    blueLineArea: [
      {
        path: 'M 0 0 L 0 0 M 210 297 L 210 297 M 5 5 h 200 v 287 h -200 Z',
      },
    ],
  },
],
```

### 6.10 Product 66 — Board with eyelets (black outline, blue safe box, red eyelet holes, overlayImage markers) _(showing 2 of 20 views; overlayImage trimmed to 2 items)_

`overlayImage` draws grey/white eyelet markers on top (trimmed here to 2 items; real entry has one pair per eyelet). Red path circles = eyelet holes. Eyelet variant is a second view of the same board.

```ts
66: [
  {
    name: 'A1 Board',
    displayName: 'Plain board',
    imageUrl: '',
    thumbnail: 'https://s3.eu-central-1.amazonaws.com/dropprinters-staging/printable-area-images/de/66/printable-area-1024%20-%202026-11-23T141526.425.png',
    width: 594,
    height: 840,
    dpi: 16,
    margin: {
      top: 6,
      bottom: 6,
      left: 6,
      right: 6,
    },
    blackLineArea: [
      {
        path: 'M 0 0 L 0 0 M 594 840 L 594 840 M 0 0 h 594 v 840 h -594 Z',
        strokeDashArray: [],
        strokeWidth: 0.2,
      },
    ],
    blueLineArea: [
      {
        path: 'M 0 0 L 0 0 M 594 840 L 594 840 M 580 14 L 580 826 L 14 826 L 14 14 L 580 14 Z',
      },
    ],
  },
  {
    name: 'A1 Board with eyelets',
    displayName: 'Eyelets',
    imageUrl: '',
    thumbnail: 'https://s3.eu-central-1.amazonaws.com/dropprinters-staging/printable-area-images/de/66/printable-area-1024%20-%202026-11-23T141526.425.png',
    width: 594,
    height: 840,
    dpi: 16,
    margin: {
      top: 6,
      bottom: 6,
      left: 6,
      right: 6,
    },
    blackLineArea: [
      {
        path: 'M 0 0 L 0 0 M 594 840 L 594 840 M 0 0 h 594 v 840 h -594 Z',
        strokeDashArray: [],
        strokeWidth: 0.2,
      },
    ],
    redLineArea: [
      {
        path: 'M 0 0 L 0 0 M 594 840 L 594 840 M 12.5 25 a 12.5 12.5 0 1 0 25 0 a 12.5 12.5 0 1 0 -25 0 Z M 556.5 25 a 12.5 12.5 0 1 0 25 0 a 12.5 12.5 0 1 0 -25 0 Z M 556.5 815 a 12.5 12.5 0 1 0 25 0 a 12.5 12.5 0 1 0 -25 0 Z M 12.5 815 a 12.5 12.5 0 1 0 25 0 a 12.5 12.5 0 1 0 -25 0 Z M 20 25 a 5 5 0 1 0 10 0 a 5 5 0 1 0 -10 0 Z M 564 25 a 5 5 0 1 0 10 0 a 5 5 0 1 0 -10 0 Z M 564 815 a 5 5 0 1 0 10 0 a 5 5 0 1 0 -10 0 Z M 20 815 a 5 5 0 1 0 10 0 a 5 5 0 1 0 -10 0 Z',
      },
    ],
    overlayImage: [
      {
        left: 12.5,
        top: 12.5,
        width: 25,
        height: 25,
        dpi: 16,
        color: '#CBCBCB',
        path: 'M 0 12.5 a 12.5 12.5 0 1 0 25 0 a 12.5 12.5 0 1 0 -25 0 Z',
      },
      {
        left: 20,
        top: 20,
        width: 10,
        height: 10,
        dpi: 16,
        color: '#FFFFFF',
        path: 'M 0 5 a 5 5 0 1 0 10 0 a 5 5 0 1 0 -10 0 Z',
      },
    ],
    blueLineArea: [
      {
        path: 'M 0 0 L 0 0 M 594 840 L 594 840 M 579.1411 49.4828 L 577.5181 50.0936 L 575.8587 50.597 L 574.1699 50.9908 L 572.4589 51.2733 L 570.7332 51.4433 L 569 51.5 L 567.2668 51.4433 L 565.5411 51.2733 L 563.8301 50.9908 L 562.1413 50.597 L 560.4819 50.0936 L 558.8589 49.4828 L 557.2793 48.7671 L 555.75 47.9497 L 554.2774 47.0339 L 552.8678 46.0239 L 551.5273 44.9238 L 550.2617 43.7383 L 549.0762 42.4727 L 547.9761 41.1322 L 546.9661 39.7226 L 546.0503 38.25 L 545.2329 36.7207 L 544.5172 35.1411 L 543.9064 33.5181 L 543.403 31.8587 L 543.0092 30.1699 L 542.7267 28.4589 L 542.5567 26.7332 L 542.5 25 L 542.5567 23.2668 L 542.7267 21.5411 L 543.0092 19.8301 L 543.403 18.1413 L 543.9064 16.4819 L 544.5172 14.8589 L 544.9063 14 L 49.0937 14 L 49.4828 14.8589 L 50.0936 16.4819 L 50.597 18.1413 L 50.9908 19.8301 L 51.2733 21.5411 L 51.4433 23.2668 L 51.5 25 L 51.4433 26.7332 L 51.2733 28.4589 L 50.9908 30.1699 L 50.597 31.8587 L 50.0936 33.5181 L 49.4828 35.1411 L 48.7671 36.7207 L 47.9497 38.25 L 47.0339 39.7226 L 46.0239 41.1322 L 44.9238 42.4727 L 43.7383 43.7383 L 42.4727 44.9238 L 41.1322 46.0239 L 39.7226 47.0339 L 38.25 47.9497 L 36.7207 48.7671 L 35.1411 49.4828 L 33.5181 50.0936 L 31.8587 50.597 L 30.1699 50.9908 L 28.4589 51.2733 L 26.7332 51.4433 L 25 51.5 L 23.2668 51.4433 L 21.5411 51.2733 L 19.8301 50.9908 L 18.1413 50.597 L 16.4819 50.0936 L 14.8589 49.4828 L 14 49.0937 L 14 790.9063 L 14.8589 790.5172 L 16.4819 789.9064 L 18.1413 789.403 L 19.8301 789.0092 L 21.5411 788.7267 L 23.2668 788.5567 L 25 788.5 L 26.7332 788.5567 L 28.4589 788.7267 L 30.1699 789.0092 L 31.8587 789.403 L 33.5181 789.9064 L 35.1411 790.5172 L 36.7207 791.2329 L 38.25 792.0503 L 39.7226 792.9661 L 41.1322 793.9761 L 42.4727 795.0762 L 43.7383 796.2617 L 44.9238 797.5273 L 46.0239 798.8678 L 47.0339 800.2774 L 47.9497 801.75 L 48.7671 803.2793 L 49.4828 804.8589 L 50.0936 806.4819 L 50.597 808.1413 L 50.9908 809.8301 L 51.2733 811.5411 L 51.4433 813.2668 L 51.5 815 L 51.4433 816.7332 L 51.2733 818.4589 L 50.9908 820.1699 L 50.597 821.8587 L 50.0936 823.5181 L 49.4828 825.1411 L 49.0937 826 L 544.9063 826 L 544.5172 825.1411 L 543.9064 823.5181 L 543.403 821.8587 L 543.0092 820.1699 L 542.7267 818.4589 L 542.5567 816.7332 L 542.5 815 L 542.5567 813.2668 L 542.7267 811.5411 L 543.0092 809.8301 L 543.403 808.1413 L 543.9064 806.4819 L 544.5172 804.8589 L 545.2329 803.2793 L 546.0503 801.75 L 546.9661 800.2774 L 547.9761 798.8678 L 549.0762 797.5273 L 550.2617 796.2617 L 551.5273 795.0762 L 552.8678 793.9761 L 554.2774 792.9661 L 555.75 792.0503 L 557.2793 791.2329 L 558.8589 790.5172 L 560.4819 789.9064 L 562.1413 789.403 L 563.8301 789.0092 L 565.5411 788.7267 L 567.2668 788.5567 L 569 788.5 L 570.7332 788.5567 L 572.4589 788.7267 L 574.1699 789.0092 L 575.8587 789.403 L 577.5181 789.9064 L 579.1411 790.5172 L 580 790.9063 L 580 49.0937 L 579.1411 49.4828 Z',
      },
    ],
  },
],
```

### 6.11 Product 89 — Banner / large format with fold lines and a safe box _(showing 1 of 2 views)_

`blueLineArea: { width, height }` (no left/top) = safe box centred inside the area (inset = Sicherheitsabstand). `redLineArea` rects = fold/hem lines, 5 mm wide, offsets in mm.

```ts
89: [
  {
    name: 'front 3705 x 2265 mm',
    displayName: 'Front',
    imageUrl: '',
    left: 411,
    backgroundColor: 'transparent',
    backgroundStrokeColor: '#000000',
    top: 291,
    thumbnail: 'https://s3.eu-central-1.amazonaws.com/dropprinters-staging/printable-area-images/de/1434/1434_thumbnail.png',
    width: 3705,
    height: 2265,
    dpi: 3.13,
    margin: {
      top: 25,
      bottom: 25,
      left: 25,
      right: 25,
    },
    blueLineArea: {
      width: 3505,
      height: 2065,
    },
    redLineArea: [
      {
        left: 55,
        top: 0,
        width: 5,
        height: 2265,
      },
      {
        left: 355,
        top: 0,
        width: 5,
        height: 2265,
      },
      {
        left: 3350,
        top: 0,
        width: 5,
        height: 2265,
      },
      {
        left: 3650,
        top: 0,
        width: 5,
        height: 2265,
      },
    ],
  },
],
```

### 6.12 Product 2927 — Shaped flat product, no background image (bean bag panel)

`path` gives the cut shape, `blueLineArea` path = safe line inset from the cut. No `imageUrl`; `backgroundColor` fills the canvas.

```ts
2927: [
  {
    name: 'bean bag panel 370 x 350 mm',
    displayName: 'Bean bag panel',
    imageUrl: '',
    width: 370,
    height: 350,
    dpi: 22,
    thumbnail: 'https://s3.eu-central-1.amazonaws.com/dropprinters-staging/printable-area-images/de/2927/2927-printable-area-1024.png',
    margin: {
      top: 10,
      bottom: 10,
      left: 10,
      right: 10,
    },
    path: 'M 0 0 L 0 0 M 3700 3500 L 3700 3500 M 1850 0 L 0 1205 L 700 3500 L 3000 3500 L 3700 1205 L 1850 0 Z',
    backgroundColor: '#FAFAFA',
    backgroundPaths: [],
    redLineArea: [
      {
        path: 'M 0 0 L 0 0 M 3700 3500 L 3700 3500',
      },
    ],
    blueLineArea: [
      {
        path: 'M 0 0 L 0 0 M 3700 3500 L 3700 3500 M 763 3365 L 125 1274 L 122 1264 L 118 1248 L 131 1240 L 149 1228 L 1828 134 L 1837 129 L 1850 120 L 1863 129 L 1881 140 L 3560 1234 L 3569 1240 L 3582 1248 L 3578 1264 L 3572 1283 L 2934 3375 L 2931 3385 L 2926 3400 L 2910 3400 L 2889 3400 L 800 3400 L 790 3400 L 774 3400 L 769 3385',
      },
    ],
  },
],
```

### 6.13 Product 69 — Flag on a background image with shape, white end-format and red bleed paths _(showing 1 of 2 views)_

`whiteLineArea`/`redLineArea` objects carry their own `width`/`height` in mm plus a path; they are scaled relative to the main area width/height.

```ts
69: [
  {
    name: 'flag 8.0 m',
    displayName: 'Flag',
    width: 990,
    height: 4210,
    left: 417,
    imageUrl: 'https://s3.eu-central-1.amazonaws.com/dropprinters-staging/printable-area-images/de/69/69-printable-area-1024.png',
    top: 259,
    dpi: 2.7,
    path: 'M 454 805 L 454 295 C 454 195, 477 151, 525 116 C 557 93, 592 72, 625 57 L 625 810 L 454 825 Z',
    whiteLineArea: {
      width: 770,
      height: 3900,
      path: 'M 406 875 L 406 310 C 406 220, 477 151, 604 112 L 614 110 L 614 859 L 406 875',
    },
    redLineArea: {
      width: 850,
      height: 4000,
      path: 'M 388 895 L 388 305 C 388 205, 466 133, 607 92 L 632 86 L 632 877 L 388 895 Z',
    },
  },
],
```
