const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { loadCategories, loadRuleFiles, loadFamilies, describeFamilies, cleanFamilyList, productFamilies, selectRules, setUseFamilies, familiesEnabled, parseRuleFile, RULES_DIR } = require('./rules-loader.js');
/* Family-based rules are switched off by default (only core + category). These tests cover the family code, which stays in place, so they switch it on for the test. */
const famTest = (name, fn) => test(name, (t) => { setUseFamilies(true); try { return fn(t); } finally { setUseFamilies(false); } });


test('every shared rule file parses and rule numbers are unique across the shared files', () => {
  const files = loadRuleFiles();
  assert.ok(files.length >= 2);
  const nums = files.flatMap((f) => f.rules.map((r) => r.n));
  assert.strictEqual(new Set(nums).size, nums.length, 'duplicate rule number');
});

test('a normal product does not get the folding-box rule, sorted by number', () => {
  const { lines } = selectRules({ productName: 'Aufkleber Freiform' });
  assert.ok(!lines.some((l) => l.startsWith('22. ')));
  const nums = lines.map((l) => (l.match(/^(\d+)\. /) || [])[1]).filter(Boolean).map(Number);
  assert.deepStrictEqual(nums, [...nums].sort((a, b) => a - b));
});

famTest('folding boxes get rule 22 (name match is case-insensitive)', () => {
  for (const name of ['Faltschachteln aus Wellpappe', 'Klappdeckelschachtel', 'Custom FOLDING BOX']) {
    const { lines } = selectRules({ productName: name, productCategories: ['Druckprodukte', 'Verpackungen'] });
    assert.ok(lines.some((l) => l.startsWith('22. ')), name);
  }
});

test('rule continuation lines stay with their rule', () => {
  const f = parseRuleFile('---\ndescription: x\nscope: general\n---\n5. a\n   - b\n6. c\n', 't.md');
  assert.deepStrictEqual(f.rules.map((r) => r.lines.length), [2, 1]);
});

test('a broken rule file is rejected', () => {
  assert.throws(() => parseRuleFile('1. no front matter', 't.md'), /header/);
  assert.throws(() => parseRuleFile('---\nscope: specific\nmatch: (\n---\n1. a\n', 't.md'), /regex/);
});

test('every rule file (shared and per category) ends with a newline', () => {
  const dirs = [RULES_DIR, ...fs.readdirSync(path.join(RULES_DIR, 'categories')).map((c) => path.join(RULES_DIR, 'categories', c))];
  for (const d of dirs) for (const f of fs.readdirSync(d).filter((x) => x.endsWith('.md'))) {
    assert.ok(fs.readFileSync(path.join(d, f), 'utf8').endsWith('\n'), `${d}/${f}`);
  }
});

famTest('garments: sleeves are on_image, and the wrap and strip rules are not sent to them', () => {
  const text = selectRules({ productName: 'Sweatshirts' }).lines.join('\n');
  assert.match(text, /Every garment position/);
  assert.doesNotMatch(text, /Wrap, Banderole/);
  assert.doesNotMatch(text, /Ribbons, lanyards/);
});

famTest('collar rule is sent and numbered after the rotated-spot rule', () => {
  const { lines } = selectRules({ productName: 'Hemden OLYMP' });
  const i24 = lines.findIndex((l) => l.startsWith('24. ')), i25 = lines.findIndex((l) => l.startsWith('25. '));
  assert.ok(i24 >= 0 && i25 > i24);
});

famTest('collar rule names both close-up images', () => {
  const text = selectRules({ productName: 'Hemden OLYMP' }).lines.join('\n');
  assert.match(text, /collar-left/);
  assert.match(text, /collar-right/);
});

famTest('cuff rule names both close-up images', () => {
  const text = selectRules({ productName: 'Blusen' }).lines.join('\n');
  assert.match(text, /cuff-left/);
  assert.match(text, /cuff-right/);
});

famTest('thumbnail rule is general; the layout rule (for objects with a drawn layout) points to it', () => {
  const mug = selectRules({ productName: 'Tassen mit Druck' }).lines.join('\n');
  assert.match(mug, /^28\. Thumbnail/m);
  assert.match(mug, /no extra thumbnail image is made \(rule 28\)/);
  assert.match(selectRules({ productName: 'Poloshirts' }).lines.join('\n'), /^28\. Thumbnail/m);
});

const ctx = (productName, extra = {}) => ({ productName, ...extra });
const usedFiles = (c) => selectRules(c).used.map((u) => u.file.split('/').pop()); // category files: name without the folder

test('every rule file declares a scope; specific files name who they are for; families exist', () => {
  const fams = loadFamilies();
  for (const f of loadRuleFiles()) {
    assert.ok(['general', 'specific'].includes(f.scope), f.name);
    if (f.scope === 'specific') {
      const c = f.criteria;
      assert.ok(c.families.length || c.match || c.type || c.options || c.products.length, `${f.name} has no criteria`);
      for (const fam of c.families) assert.ok(fams[fam], `${f.name}: unknown family "${fam}"`);
    }
  }
});

famTest('a cup does not read garment, box, strip or sheet rules', () => {
  const used = usedFiles(ctx('Tassen mit Druck'));
  for (const n of ['cuff', 'collar', 'textile-placement', 'foil', 'gray-zones', 'sheet-drawing', 'rotated-spots']) {
    assert.ok(!used.includes(n), `a cup should not get ${n}`);
  }
  for (const n of ['_core', 'thumbnail']) assert.ok(used.includes(n), `a cup should get ${n}`);
});

famTest('a sticker gets the sheet and shape rules, not drinkware or garment rules', () => {
  const used = usedFiles(ctx('Aufkleber Freiform'));
  for (const n of ['sheet-drawing', 'shape-round-oval']) assert.ok(used.includes(n), n);
  for (const n of ['cuff', 'textile-placement', 'layout-image']) assert.ok(!used.includes(n), n);
});

test('a product that matches no family gets only the general rules', () => {
  const files = loadRuleFiles();
  const used = usedFiles(ctx('Völlig unbekanntes Ding'));
  assert.deepStrictEqual(used.sort(), files.filter((f) => f.scope === 'general').map((f) => f.name).sort());
});

test('families are found by name, by options, and a product can be in several', () => {
  assert.deepStrictEqual(productFamilies(ctx('Kaffeebecher')), ['drinkware']);
  assert.ok(productFamilies(ctx('Unbekannt', { options: [{ name: 'Platzierung 1', values: ['Kragen links'] }] })).includes('garment'));
  assert.ok(productFamilies(ctx('Faltschachteln aus Wellpappe')).includes('packaging'));
});

famTest('garments get their category rule set, not the box / strip / wrap rules', () => {
  const r = selectRules({ productName: 'Promodoro Hoodies Herren' });
  assert.strictEqual(r.category, 'textile');
  const text = r.lines.join('\n');
  assert.match(text, /Every garment position/);
  assert.match(text, /^27\. Cuff/m);
  for (const x of [/Foil stamping/, /Folding boxes/, /Ribbons, lanyards/, /Wrap, Banderole/]) assert.doesNotMatch(text, x);
});

famTest('a product is matched by its options too', () => {
  const opts = [{ name: 'Platzierung 1', values: ['Vorderseite mittig', 'Kragen links', 'Manschette rechts'] }];
  assert.strictEqual(selectRules(ctx('Unbekanntes Produkt', { options: opts })).category, 'textile');
  assert.strictEqual(selectRules(ctx('Unbekanntes Produkt')).category, null);
});

famTest('ribbons and folding boxes get their rules from their category, not the shared files', () => {
  assert.strictEqual(selectRules({ productName: 'Lanyards', productCategories: ['Lanyards'] }).category, 'lanyards');
  assert.strictEqual(selectRules({ productName: 'Faltschachteln', productCategories: ['Verpackungen'] }).category, 'boxes');
  assert.ok(!usedFiles(ctx('Faltschachteln aus Wellpappe')).some((f) => f.endsWith('textile-placement')));
});

famTest('exclude removes a name match again; product ids are not a rule criterion', () => {
  assert.throws(() => parseRuleFile('---\ndescription: x\nscope: specific\nproducts: 443\n---\n101. x\n', 'p.md'), /needs families, match, type or options/);
  const ex = parseRuleFile('---\ndescription: x\nscope: specific\nmatch: shirt\nexclude: polo\n---\n102. shirts but not polos\n', 'e.md');
  assert.strictEqual(selectRules({ productName: 'T-Shirt' }, [ex], undefined, []).used.length, 1);
  assert.strictEqual(selectRules({ productName: 'Polo shirt' }, [ex], undefined, []).used.length, 0);
});

famTest('families named from the datasheets add rules (and unknown names are dropped)', () => {
  assert.deepStrictEqual(cleanFamilyList(['Garment', 'garment', 'nonsense', 'bag']), ['garment', 'bag']);
  assert.deepStrictEqual(cleanFamilyList(undefined), []);
  // shared files only (no categories): the datasheet family adds the family rule
  const r = selectRules({ productName: 'Unbekanntes Ding', extraFamilies: ['foil'] }, undefined, undefined, []);
  assert.ok(r.used.some((u) => u.file === 'foil' && /datasheet/.test(u.why)));
  assert.deepStrictEqual(r.families.bySheet, ['foil']);
  assert.ok(!selectRules({ productName: 'Unbekanntes Ding' }, undefined, undefined, []).used.some((u) => u.file === 'foil'));
  // a datasheet family can also pick a category (garment catch-all)
  assert.strictEqual(selectRules({ productName: 'Unbekanntes Ding', extraFamilies: ['garment'] }).category, 'textile');
});

test('every family has a description for the datasheet pick', () => {
  for (const f of describeFamilies()) assert.ok(f.description.length > 10, f.name);
});


/* ---- categories ---- */

function tempCategories(spec) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cats-'));
  for (const [name, def] of Object.entries(spec)) {
    fs.mkdirSync(path.join(dir, name));
    fs.writeFileSync(path.join(dir, name, 'category.json'), JSON.stringify(def.config));
    for (const [file, text] of Object.entries(def.files)) fs.writeFileSync(path.join(dir, name, file), text);
  }
  return dir;
}
const ruleFile = (n, text) => `---\ndescription: x\nscope: general\n---\n${n}. ${text}\n`;

test('a matching category = the shared core + its own files, and no other shared rule files', () => {
  const r = selectRules({ productName: 'Tassen mit Druck', productCategories: ['Werbeartikel', 'Tassen'] });
  assert.strictEqual(r.category, 'drinkware');
  const shared = r.used.filter((u) => !u.file.includes('/')).map((u) => u.file).sort();
  assert.deepStrictEqual(shared, ['_core', 'thumbnail']);
  assert.ok(r.used.filter((u) => u.file.includes('/')).every((u) => u.file.startsWith('drinkware/')));
  assert.ok(!r.lines.some((l) => /^27\. Cuff/.test(l)));
});

test('category rule numbers never collide with the shared core numbers', () => {
  const core = new Set(loadRuleFiles().filter((f) => f.scope === 'general').flatMap((f) => f.rules.map((r) => r.n)));
  for (const c of loadCategories()) {
    for (const n of c.files.flatMap((f) => f.rules.map((r) => r.n))) assert.ok(!core.has(n), `${c.name}: rule ${n} is also in the shared core`);
  }
});

test('no category folder keeps its own copy of the shared core files', () => {
  const shared = loadRuleFiles().filter((f) => f.scope === 'general').map((f) => `${f.name}.md`);
  for (const c of fs.readdirSync(path.join(RULES_DIR, 'categories'))) {
    for (const f of shared) assert.ok(!fs.existsSync(path.join(RULES_DIR, 'categories', c, f)), `${c}/${f} duplicates the shared core`);
  }
});

test('a category is matched by the product API category names; lower priority number wins', () => {
  const cat = (...names) => selectRules({ productName: 'x', productCategories: names }).category;
  assert.strictEqual(cat('Werbeartikel', 'Taschen, Tüten und Beutel'), 'bags');
  assert.strictEqual(cat('Kleidung & Textilien', 'Promotionkleidung', 'T-Shirts'), 'textile');
  assert.strictEqual(cat('Kleidung & Textilien', 'Promotionkleidung', 'Caps'), 'headwear'); // narrow before broad
  assert.strictEqual(cat('Druckprodukte', 'Verpackungen', 'Lebensmittelverpackungen'), 'boxes');
  assert.strictEqual(cat('Druckprodukte', 'Aufkleber'), 'stickers-labels');
  assert.strictEqual(cat('Werbetechnik', 'Roll-Ups'), 'displays');
  assert.strictEqual(cat('Werbeartikel'), null); // a generic parent alone picks nothing
  assert.strictEqual(selectRules({ productName: 'Tassen', productCategories: [] }).category, null); // the name is not used
});

test('products that match no category fall back to the shared files', () => {
  const r = selectRules({ productId: 99999, productName: 'Völlig neues Ding' });
  assert.strictEqual(r.category, null);
  assert.deepStrictEqual(r.used.map((u) => u.file).sort(), ['_core', 'thumbnail']);
});

test('a category is picked from the product API category names, never from the product id', () => {
  const mk = (cfg, id) => tempCategories({ x: { config: { priority: 1, ...cfg }, files: { 'x.md': ruleFile(1, 'rule x') } } });
  const dir = mk({ productCategory: '^Drinkware$' });
  const pick = (ctx) => selectRules(ctx, [], {}, loadCategories(dir)).category;
  assert.strictEqual(pick({ productName: 'Irgendwas', productCategories: ['Merch', 'Drinkware'] }), 'x');
  assert.strictEqual(pick({ productName: 'Irgendwas', productCategories: ['Merch'] }), null);
  assert.strictEqual(pick({ productId: 1, productName: 'Irgendwas' }), null);
  assert.throws(() => loadCategories(tempCategories({ y: { config: { priority: 1, products: [1] }, files: { 'y.md': ruleFile(1, 'r') } } })), /needs/);
});

test('no category hard-codes product ids', () => {
  for (const c of loadCategories()) assert.ok(!('products' in c.criteria), `${c.name} must not use product ids`);
});

test('editing one category changes only that category\'s fingerprint', () => {
  const a = { config: { priority: 1, productCategory: '^a$' }, files: { 'a.md': ruleFile(1, 'rule for a') } };
  const b = { config: { priority: 2, productCategory: '^b$' }, files: { 'b.md': ruleFile(1, 'rule for b') } };
  const before = tempCategories({ a, b });
  const core = parseRuleFile('---\ndescription: core\nscope: general\n---\n50. shared core rule\n', '_core.md');
  const h = (dir, id, c = core) => selectRules({ productName: 'x', productCategories: [id === 1 ? 'a' : 'b'] }, [c], {}, loadCategories(dir)).hash;
  const hashA = h(before, 1), hashB = h(before, 2);
  const after = tempCategories({ a, b: { ...b, files: { 'b.md': ruleFile(1, 'rule for b, EDITED') } } });
  assert.strictEqual(h(after, 1), hashA, 'category a must not change when b is edited');
  assert.notStrictEqual(h(after, 2), hashB, 'category b must change');
  // the shared core is shared on purpose: editing it changes every category
  const core2 = parseRuleFile('---\ndescription: core\nscope: general\n---\n50. shared core rule, EDITED\n', '_core.md');
  assert.notStrictEqual(h(before, 1, core2), hashA);
  assert.notStrictEqual(h(before, 2, core2), hashB);
});

test('a broken category is rejected', () => {
  assert.throws(() => loadCategories(tempCategories({ x: { config: { priority: 1 }, files: { 'a.md': ruleFile(1, 'r') } } })), /needs productCategory/);
  assert.throws(() => loadCategories(tempCategories({ x: { config: { productCategory: 'a' }, files: { 'a.md': ruleFile(1, 'r'), 'b.md': ruleFile(1, 'dup') } } })), /used twice/);
  assert.throws(() => loadCategories(tempCategories({ x: { config: { match: '(' }, files: { 'a.md': ruleFile(1, 'r') } } })), /regex/);
});

test('families are off by default: no category = core only, even for a garment-looking product', () => {
  assert.strictEqual(familiesEnabled(), false);
  const r = selectRules({ productName: 'Unbekanntes Hemd', options: [{ name: 'Platzierung', values: ['Kragen links', 'Ärmel rechts'] }], extraFamilies: ['garment'] });
  assert.strictEqual(r.category, null);
  assert.deepStrictEqual(r.used.map((u) => u.file).sort(), ['_core', 'thumbnail']);
  assert.deepStrictEqual(r.families, { byName: [], bySheet: [] });
});
