import json, re, sys
SRC = sys.argv[1] if len(sys.argv) > 1 else '.cache/by-product.json'
bp = json.load(open(SRC))

def ts(v, ind=0):
    p = '  ' * ind
    if isinstance(v, dict):
        if not v: return '{}'
        items = []
        for k, x in v.items():
            key = k if re.match(r'^[A-Za-z_]\w*$', k) else json.dumps(k)
            items.append(f"{p}  {key}: {ts(x, ind+1)},")
        return '{\n' + '\n'.join(items) + f'\n{p}}}'
    if isinstance(v, list):
        if not v: return '[]'
        if all(isinstance(x, (int, float)) for x in v): return '[' + ', '.join(map(str, v)) + ']'
        return '[\n' + '\n'.join(f"{p}  {ts(x, ind+1)}," for x in v) + f'\n{p}]'
    if isinstance(v, str):
        v = re.sub(r'\s*\n\s*', ' ', v).strip()
        return "'" + v.replace("\\", "\\\\").replace("'", "\\'") + "'"
    if isinstance(v, bool): return 'true' if v else 'false'
    return json.dumps(v)

def pick(pid, views=None, trim_overlay=None):
    vs = bp[pid]
    vs = [vs[i] for i in views] if views else vs
    if trim_overlay:
        vs = [dict(v, overlayImage=v['overlayImage'][:trim_overlay]) if 'overlayImage' in v else v for v in vs]
    return vs

EX = [
 ('1233', None, None, 'Textile / apparel on a background image, several sizes',
  'Background image = the product photo/2D drawing (`imageUrl`). Each view is one printable spot on that image. `left`/`top` = centre of the spot on the 800×600 canvas; `dpi` is chosen so `width`/`height` mm cover the right pixel size on the drawing. Small vs large print = same centre, different mm size and dpi.'),
 ('3203', None, None, 'Bag with handles: rotated strips on a background image',
  'Narrow areas follow the handles, so `rotation` (degrees) is used. Each handle is its own view with its own centre and dpi.'),
 ('1192', None, None, 'Round spot on a background image',
  '`rounded: true` makes the printable area a circle/ellipse inside its width × height box.'),
 ('3837', None, None, 'Non-rectangular shape on a background image (umbrella segment)',
  '`path` defines the printable shape. The path bounding box is stretched to `width`×`height` mm at `dpi`, centred at `left`/`top`.'),
 ('319', [0], None, 'Multi-panel display (Faltdisplay) with panel cut hairlines',
  '`blueLineArea` array of 1 mm wide rects = panel cuts, offsets in mm from the printable area top-left. `margin` = bleed (Beschnitt) only.'),
 ('344', None, None, 'Custom-size product, no margin',
  'Custom products: NO width/height/dpi/left/top (the FE gets the size from the user). Only name, background colours, `imageUrl: \'\'` and `thumbnail`.'),
 ('1068', None, None, 'Custom-size product with bleed margin, front + back',
  'Same as above, plus `margin` in mm from the datasheet bleed. One view per printed side.'),
 ('80', None, None, 'Plain flat print, no background, several sizes',
  'Fully printable flat product: `imageUrl: \'\'`, no left/top (FE centres it), dpi chosen so the longest side is ~450–560 px.'),
 ('1335', [0], None, 'Brochure / book page with fold line',
  'Black outline = cut edge, red = fold/spine, blue = safe area. Paths start with `M 0 0 L 0 0 M W H L W H` so their bounding box equals the full area (W×H in the same units as the path). Margin can differ per side (no bleed at the spine).'),
 ('66', [0, 1], 2, 'Board with eyelets (black outline, blue safe box, red eyelet holes, overlayImage markers)',
  '`overlayImage` draws grey/white eyelet markers on top (trimmed here to 2 items; real entry has one pair per eyelet). Red path circles = eyelet holes. Eyelet variant is a second view of the same board.'),
 ('89', [0], None, 'Banner / large format with fold lines and a safe box',
  '`blueLineArea: { width, height }` (no left/top) = safe box centred inside the area (inset = Sicherheitsabstand). `redLineArea` rects = fold/hem lines, 5 mm wide, offsets in mm.'),
 ('2927', None, None, 'Shaped flat product, no background image (bean bag panel)',
  '`path` gives the cut shape, `blueLineArea` path = safe line inset from the cut. No `imageUrl`; `backgroundColor` fills the canvas.'),
 ('69', [0], None, 'Flag on a background image with shape, white end-format and red bleed paths',
  '`whiteLineArea`/`redLineArea` objects carry their own `width`/`height` in mm plus a path; they are scaled relative to the main area width/height.'),
]

out = []
out.append('''# Printable-area constants — reference for the product wizard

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
''')
for i, (pid, views, trim, title, why) in enumerate(EX, 1):
    vs = pick(pid, views, trim)
    note = []
    if views and len(views) < len(bp[pid]): note.append(f'showing {len(views)} of {len(bp[pid])} views')
    if trim: note.append(f'overlayImage trimmed to {trim} items')
    out.append(f'### 6.{i} Product {pid} — {title}' + (f" _({'; '.join(note)})_" if note else '') + '\n')
    out.append(why + '\n')
    out.append('```ts\n' + f'{pid}: ' + ts(vs) + ',\n```\n')
sys.stdout.write('\n'.join(out))
