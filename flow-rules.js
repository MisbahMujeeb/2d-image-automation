/* Shared product-flow rules. wizard.html and flow-rules.test.js both use this file. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FlowRules = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const CIRCLE_PATH = 'M0 0 L0 0 M100 100 L100 100 M0 50 A50 50 0 1 0 100 50 A50 50 0 1 0 0 50 Z';
  const STICKER_FILL = '• This is line art: black outlines with LIGHT GRAY fills only (about #E6E6E6). No white product fills, no bright colors, no shading.';
  const WHITE_FILL = '• This is line art: black outlines with WHITE fills only (no gray shading, no bright colors), so print designs can sit on top of it.';

  function isSticker(product, catalog) {
    const text = [product && product.name, catalog && catalog.name, catalog && catalog.category].filter(Boolean).join(' ');
    return /sticker|etikett|aufkleber/i.test(text);
  }

  /* auto: stickers are gray line art, every other product is white line art. */
  function imageStyle(selected, product, catalog) {
    if (selected && selected !== 'auto') return selected;
    return isSticker(product, catalog) ? 'sticker' : 'area';
  }

  function lineArtFill(style) {
    return style === 'sticker' ? STICKER_FILL : WHITE_FILL;
  }

  function shapeKind(v) {
    const tags = ((v && v.optionTags) || []).flatMap((t) => [t.option, ...(t.values || [])]);
    const text = [v && v.name, v && v.displayName, v && v.reason, ...tags].join(' ').toLowerCase();
    if (/\b(oval|ovale|ellipse|ellips)\b/.test(text)) return 'oval';
    if (/\b(rund|runde|rundes|round|kreis|circle|rounded)\b/.test(text) && !/ecken|corner/.test(text)) return 'rounded';
    return '';
  }

  function ovalPath(w, h) {
    const known = w > 0 && h > 0;
    const W = known ? w : 100;
    const H = known ? h : 60;
    const rx = W / 2;
    const ry = H / 2;
    return `M0 0 L0 0 M${W} ${H} L${W} ${H} M0 ${ry} A${rx} ${ry} 0 1 0 ${W} ${ry} A${rx} ${ry} 0 1 0 0 ${ry} Z`;
  }

  function isRoundWrap(v, productName) {
    if (isGarmentSpot(v)) return false; // "Left sleeve" on a shirt is a garment part, not a packaging sleeve
    const tags = ((v && v.optionTags) || []).flatMap((t) => [t.option, ...(t.values || [])]);
    const text = [productName, v && v.name, v && v.displayName, v && v.reason, ...tags].join(' ').toLowerCase();
    return /\bwrap\b|umwicklung|banderole|\bsleeve\b|wickel|rundum|umlauf/.test(text)
      || (/banner/.test(text) && /wrap|around|rundum|umlauf|um die|um den|um das/.test(text));
  }

  function printIsCircle(v) {
    const w = Number(v && v.widthMm);
    const h = Number(v && v.heightMm);
    if (!(w > 0 && h > 0)) return false;
    return Math.max(w, h) / Math.min(w, h) <= 1.2;
  }

  /* The model flagged a circle itself (datasheet says round / rounded / diameter): trust it only for a square-ish print area
     with no corner radius and no path, so a rounded-corner square never becomes a circle. */
  function flaggedCircle(v, entry) {
    if (!(v && v.rounded === true) || !printIsCircle(v) || entry.path) return false;
    if (Number(v.borderRadius) > 0 || Number(entry.borderRadius) > 0) return false;
    const text = [v.name, v.displayName, v.reason].join(' ').toLowerCase();
    return !/ecken|corner/.test(text);
  }

  function withShape(v, entry, productName) {
    if (v && v.layoutImage) {
      // A circular print area on a layout image (e.g. a round carry case, 190 x 190 mm) is still round.
      if (printIsCircle(v) && !entry.path && (shapeKind(v) === 'rounded' || flaggedCircle(v, entry))) entry.rounded = true;
      else delete entry.rounded;
      return entry;
    }
    if (isRoundWrap(v, productName)) {
      entry.imageUrl = '';
      delete entry.rounded;
      delete entry.left;
      delete entry.top;
      return entry;
    }
    const kind = shapeKind(v);
    if (v.placement === 'custom_size' && (kind === 'oval' || kind === 'rounded')) {
      entry.path = CIRCLE_PATH;
      return entry;
    }
    if (kind === 'oval' && !entry.path) entry.path = ovalPath(Number(v.widthMm), Number(v.heightMm));
    if ((kind === 'rounded' && !entry.path && printIsCircle(v)) || flaggedCircle(v, entry)) entry.rounded = true;
    else delete entry.rounded;
    return entry;
  }

  function shapeFree(s) {
    return String(s || '').toLowerCase().replace(/\b(oval|ovale|ellipse|ellips|rund|runde|rundes|round|kreis|circle|rounded)\b/g, '').replace(/\s+/g, ' ').trim();
  }

  /* Custom-size round and oval views of the same side become one view. */
  function mergeCustomRoundOval(views) {
    const out = [];
    const at = new Map();
    for (const v of views) {
      if (v.placement !== 'custom_size' || (shapeKind(v) !== 'oval' && shapeKind(v) !== 'rounded')) {
        out.push(v);
        continue;
      }
      const key = shapeFree(v.displayName) + '|' + shapeFree(v.name);
      if (!at.has(key)) {
        at.set(key, out.length);
        out.push({ ...v, optionTags: (v.optionTags || []).map((t) => ({ ...t, values: [...(t.values || [])] })) });
        continue;
      }
      const keep = out[at.get(key)];
      for (const t of v.optionTags || []) {
        let hit = (keep.optionTags || []).find((x) => String(x.option).toLowerCase() === String(t.option).toLowerCase());
        if (!hit) {
          keep.optionTags = [...(keep.optionTags || []), { option: t.option, values: [...(t.values || [])] }];
          continue;
        }
        for (const val of t.values || []) {
          if (!hit.values.some((x) => String(x).toLowerCase() === String(val).toLowerCase())) hit.values.push(val);
        }
      }
    }
    return out;
  }

  /* dpi for a print spot drawn at an angle. The model gives the box the rotated spot covers on the image
     (bw × bh canvas px). A w × h mm rectangle turned by rot degrees covers (w|cos|+h|sin|) × (w|sin|+h|cos|) mm,
     so the scale comes from that, not from the unrotated size. rot 0 → the plain min(bw/w, bh/h). */
  function boxDpi(wMm, hMm, rotDeg, bwPx, bhPx) {
    const r = (Number(rotDeg) || 0) * Math.PI / 180;
    const c = Math.abs(Math.cos(r)), s = Math.abs(Math.sin(r));
    const needW = wMm * c + hMm * s, needH = wMm * s + hMm * c;
    return Math.min(bwPx * 25.4 / needW, bhPx * 25.4 / needH);
  }

  /* The shop-owner editor (Fabric) rotates a spot around its TOP-LEFT corner while left/top is the centre of the UNROTATED box,
     so the visible centre drifts when rotation is not 0. To make the rotated spot's visible centre land on (cx, cy)
     (the measured spot on the image), move left/top by the drift. wPx/hPx = unrotated size on the canvas. */
  function rotatedAnchor(cx, cy, wPx, hPx, rotDeg) {
    const r = (Number(rotDeg) || 0) * Math.PI / 180;
    if (!r) return { left: cx, top: cy };
    const a = wPx / 2, b = hPx / 2;
    const dx = a * Math.cos(r) - b * Math.sin(r);
    const dy = a * Math.sin(r) + b * Math.cos(r);
    return { left: cx + a - dx, top: cy + b - dy };
  }

  /* Textile print spots look a little small at the measured scale, so their dpi is raised a bit
     (higher dpi = larger box on the canvas; the centre stays where it is). Change the number to tune it. */
  const TEXTILE_DPI_BOOST = 1.05;
  const TEXTILE_PRODUCT = /shirt|hemd|hemden|bluse|blusen|hoodie|sweat|polo|jacke|jacket|weste|pullover|pulli|schürze|schuerze|apron|kittel|mütze|muetze|cap\b|textil|trikot|hose\b|kleidung/i;
  function textileDpi(dpi, productName, v) {
    const textile = TEXTILE_PRODUCT.test(String(productName || '')) || isGarmentSpot(v);
    return textile ? Math.round(dpi * TEXTILE_DPI_BOOST * 100) / 100 : dpi;
  }

  /* Gray zones inside the print area of a view that sits on an image (e.g. the partly visible side parts D of a
     counter wrap). Paths are in mm of the view's width x height box, so they get the same frame prefix the sheet
     paths use. Dark first: the first backgroundPaths entry is drawn on top in the shop editor. */
  function zonePaths(v) {
    const zones = Array.isArray(v && v.grayZones) ? v.grayZones.filter((z) => z && z.path) : [];
    const w = Number(v && v.widthMm), h = Number(v && v.heightMm);
    if (!zones.length || !(w > 0 && h > 0)) return undefined;
    const frame = `M 0 0 L 0 0 M ${w} ${h} L ${w} ${h}`;
    const dark = zones.filter((z) => z.shade === 'dark'), light = zones.filter((z) => z.shade !== 'dark');
    return [...dark, ...light].map((z) => ({ path: `${frame} ${String(z.path).trim()}`, color: z.shade === 'dark' ? '#939598' : '#CBCBCB' }));
  }

  /* displayName is shown to customers: at most 2 words. Drops (brackets) and sizes first, then keeps the first 2 words. */
  function shortDisplayName(s) {
    const words = String(s || '').replace(/\([^)]*\)/g, ' ').replace(/\b\d+([.,]\d+)?\s*(x|×)\s*\d+([.,]\d+)?\s*(mm|cm)?\b/gi, ' ').split(/\s+/).filter(Boolean);
    return words.slice(0, 2).join(' ') || String(s || '').trim();
  }

  /* A print spot ON a garment (sleeve, collar, leg, hood, chest …). Never a strip or a flat sheet, however long. */
  const GARMENT_SPOT = /sleeve|\u00e4rmel|aermel|collar|kragen|nacken|\bneck|brust|chest|hood|kapuze|\bbein\b|\bleg\b|pocket|tasche|hem\b|saum/i;
  function isGarmentSpot(v) {
    if (!v || v.placement !== 'on_image' || !v.imageBox) return false;
    return GARMENT_SPOT.test([v.name, v.displayName].join(' '));
  }

  function isFlagProduct(name) {
    return /flag|fahne/i.test(String(name || ''));
  }

  /* Drop-shaped flags (Drop-Flag, Tropfen-Fahne, teardrop): the cloth is the drop outline, not a rectangle. */
  function isDropFlag(name) {
    return /drop[\s-]*flag|dropflag|tropfen|teardrop/i.test(String(name || ''));
  }

  /* Split a view path "M 0 0 L 0 0 M W H L W H <shape>" into its size and the shape; null when there is no such frame. */
  function splitFramedPath(path) {
    const m = String(path || '').match(/^\s*M\s*0[\s,]+0\s*L\s*0[\s,]+0\s*M\s*(-?[\d.]+)[\s,]+(-?[\d.]+)\s*L\s*-?[\d.]+[\s,]+-?[\d.]+\s*([\s\S]*)$/i);
    if (!m || !(Number(m[1]) > 0) || !(Number(m[2]) > 0) || !m[3].trim()) return null;
    return { W: Number(m[1]), H: Number(m[2]), d: m[3].trim() };
  }

  /* Where the drop's straight edge and top sit inside its frame, from the absolute M/L/C points of the shape (fractions 0..1). */
  function dropEdge(dropShape) {
    if (!dropShape) return { minX: 0, maxX: 1, minY: 0 };
    const nums = (String(dropShape.d).match(/[MLC]|-?\d*\.?\d+/g) || []);
    const xs = []; const ys = []; let i = 0; let cmd = '';
    const take = { M: 2, L: 2, C: 6 };
    while (i < nums.length) {
      if (/[MLC]/.test(nums[i])) cmd = nums[i++]; else if (!cmd) break;
      const n = take[cmd];
      const args = nums.slice(i, i + n).map(Number); i += n;
      if (args.length < n || args.some((x) => !Number.isFinite(x))) break;
      for (let k = 0; k < args.length; k += 2) { xs.push(args[k]); ys.push(args[k + 1]); }
    }
    if (!xs.length) return { minX: 0, maxX: 1, minY: 0 };
    return { minX: Math.min(...xs) / dropShape.W, maxX: Math.max(...xs) / dropShape.W, minY: Math.min(...ys) / dropShape.H };
  }

  function flagPoleSide(v) {
    const tags = ((v && v.optionTags) || []).flatMap((t) => [t.option, ...(t.values || [])]);
    const text = [v && v.name, v && v.displayName, ...tags].join(' ');
    return /rechts|\bright\b/i.test(text) ? 'right' : 'left';
  }

  /* Flag cloth + pole, composed in the 640×600 frame the editor uses for a background image. */
  /*
   * Datasheet layout ("sheet") views — same for every product whose datasheet is a dimensioned drawing
   * (packaging nets, labels, stickers, calendars, folders, signs …). The whole drawing is the canvas
   * (imageUrl ''), every path is in drawing mm and starts with the frame "M 0 0 L 0 0 M W H L W H".
   *
   * sheet (from Claude, all mm, origin = top-left of the drawing):
   *   widthMm, heightMm   size of the whole drawing (Datenformat / net / sheet)
   *   printArea           { left, top, width, height } = finished print window (Endformat); null = whole drawing
   *   printPath           print outline when it is not a rectangle (no frame prefix needed)
   *   bleedMm, safetyMm   from the datasheet text
   *   lines               [{ color: black|blue|red|white, path, dashed }] exactly as drawn on the sheet
   */
  const r3 = (n) => Math.round(Number(n) * 1000) / 1000;
  const num = (n) => (Number.isFinite(Number(n)) ? Number(n) : 0);

  function sheetDpi(w, h) {
    // Fit the drawing into about 760 × 480 px (what the hand-made sheet constants use).
    const dpi = Math.floor(Math.min((760 * 25.4) / w, (480 * 25.4) / h));
    return Math.max(5, Math.min(150, dpi));
  }

  function frame(W, H) {
    return `M 0 0 L 0 0 M ${r3(W)} ${r3(H)} L ${r3(W)} ${r3(H)}`;
  }

  function withFrame(path, W, H) {
    const p = String(path || '').trim().replace(/\s+/g, ' ');
    if (!p) return '';
    const f = frame(W, H);
    return p.startsWith(f) ? p : `${f} ${p}`;
  }

  function rectPath(x, y, w, h) {
    return `M ${r3(x)} ${r3(y)} h ${r3(w)} v ${r3(h)} h ${r3(-w)} Z`;
  }

  /* Move an SVG path by (dx, dy). Relative commands stay as they are. */
  function shiftPath(path, dx, dy) {
    const tokens = String(path || '').match(/[a-df-z]|-?(?:\d*\.\d+|\d+)(?:e-?\d+)?/gi) || [];
    const size = { M: 2, L: 2, T: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, A: 7, Z: 0 };
    const out = [];
    let cmd = '';
    let i = 0;
    while (i < tokens.length) {
      if (/[a-z]/i.test(tokens[i])) cmd = tokens[i++];
      const key = cmd.toUpperCase();
      const n = size[key];
      if (n === undefined) break;
      const args = tokens.slice(i, i + n).map(Number);
      i += n;
      // A leading "m" is absolute in SVG.
      if (cmd === key || (cmd === 'm' && !out.length)) {
        if (key === 'H') args[0] += dx;
        else if (key === 'V') args[0] += dy;
        else if (key === 'A') { args[5] += dx; args[6] += dy; }
        else for (let k = 0; k < args.length; k += 2) { args[k] += dx; args[k + 1] += dy; }
      }
      out.push([out.length ? cmd : cmd.toUpperCase(), ...args.map(r3)].join(' '));
      if (n === 0) cmd = '';
    }
    return out.join(' ');
  }

  /*
   * Folding boxes: every part of the net that is not a print panel is light gray, so nothing has to be traced.
   * White panels on top of the whole cut outline in light gray (first entry = on top in the shop editor).
   * Dark gray flaps stay in backgroundPath, which the editor draws above these.
   */
  function foldingLayers(v) {
    const W = num(v && v.widthMm);
    const H = num(v && v.heightMm);
    if (!(W > 0 && H > 0) || !v.path || !v.panelPath) return null;
    return [
      { path: withFrame(v.panelPath, W, H), color: '#FFFFFF' },
      { path: withFrame(v.path, W, H), color: '#CBCBCB' },
    ];
  }

  function sheetEntry(v, opts) {
    const o = opts || {};
    const s = v.sheet || {};
    let W = num(s.widthMm);
    let H = num(s.heightMm);
    if (!(W > 0 && H > 0)) return null;
    const bleed = Math.max(0, num(s.bleedMm));
    const safety = Math.max(0, num(s.safetyMm));
    const pa = s.printArea && num(s.printArea.width) > 0 && num(s.printArea.height) > 0
      ? { left: num(s.printArea.left), top: num(s.printArea.top), width: num(s.printArea.width), height: num(s.printArea.height) }
      : null;
    // Print window smaller than the drawing (with 1 mm tolerance, plus bleed) → window mode.
    const windowed = !!pa && (pa.width + 2 * bleed < W - 1 || pa.height + 2 * bleed < H - 1);
    let shaped = String(s.printPath || '').trim();
    let drawn = Array.isArray(s.lines) ? s.lines : [];
    let fills = Array.isArray(s.fills) ? s.fills : [];

    // Whole drawing printable: width × height is the Endformat; the bleed around it is the margin, not part of the size.
    if (!windowed) {
      let end = pa;
      if (!end && bleed > 0 && Math.abs(W - num(v.widthMm) - 2 * bleed) < 0.5 && Math.abs(H - num(v.heightMm) - 2 * bleed) < 0.5) {
        end = { left: bleed, top: bleed, width: num(v.widthMm), height: num(v.heightMm) };
      }
      if (end && (end.width < W || end.height < H)) {
        W = end.width;
        H = end.height;
        shaped = shiftPath(shaped, -end.left, -end.top);
        drawn = drawn.map((ln) => ({ ...ln, path: shiftPath(ln && ln.path, -end.left, -end.top) }));
        fills = fills.map((a) => ({ ...a, path: shiftPath(a && a.path, -end.left, -end.top) }));
      }
    }
    const dpi = sheetDpi(W, H);
    const f = frame(W, H);

    const lines = { blackLineArea: [], blueLineArea: [], redLineArea: [], whiteLineArea: [] };
    // Small sheets (labels, cards) keep a hairline; a large template (paper bag net, 1 m wide) would be invisible at 0.2 px,
    // so it uses the editor's default width and dashes the inner black details.
    const large = Math.max(W, H) >= 300;
    const black = (path, dashed) => lines.blackLineArea.push(large
      ? { path, strokeDashArray: dashed ? [2, 2] : [] }
      : { path, strokeDashArray: [], strokeWidth: 0.2 });
    // Whole drawing with a real shape (round, oval, rounded, die-cut): the outline IS the shape path, no square box around it.
    if (windowed || !shaped) black(`${f} M 0 0 H ${r3(W)} V ${r3(H)} H 0 Z`);

    let name = String(v.name || '').trim();
    if (o.variantId && !new RegExp(`\\bvariant ${o.variantId}\\b`).test(name)) name = `${name}, variant ${o.variantId}`;

    const entry = { name, displayName: v.displayName, imageUrl: '', thumbnail: o.thumbnail, width: r3(W), height: r3(H), dpi };

    if (windowed) {
      // Print window inside a larger drawing (box front, label field, …): path = window + bleed,
      // everything outside it is gray, overlayPrintableArea is the finished window.
      const x0 = Math.max(0, pa.left - bleed);
      const y0 = Math.max(0, pa.top - bleed);
      const x1 = Math.min(W, pa.left + pa.width + bleed);
      const y1 = Math.min(H, pa.top + pa.height + bleed);
      entry.centerPlaceholderOnPath = true;
      entry.margin = { top: 0, bottom: 0, left: 0, right: 0 };
      entry.path = shaped ? withFrame(shaped, W, H) : `${f} ${rectPath(x0, y0, x1 - x0, y1 - y0)}`;
      entry.backgroundColor = '#FFFFFF';
      entry.backgroundStrokeColor = '#000000';
      entry.backgroundStrokeWidth = 1;
      black(shaped ? withFrame(shaped, W, H) : `${f} ${rectPath(pa.left, pa.top, pa.width, pa.height)}`);
      if (!shaped) {
        const gray = [
          [0, 0, x0, H],
          [x1, 0, W - x1, H],
          [x0, 0, x1 - x0, y0],
          [x0, y1, x1 - x0, H - y1],
        ].filter(([, , w, h]) => w > 0.01 && h > 0.01);
        entry.backgroundPaths = gray.map(([x, y, w, h]) => ({ path: `${f} ${rectPath(x, y, w, h)}`, color: '#E5E5E5' }));
      }
      const box = { width: r3(pa.width), height: r3(pa.height), left: r3(pa.left), top: r3(pa.top), dpi };
      entry.overlayPrintableArea = { ...box, boundary: { ...box } };
    } else {
      // The whole drawing is printable (label, sticker, card, calendar sheet …).
      entry.margin = { top: bleed, bottom: bleed, left: bleed, right: bleed };
      entry.backgroundColor = 'transparent';
      if (!shaped) { // a box border only for a true rectangle; a shape is outlined by its path
        entry.backgroundStrokeColor = '#000000';
        entry.backgroundStrokeWidth = 1;
      }
      if (shaped) {
        entry.path = withFrame(shaped, W, H);
        black(entry.path);
      }
    }

    // Gray areas drawn on the datasheet itself (flaps, side walls …), on top of the plain gray outside the window.
    const shades = { light: '#CBCBCB', dark: '#939598' };
    const marked = fills
      .map((a) => ({ path: withFrame(a && a.path, W, H), color: shades[a && a.shade] }))
      .filter((a) => a.path && a.color)
      .sort((a, b) => (a.color === shades.dark ? 0 : 1) - (b.color === shades.dark ? 0 : 1));
    // The shop editor draws backgroundPaths so that the first one is on top.
    if (marked.length) entry.backgroundPaths = [...marked, ...(entry.backgroundPaths || [])];

    for (const ln of drawn) {
      const key = `${String(ln && ln.color || '').toLowerCase()}LineArea`;
      const path = withFrame(ln && ln.path, W, H);
      if (!path || !lines[key]) continue;
      if (lines[key].some((x) => x.path === path)) continue;
      if (key === 'blackLineArea') black(path, ln.dashed !== false);
      else lines[key].push(ln.dashed === false ? { path, strokeDashArray: [] } : { path });
    }
    // Safety distance stated in the text but not drawn: blue inset around the print window / drawing.
    if (safety > 0 && !lines.blueLineArea.length && !shaped) {
      const b = windowed ? pa : { left: 0, top: 0, width: W, height: H };
      if (b.width > 2 * safety && b.height > 2 * safety) {
        lines.blueLineArea.push({ path: `${f} ${rectPath(b.left + safety, b.top + safety, b.width - 2 * safety, b.height - 2 * safety)}` });
      }
    }
    const overlay = entry.overlayPrintableArea;
    delete entry.overlayPrintableArea;
    for (const [k, arr] of Object.entries(lines)) if (arr.length) entry[k] = arr;
    if (overlay) entry.overlayPrintableArea = overlay;
    return entry;
  }

  function flagScene(widthMm, heightMm, side, dropPath) {
    const VW = 640;
    const VH = 600;
    const pad = 36;
    const poleW = 10;
    const drop = splitFramedPath(dropPath);
    // A drop flag hangs along its straight edge: the pole touches that edge and sticks out only a little.
    const poleAbove = drop ? 0 : 28;
    const poleBelow = drop ? 70 : 90;
    const aspect = widthMm / heightMm;
    const slotW = VW - pad * 2 - poleW;
    const slotH = VH - pad * 2 - poleAbove - poleBelow;
    let fw;
    let fh;
    if (slotW / slotH > aspect) {
      fh = slotH;
      fw = Math.round(fh * aspect);
    } else {
      fw = slotW;
      fh = Math.round(fw / aspect);
    }
    const blockW = fw + poleW;
    const x0 = Math.round((VW - blockW) / 2);
    const y0 = Math.round(pad + poleAbove + (slotH - fh) / 2);
    const poleLeft = side !== 'right';
    const flagX = poleLeft ? x0 + poleW : x0;
    const edge = dropEdge(drop);
    const poleX = drop ? (poleLeft ? flagX + edge.minX * fw + 1 : flagX + fw - edge.minX * fw - 1) : poleLeft ? x0 + poleW / 2 : x0 + fw + poleW / 2;
    // Drop flag: the pole is the dark sleeve along the straight edge (starts where the top arc ends), nothing sticks out above.
    const poleTop = drop ? y0 + Math.round(fh * (edge.minY + 0.12)) : y0 - poleAbove;
    const poleBottom = y0 + fh + poleBelow;
    const cloth = drop
      ? `<path d="${drop.d}" transform="translate(${flagX} ${y0}) scale(${fw / drop.W} ${fh / drop.H})${poleLeft ? '' : ` translate(${drop.W} 0) scale(-1 1)`}" fill="#ffffff" stroke="#111" stroke-width="2" vector-effect="non-scaling-stroke"/>`
      : `<rect x="${flagX}" y="${y0}" width="${fw}" height="${fh}" fill="#ffffff" stroke="#111" stroke-width="2"/>`;
    const svg = [
      `<svg xmlns="http://www.w3.org/2000/svg" width="${VW}" height="${VH}" viewBox="0 0 ${VW} ${VH}">`,
      '<rect width="100%" height="100%" fill="#ffffff"/>',
      cloth,
      `<line x1="${poleX}" y1="${poleTop}" x2="${poleX}" y2="${poleBottom}" stroke="#111" stroke-width="${drop ? 5 : 4}" stroke-linecap="butt"/>`,
      drop ? '' : `<circle cx="${poleX}" cy="${poleTop - 6}" r="6" fill="#111"/>`,
      // A drop flag hangs along its straight edge on the pole: no cross boom on top. It stands on a cross foot.
      drop
        ? `<path d="M ${poleX - 34} ${poleBottom + 10} Q ${poleX - 16} ${poleBottom - 6} ${poleX} ${poleBottom - 2} Q ${poleX + 16} ${poleBottom - 6} ${poleX + 34} ${poleBottom + 10} M ${poleX - 18} ${poleBottom + 16} L ${poleX} ${poleBottom - 1} L ${poleX + 18} ${poleBottom + 16}" fill="none" stroke="#111" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`
        : `<line x1="${poleX}" y1="${y0}" x2="${poleLeft ? flagX + fw : flagX}" y2="${y0}" stroke="#111" stroke-width="4"/>`,
      '</svg>',
    ].join('');
    return {
      svg,
      viewW: VW,
      viewH: VH,
      flagX,
      flagY: y0,
      flagW: fw,
      flagH: fh,
      poleBottom,
      left: Math.round(80 + flagX + fw / 2),
      top: Math.round(y0 + fh / 2),
      dpi: Math.round((fw * 25.4 / widthMm) * 100) / 100,
    };
  }

  return {
    CIRCLE_PATH,
    STICKER_FILL,
    WHITE_FILL,
    isSticker,
    imageStyle,
    lineArtFill,
    shapeKind,
    ovalPath,
    withShape,
    isRoundWrap,
    printIsCircle,
    mergeCustomRoundOval,
    isFlagProduct,
    isDropFlag,
    dropEdge,
    splitFramedPath,
    isGarmentSpot,
    boxDpi,
    rotatedAnchor,
    zonePaths,
    shortDisplayName,
    textileDpi,
    TEXTILE_DPI_BOOST,
    flagPoleSide,
    flagScene,
    sheetDpi,
    sheetEntry,
    foldingLayers,
  };
});
