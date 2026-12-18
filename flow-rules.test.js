const test = require('node:test');
const assert = require('node:assert/strict');
const rules = require('./flow-rules');

test('stickers get light-gray line art; other products stay white', () => {
  const sticker = { name: 'Etiketten auf Rolle im Wunschformat' };
  const roll = { name: 'Flaschenetiketten auf Rolle' };
  const box = { name: 'Faltschachtel' };
  assert.equal(rules.imageStyle('auto', sticker, null), 'sticker');
  assert.equal(rules.imageStyle('auto', roll, { category: 'Aufkleber' }), 'sticker');
  assert.equal(rules.imageStyle('auto', box, { name: 'Folding box' }), 'area');
  assert.match(rules.lineArtFill('sticker'), /LIGHT GRAY/);
  assert.match(rules.lineArtFill('area'), /WHITE fills/);
  assert.equal(rules.lineArtFill('area').includes('LIGHT GRAY'), false);
});

test('a manual image style is kept for every product', () => {
  assert.equal(rules.imageStyle('thumb', { name: 'Etiketten' }, null), 'thumb');
  assert.equal(rules.imageStyle('area', { name: 'Aufkleber' }, null), 'area');
});

test('custom-size round and oval become one circle path, not the rounded key', () => {
  const round = {
    placement: 'custom_size', name: 'Front rund', displayName: 'Front',
    optionTags: [{ option: 'Ausführung', values: ['rund'] }],
  };
  const oval = {
    placement: 'custom_size', name: 'Front oval', displayName: 'Front',
    optionTags: [{ option: 'Ausführung', values: ['oval'] }],
  };
  const merged = rules.mergeCustomRoundOval([round, oval]);
  assert.equal(merged.length, 1);
  const values = merged[0].optionTags[0].values.map((v) => v.toLowerCase());
  assert.deepEqual(values.sort(), ['oval', 'rund']);
  const entry = rules.withShape(merged[0], { name: 'Front' });
  assert.equal(entry.path, rules.CIRCLE_PATH);
  assert.equal(entry.rounded, undefined);
});

test('custom-size rectangle is left unchanged', () => {
  const rect = { placement: 'custom_size', name: 'Front', displayName: 'Front', optionTags: [{ option: 'Ausführung', values: ['rechteck'] }] };
  const entry = rules.withShape(rect, { name: 'Front', backgroundColor: '#FAFAFA' });
  assert.equal(entry.path, undefined);
  assert.equal(entry.rounded, undefined);
  assert.equal(entry.backgroundColor, '#FAFAFA');
  assert.equal(rules.mergeCustomRoundOval([rect]).length, 1);
});

test('fixed-size round stays rounded and fixed-size oval keeps its own ellipse', () => {
  const round = rules.withShape(
    { placement: 'flat', name: 'Front', displayName: 'Front', widthMm: 50, heightMm: 50, optionTags: [{ option: 'Form', values: ['rund'] }] },
    { name: 'Front' },
  );
  assert.equal(round.rounded, true);
  assert.equal(round.path, undefined);

  const oval = rules.withShape(
    { placement: 'flat', name: 'Front', displayName: 'Front', widthMm: 90, heightMm: 50, optionTags: [{ option: 'Form', values: ['oval'] }] },
    { name: 'Front' },
  );
  assert.equal(oval.rounded, undefined);
  assert.match(oval.path, /M90 50/);
  assert.notEqual(oval.path, rules.CIRCLE_PATH);
});

test('a flag background is the cloth plus a pole, sized to the flag', () => {
  for (const name of ['Hissflaggen für Masten mit Ausleger', 'Beachflag', 'Fahnen', 'Dropflag', 'Promotional flags']) {
    assert.equal(rules.isFlagProduct(name), true, name);
  }
  assert.equal(rules.isFlagProduct('Faltschachtel'), false);
  const left = rules.flagScene(1200, 3000, 'left');
  const right = rules.flagScene(1200, 3000, 'right');
  assert.ok(left.flagX > 36, 'pole sits to the left of the cloth');
  assert.ok(right.flagX < left.flagX);
  assert.ok(Math.abs(left.flagW / left.flagH - 1200 / 3000) < 0.02);
  assert.ok(left.poleBottom > left.flagY + left.flagH, 'pole continues below the cloth');
  assert.match(left.svg, /fill="#ffffff"/);
  assert.equal(rules.flagPoleSide({ name: 'flag tape right', optionTags: [{ option: 'Befestigung', values: ['rechts'] }] }), 'right');
  const taller = rules.flagScene(1200, 4000, 'left');
  assert.ok(taller.flagW / taller.flagH < left.flagW / left.flagH);
});

test('a rectangular print spot on a round object is not rounded', () => {
  const lid = rules.withShape(
    { placement: 'on_image', name: 'lid engraving 40 x 10 mm', displayName: 'Lid', widthMm: 40, heightMm: 10, reason: 'round lid of the carafe', rounded: true },
    { name: 'Lid', imageUrl: 'https://example/lid.png', rounded: true, left: 399, top: 356 },
    'WMF Basic Wasserkaraffen',
  );
  assert.equal(lid.rounded, undefined);
  assert.equal(lid.imageUrl, 'https://example/lid.png');
});

test('a wrap around a bottle has no background, only the print area', () => {
  const wrap = rules.withShape(
    { placement: 'on_image', name: 'wrap 0.6 l 235 x 70 mm', displayName: 'Wrap 0.6 l', widthMm: 235, heightMm: 70, rounded: true },
    { name: 'Wrap', imageUrl: 'https://example/bottle.png', rounded: true, left: 511, top: 412 },
    'FILL ME Glasflaschen mit Bügelverschluss',
  );
  assert.equal(wrap.imageUrl, '');
  assert.equal(wrap.rounded, undefined);
  assert.equal(wrap.left, undefined);
  assert.equal(wrap.top, undefined);
});

test('a datasheet that draws the product behind the print area keeps that background', () => {
  const mug = rules.withShape(
    { placement: 'on_image', name: 'wrap 190 x 55 mm', displayName: 'Wrap', widthMm: 190, heightMm: 55, layoutImage: true, reason: 'unfolded mug with handles behind the motif' },
    { name: 'Wrap', imageUrl: 'https://example/mug-layout.png', left: 400, top: 300 },
    'Emaille Tassen',
  );
  assert.equal(mug.imageUrl, 'https://example/mug-layout.png');
  assert.equal(mug.left, 400);
  assert.equal(mug.top, 300);
});

test('a full-length banner that wraps around an object has no background', () => {
  const banner = rules.withShape(
    { placement: 'on_image', name: 'full length banner', displayName: 'Banner', widthMm: 3000, heightMm: 500, reason: 'banner wraps around the counter' },
    { name: 'Banner', imageUrl: 'https://example/counter.png', left: 400, top: 300 },
    'Counter banner',
  );
  assert.equal(banner.imageUrl, '');
  assert.equal(banner.left, undefined);
});

test('rounded corners are not treated as a full circle', () => {
  const v = { placement: 'custom_size', name: 'Front', displayName: 'Front', optionTags: [{ option: 'Ausführung', values: ['Rechteck mit abgerundeten Ecken'] }] };
  assert.equal(rules.shapeKind(v), '');
  const entry = rules.withShape(v, { name: 'Front' });
  assert.equal(entry.path, undefined);
  assert.equal(entry.rounded, undefined);
});

test('sheet: print window inside a packaging net → path + gray outside + overlayPrintableArea', () => {
  const e = rules.sheetEntry({
    name: 'Return book packaging 245 x 165 x 70 mm, front print 120 x 281 mm', displayName: 'Box front',
    sheet: {
      widthMm: 585, heightMm: 301, printArea: { left: 220, top: 10, width: 120, height: 281 }, bleedMm: 5,
      lines: [
        { color: 'red', path: 'M 215 5 V 296 M 380 5 V 296 M 415 5 V 296' },
        { color: 'blue', path: 'M 180 5 V 296 M 345 5 V 296' },
      ],
    },
  }, { thumbnail: 't.png', variantId: '492445' });
  const F = 'M 0 0 L 0 0 M 585 301 L 585 301';
  assert.equal(e.name, 'Return book packaging 245 x 165 x 70 mm, front print 120 x 281 mm, variant 492445');
  assert.equal(e.imageUrl, '');
  assert.equal(e.width, 585); assert.equal(e.height, 301); assert.equal(e.dpi, 32);
  assert.equal(e.centerPlaceholderOnPath, true);
  assert.deepEqual(e.margin, { top: 0, bottom: 0, left: 0, right: 0 });
  assert.equal(e.path, `${F} M 215 5 h 130 v 291 h -130 Z`);
  assert.deepEqual(e.blackLineArea.map((x) => x.path), [`${F} M 0 0 H 585 V 301 H 0 Z`, `${F} M 220 10 h 120 v 281 h -120 Z`]);
  assert.deepEqual(e.redLineArea, [{ path: `${F} M 215 5 V 296 M 380 5 V 296 M 415 5 V 296` }]);
  assert.deepEqual(e.blueLineArea, [{ path: `${F} M 180 5 V 296 M 345 5 V 296` }]);
  assert.deepEqual(e.backgroundPaths.map((x) => x.path), [
    `${F} M 0 0 h 215 v 301 h -215 Z`, `${F} M 345 0 h 240 v 301 h -240 Z`,
    `${F} M 215 0 h 130 v 5 h -130 Z`, `${F} M 215 296 h 130 v 5 h -130 Z`,
  ]);
  assert.deepEqual(e.overlayPrintableArea, { width: 120, height: 281, left: 220, top: 10, dpi: 32, boundary: { width: 120, height: 281, left: 220, top: 10, dpi: 32 } });
  assert.equal(Object.keys(e).pop(), 'overlayPrintableArea');
});

test('sheet: whole drawing printable (label) → outline, bleed margin, blue safety inset, no path', () => {
  const e = rules.sheetEntry({
    name: 'Shipping packaging label DIN A6, 105 x 148 mm finished', displayName: 'Label',
    sheet: { widthMm: 105, heightMm: 148, printArea: null, bleedMm: 2, safetyMm: 2, lines: [] },
  }, { variantId: '492449' });
  const F = 'M 0 0 L 0 0 M 105 148 L 105 148';
  assert.equal(e.path, undefined);
  assert.equal(e.overlayPrintableArea, undefined);
  assert.equal(e.backgroundColor, 'transparent');
  assert.equal(e.backgroundStrokeWidth, 1);
  assert.deepEqual(e.margin, { top: 2, bottom: 2, left: 2, right: 2 });
  assert.deepEqual(e.blackLineArea, [{ path: `${F} M 0 0 H 105 V 148 H 0 Z`, strokeDashArray: [], strokeWidth: 0.2 }]);
  assert.deepEqual(e.blueLineArea, [{ path: `${F} M 2 2 h 101 v 144 h -101 Z` }]);
  assert.equal(e.dpi, 82);
});

test('sheet: no drawing size → not a sheet view', () => {
  assert.equal(rules.sheetEntry({ name: 'x', sheet: { widthMm: 0, heightMm: 10 } }), null);
  assert.equal(rules.sheetEntry({ name: 'x' }), null);
});

test('sheet: data format 109 × 152 with 2 mm bleed → size is the 105 × 148 end format', () => {
  const blue = [{ color: 'blue', path: 'M 4 4 H 107 V 150 H 4 Z' }];
  const withArea = { widthMm: 105, heightMm: 148, sheet: { widthMm: 109, heightMm: 152, printArea: { left: 2, top: 2, width: 105, height: 148 }, bleedMm: 2, lines: blue } };
  const withoutArea = { ...withArea, sheet: { ...withArea.sheet, printArea: null } };
  for (const v of [withArea, withoutArea]) {
    const e = rules.sheetEntry({ name: 'Label', ...v });
    assert.equal(e.width, 105);
    assert.equal(e.height, 148);
    assert.deepEqual(e.margin, { top: 2, bottom: 2, left: 2, right: 2 });
    assert.equal(e.blueLineArea[0].path, 'M 0 0 L 0 0 M 105 148 L 105 148 M 2 2 H 105 V 148 H 2 Z');
  }
});

test('sheet: datasheet gray markings become backgroundPaths, dark on top', () => {
  const e = rules.sheetEntry({ name: 'Box', sheet: {
    widthMm: 585, heightMm: 301, printArea: { left: 220, top: 10, width: 120, height: 281 }, bleedMm: 5,
    fills: [{ shade: 'dark', path: 'M 0 0 h 20 v 20 h -20 Z' }, { shade: 'light', path: 'M 20 0 h 30 v 20 h -30 Z' }],
  } });
  const F = 'M 0 0 L 0 0 M 585 301 L 585 301';
  assert.equal(e.backgroundPaths.length, 6);
  assert.deepEqual(e.backgroundPaths.slice(0, 2), [
    { path: `${F} M 0 0 h 20 v 20 h -20 Z`, color: '#939598' },
    { path: `${F} M 20 0 h 30 v 20 h -30 Z`, color: '#CBCBCB' },
  ]);
});

test('folding box: white panels over a light gray cut outline, for any size', () => {
  for (const [W, H] of [[619.5, 418], [1019.5, 678]]) {
    const F = `M 0 0 L 0 0 M ${W} ${H} L ${W} ${H}`;
    const layers = rules.foldingLayers({ widthMm: W, heightMm: H, path: `${F} M 1 1 H 9 V 9 Z`, panelPath: 'M 2 2 h 3 v 3 h -3 Z' });
    assert.deepEqual(layers, [
      { path: `${F} M 2 2 h 3 v 3 h -3 Z`, color: '#FFFFFF' },
      { path: `${F} M 1 1 H 9 V 9 Z`, color: '#CBCBCB' },
    ]);
  }
  assert.equal(rules.foldingLayers({ widthMm: 10, heightMm: 10, path: 'M 0 0' }), null);
});

test('garment spots (sleeve, collar, leg …) are never treated as strips', () => {
  const box = { x: 1, y: 1, w: 10, h: 10 };
  for (const name of ['Left sleeve', 'Ärmel längs rechts', 'Collar left', 'Linkes Bein', 'Hood', 'Front left chest']) {
    assert.equal(rules.isGarmentSpot({ placement: 'on_image', imageBox: box, name }), true, name);
  }
  // a real ribbon, a flat sheet, or a spot without a box on the image is not a garment spot
  assert.equal(rules.isGarmentSpot({ placement: 'on_image', imageBox: box, name: 'Lanyard' }), false);
  assert.equal(rules.isGarmentSpot({ placement: 'flat', imageBox: null, name: 'Left sleeve' }), false);
  assert.equal(rules.isGarmentSpot({ placement: 'on_image', imageBox: null, name: 'Left sleeve' }), false);
});

test('a shirt sleeve with a box on the image keeps its background image and position', () => {
  const view = { placement: 'on_image', imageBox: { x: 5, y: 5, w: 50, h: 50 }, name: 'Print Area left sleeve 80 x 80 mm', displayName: 'Left sleeve', widthMm: 80, heightMm: 80 };
  const entry = rules.withShape(view, { imageUrl: 'https://x/left.png', left: 100, top: 200, width: 80, height: 80 }, 'Promodoro Hoodies Herren');
  assert.equal(entry.imageUrl, 'https://x/left.png');
  assert.equal(entry.left, 100);
  assert.equal(entry.top, 200);
  assert.equal(rules.isRoundWrap(view, 'Promodoro Hoodies Herren'), false);
});

test('packaging sleeves and wraps are still flat wraps', () => {
  assert.equal(rules.isRoundWrap({ placement: 'flat', name: 'Print Area', displayName: 'Front' }, 'Becher Sleeve'), true);
  assert.equal(rules.isRoundWrap({ placement: 'flat', name: 'Flaschen Wrap', displayName: 'Wrap' }, 'Flaschenetiketten'), true);
  assert.equal(rules.isRoundWrap({ placement: 'flat', name: 'Cup sleeve', displayName: 'Sleeve', imageBox: null }, 'Kaffeebecher'), true);
});

test('boxDpi: a rotated spot is scaled from the area it covers, not from its unrotated size', () => {
  // no rotation: plain min(bw/w, bh/h)
  assert.ok(Math.abs(rules.boxDpi(100, 50, 0, 100, 50) - 25.4) < 1e-9);
  // 400 x 100 mm strip turned 90°: covers 100 mm wide x 400 mm tall → a 36 x 144 px box = 9.144 dpi
  assert.ok(Math.abs(rules.boxDpi(400, 100, 90, 36, 144) - 9.144) < 1e-9);
  // the sign of the angle does not matter
  assert.ok(Math.abs(rules.boxDpi(400, 100, -84, 60, 150) - rules.boxDpi(400, 100, 84, 60, 150)) < 1e-9);
});

test('textile dpi is raised slightly; other products are unchanged', () => {
  const spot = { placement: 'on_image', imageBox: { x: 0, y: 0, w: 1, h: 1 }, name: 'Left chest' };
  assert.equal(rules.textileDpi(10, 'Promodoro Hoodies Herren', spot), 10.5);
  assert.equal(rules.textileDpi(10, 'Poloshirts', { name: 'Front' }), 10.5);
  assert.equal(rules.textileDpi(10, 'Tassen', { name: 'Print Area' }), 10);
  assert.equal(rules.textileDpi(10, 'Tassen', { ...spot, name: 'Left sleeve' }), 10.5); // garment spot on any product
});

test('displayName is at most 2 words', () => {
  assert.equal(rules.shortDisplayName('Left sleeve'), 'Left sleeve');
  assert.equal(rules.shortDisplayName('Left sleeve (lower)'), 'Left sleeve');
  assert.equal(rules.shortDisplayName('Left sleeve lengthwise'), 'Left sleeve');
  assert.equal(rules.shortDisplayName('Back 250 x 150 mm'), 'Back');
  assert.equal(rules.shortDisplayName('Folding box'), 'Folding box');
  assert.equal(rules.shortDisplayName(''), '');
  assert.equal(rules.shortDisplayName(undefined), '');
});

test('gray zones on an image view: framed mm paths, dark first', () => {
  const v = { widthMm: 1725, heightMm: 840, grayZones: [
    { shade: 'light', path: 'M 0 0 H 50 V 840 H 0 Z' },
    { shade: 'dark', path: 'M 0 0 H 200 V 840 H 0 Z' },
    { shade: 'dark', path: 'M 1525 0 H 1725 V 840 H 1525 Z' },
  ] };
  const F = 'M 0 0 L 0 0 M 1725 840 L 1725 840';
  assert.deepEqual(rules.zonePaths(v), [
    { path: `${F} M 0 0 H 200 V 840 H 0 Z`, color: '#939598' },
    { path: `${F} M 1525 0 H 1725 V 840 H 1525 Z`, color: '#939598' },
    { path: `${F} M 0 0 H 50 V 840 H 0 Z`, color: '#CBCBCB' },
  ]);
  assert.equal(rules.zonePaths({ widthMm: 100, heightMm: 50 }), undefined);
  assert.equal(rules.zonePaths({ grayZones: [{ shade: 'dark', path: 'M 0 0' }] }), undefined);
});

test('sheet: round sticker (whole drawing, shaped) → outline is the path, no square box', () => {
  const circle = 'M 0 25 A 25 25 0 1 1 50 25 A 25 25 0 1 1 0 25 Z';
  const e = rules.sheetEntry({
    name: 'Round sticker 50 x 50 mm finished', displayName: 'Round sticker',
    sheet: { widthMm: 50, heightMm: 50, printArea: null, bleedMm: 0, printPath: circle, lines: [] },
  }, {});
  const F = 'M 0 0 L 0 0 M 50 50 L 50 50';
  assert.equal(e.path, `${F} ${circle}`);
  assert.equal(e.backgroundStrokeColor, undefined);
  assert.equal(e.backgroundStrokeWidth, undefined);
  assert.deepEqual(e.blackLineArea.map((x) => x.path), [`${F} ${circle}`]);
});

test('a circular print area keeps rounded: flagged by the model, also on a layout image', () => {
  const circle = { name: 'Carry case 190 mm diameter', widthMm: 190, heightMm: 190, rounded: true };
  assert.equal(rules.withShape({ ...circle, layoutImage: true }, { imageUrl: 'x' }, 'Pop-up goal').rounded, true);
  assert.equal(rules.withShape({ ...circle }, {}, 'Pop-up goal').rounded, true);
  // not a circle, has a corner radius, or the model did not flag it → no rounded
  assert.equal(rules.withShape({ ...circle, heightMm: 60, layoutImage: true }, {}, 'x').rounded, undefined);
  assert.equal(rules.withShape({ ...circle, borderRadius: 5 }, { borderRadius: 5 }, 'x').rounded, undefined);
  assert.equal(rules.withShape({ name: 'Square 50 x 50', widthMm: 50, heightMm: 50 }, {}, 'x').rounded, undefined);
  assert.equal(rules.withShape({ ...circle, layoutImage: true, rounded: false }, {}, 'x').rounded, undefined);
});

test('a drop flag draws the drop outline as the cloth and keeps its path', () => {
  assert.equal(rules.isDropFlag('Drop-Flags mit Gummisaum'), true);
  assert.equal(rules.isDropFlag('Dropflag'), true);
  assert.equal(rules.isDropFlag('Hissflaggen'), false);
  const path = 'M 0 0 L 0 0 M 1034 3390 L 1034 3390 M 0 3390 C 0 3390 1 2000 2 1000 C 30 600 99 270 178 156 C 234 75 324 2 461 0 C 623 0 753 91 848 204 C 951 328 1034 546 1034 546 L 4 3390 Z';
  assert.deepEqual({ W: rules.splitFramedPath(path).W, H: rules.splitFramedPath(path).H }, { W: 1034, H: 3390 });
  assert.equal(rules.splitFramedPath('M 0 0 h 5 v 5 Z'), null);
  const scene = rules.flagScene(1034, 3390, 'left', path);
  assert.match(scene.svg, /<path d="M 0 3390 C/);
  assert.doesNotMatch(scene.svg, /<rect x=/);
  assert.equal((scene.svg.match(/<line /g) || []).length, 1, 'only the pole, no boom');
  assert.doesNotMatch(scene.svg, /<circle/, 'no ball on top of a drop flag');
  assert.ok(scene.svg.includes('stroke-linejoin="round"'), 'cross foot at the bottom');
  const plain = rules.flagScene(1034, 3390, 'left');
  assert.match(plain.svg, /<rect x=/);
});

test('a rotated spot keeps its visible centre: the app rotates around the top-left corner', () => {
  const rot = (cx, cy, w, h, deg) => {
    const { left, top } = rules.rotatedAnchor(cx, cy, w, h, deg);
    const r = deg * Math.PI / 180, a = w / 2, b = h / 2;
    // top-left of the unrotated box, rotated around itself: where the centre ends up
    return { x: left - a + a * Math.cos(r) - b * Math.sin(r), y: top - b + a * Math.sin(r) + b * Math.cos(r) };
  };
  for (const deg of [-58, 58, 90, -90, 30]) {
    const c = rot(300, 250, 126, 39, deg);
    assert.ok(Math.abs(c.x - 300) < 1e-9 && Math.abs(c.y - 250) < 1e-9, `rotation ${deg}`);
  }
  assert.deepEqual(rules.rotatedAnchor(300, 250, 126, 39, 0), { left: 300, top: 250 });
  assert.deepEqual(rules.rotatedAnchor(300, 250, 126, 39, null), { left: 300, top: 250 });
});

test('a drop inside a bleed frame: the pole follows the shape\'s straight edge, not the frame edge', () => {
  const path = 'M 0 0 L 0 0 M 1105 3460 L 1105 3460 M 1070 581 C 1070 581 931.1 971.4 884 1106.7 C 829.2 1264.2 40.2 3424.3 40.2 3424.3 L 36 3424.3 C 36 3424.3 37.9 2108.9 37.3 2059.2 C 34 1796 54.8 1034.8 57.5 941 C 66.5 632 135 306 214 191 C 270 109.5 360.5 36 497 34.2 C 656.7 32.2 788.5 124 884 239 C 987.1 363.1 1070 581 1070 581 Z';
  const e = rules.dropEdge(rules.splitFramedPath(path));
  assert.ok(e.minX > 0.03 && e.minX < 0.04, 'about 36 mm of 1105');
  assert.ok(e.minY > 0.009 && e.minY < 0.012);
  const scene = rules.flagScene(1105, 3460, 'left', path);
  assert.ok(scene.svg.includes(`x1="${scene.flagX + Math.round(0)}"`) === false, 'pole is not on the frame edge');
  assert.deepEqual(rules.dropEdge(null), { minX: 0, maxX: 1, minY: 0 });
});
