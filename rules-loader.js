/* Loads the analysis rules from rules/*.md. Node only (the page does not need it).
 *
 * File format: a header between --- lines, then rules. A rule starts with "<n>. text";
 * lines that do not start with a number belong to the rule above them.
 *
 * Header:
 *   description: what the file is for
 *   scope: general | specific
 *   general  → sent for EVERY product. Keep these true for all products.
 *   specific → sent only when the product matches at least one of these (and not "exclude"):
 *     families: product families from rules/families.json (e.g. garment, bag): one hit is enough
 *     match:    regex tested against the product name
 *     type:     regex tested against the Flyeralarm catalog type
 *     options:  regex tested against the option names and values
 *     exclude:  regex on the product name; a hit removes the rule again
 * Selected rules are sent sorted by their number.
 *
 * CATEGORIES come first. rules/categories/<name>/ holds category.json (who it is for) plus that category's OWN rule
 * files. A product that matches a category gets: the shared general files in rules/ (_core, thumbnail: written once)
 * + the category's own files. Nothing from the shared family files, and nothing from other categories, so editing a
 * category never changes another category. Only a product that matches no category falls back to the shared
 * general + family files above.
 *
 * category.json: { description, priority (lower wins, default 100), and any of
 *   productCategory (regex on the category names from the product API), families: [names from families.json], match / catalog / type / options: regex strings
 *   (product name / Flyeralarm category / Flyeralarm type / option names+values), exclude: regex on the name } */
const fs = require('fs');
const crypto = require('crypto');
const path = require('path');

const RULES_DIR = path.join(__dirname, 'rules');

function regexOf(value, file, key) {
  try { return new RegExp(value, 'i'); } catch (e) { throw new Error(`${file}: bad ${key} regex: ${e.message}`); }
}

function parseRuleFile(text, file) {
  const m = text.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) throw new Error(`${file}: missing header (--- ... ---)`);
  const meta = {};
  for (const line of m[1].split('\n')) {
    const kv = line.match(/^(\w+):\s*(.*)$/);
    if (kv) meta[kv[1]] = kv[2].trim();
  }
  const rules = [];
  for (const line of m[2].split('\n')) {
    if (!line.trim()) continue;
    const n = line.match(/^(\d+)\. /);
    if (n) rules.push({ n: Number(n[1]), lines: [line] });
    else if (rules.length) rules[rules.length - 1].lines.push(line);
    else throw new Error(`${file}: text before the first numbered rule`);
  }
  if (!rules.length) throw new Error(`${file}: no rules`);
  const scope = meta.scope;
  if (scope !== 'general' && scope !== 'specific') throw new Error(`${file}: scope must be "general" or "specific"`);
  const criteria = {
    match: meta.match ? regexOf(meta.match, file, 'match') : null,
    type: meta.type ? regexOf(meta.type, file, 'type') : null,
    options: meta.options ? regexOf(meta.options, file, 'options') : null,
    families: meta.families ? meta.families.split(/[\s,]+/).filter(Boolean) : [],
    exclude: meta.exclude ? regexOf(meta.exclude, file, 'exclude') : null,
  };
  if (scope === 'specific' && !(criteria.families.length || criteria.match || criteria.type || criteria.options)) {
    throw new Error(`${file}: a specific file needs families, match, type or options`);
  }
  return { name: path.basename(file, '.md'), description: meta.description || '', scope, criteria, rules };
}

/* rules/families.json → { name: { match, type, options } } as regexes. */
function loadFamilies(dir = RULES_DIR) {
  const raw = JSON.parse(fs.readFileSync(path.join(dir, 'families.json'), 'utf8'));
  const out = {};
  for (const [name, def] of Object.entries(raw)) {
    if (name.startsWith('_')) continue;
    if (!(def.match || def.type || def.options)) throw new Error(`families.json: "${name}" needs match, type or options`);
    out[name] = {};
    for (const k of ['match', 'type', 'options']) if (def[k]) out[name][k] = regexOf(def[k], 'families.json', `${name}.${k}`);
  }
  return out;
}

function optionsText(ctx) {
  return (ctx.options || []).flatMap((o) => [o && o.name, ...((o && o.values) || [])]).join(' | ');
}

/* Families this product belongs to (by name, catalog type or option names/values). */
function productFamilies(ctx, families = loadFamilies()) {
  const name = String(ctx.productName || ''), type = String(ctx.flyerType || ''), opts = optionsText(ctx);
  return Object.keys(families).filter((f) => {
    const d = families[f];
    return (d.match && d.match.test(name)) || (d.type && d.type.test(type)) || (d.options && d.options.test(opts));
  });
}

/* Family names + what belongs in them (given to the model that classifies a product from its datasheets). */
function describeFamilies(dir = RULES_DIR) {
  const raw = JSON.parse(fs.readFileSync(path.join(dir, 'families.json'), 'utf8'));
  return Object.entries(raw).filter(([k]) => !k.startsWith('_')).map(([name, d]) => ({ name, description: d.description || '' }));
}

/* Only known family names, no duplicates (a model answer is never trusted as is). */
function cleanFamilyList(list, families = loadFamilies()) {
  return [...new Set((Array.isArray(list) ? list : []).map((x) => String(x).trim().toLowerCase()))].filter((f) => families[f]);
}

const CATEGORIES_DIR = path.join(RULES_DIR, 'categories');

function loadCategories(dir = CATEGORIES_DIR) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const name of fs.readdirSync(dir).sort()) {
    const folder = path.join(dir, name);
    const cfgFile = path.join(folder, 'category.json');
    if (!fs.statSync(folder).isDirectory() || !fs.existsSync(cfgFile)) continue;
    const cfg = JSON.parse(fs.readFileSync(cfgFile, 'utf8'));
    const where = `categories/${name}/category.json`;
    const criteria = {
      families: (cfg.families || []).map(String),
      match: cfg.match ? regexOf(cfg.match, where, 'match') : null,
      productCategory: cfg.productCategory ? regexOf(cfg.productCategory, where, 'productCategory') : null,
      catalog: cfg.catalog ? regexOf(cfg.catalog, where, 'catalog') : null,
      type: cfg.type ? regexOf(cfg.type, where, 'type') : null,
      options: cfg.options ? regexOf(cfg.options, where, 'options') : null,
      exclude: cfg.exclude ? regexOf(cfg.exclude, where, 'exclude') : null,
    };
    if (!(criteria.productCategory || criteria.families.length || criteria.match || criteria.catalog || criteria.type || criteria.options)) {
      throw new Error(`${where}: needs productCategory, families, match, catalog, type or options`);
    }
    const files = fs.readdirSync(folder).filter((f) => f.endsWith('.md')).sort()
      .map((f) => parseRuleFile(fs.readFileSync(path.join(folder, f), 'utf8'), `categories/${name}/${f}`));
    if (!files.length) throw new Error(`categories/${name}: no rule files`);
    const nums = files.flatMap((f) => f.rules.map((r) => r.n));
    if (new Set(nums).size !== nums.length) throw new Error(`categories/${name}: a rule number is used twice`);
    out.push({ name, description: cfg.description || '', priority: Number.isFinite(cfg.priority) ? cfg.priority : 100, criteria, files });
  }
  return out.sort((a, b) => a.priority - b.priority || a.name.localeCompare(b.name));
}

const categoryNames = (ctx) => (Array.isArray(ctx.productCategories) ? ctx.productCategories : []).map(String).filter(Boolean);

/* Why a category applies to this product, or ''. Never by product id. */
function categoryReason(cat, ctx, byName, bySheet) {
  const c = cat.criteria;
  const name = String(ctx.productName || '');
  if (c.exclude && c.exclude.test(name)) return '';
  if (c.productCategory && categoryNames(ctx).some((n) => c.productCategory.test(n))) return 'product category';
  if (c.match && c.match.test(name)) return 'name';
  if (c.catalog && c.catalog.test(String(ctx.catalogCategory || ''))) return 'catalog category';
  if (c.type && c.type.test(String(ctx.flyerType || ''))) return 'type';
  if (c.options && c.options.test(optionsText(ctx))) return 'options';
  const fam = c.families.find((f) => byName.includes(f));
  if (fam) return `family ${fam}`;
  const famSheet = c.families.find((f) => bySheet.includes(f));
  if (famSheet) return `family ${famSheet} (datasheet)`;
  return '';
}

const hashOf = (lines) => crypto.createHash('sha1').update(lines.join('\n')).digest('hex').slice(0, 8);

function loadRuleFiles(dir = RULES_DIR) {
  return fs.readdirSync(dir).filter((f) => f.endsWith('.md')).sort()
    .map((f) => parseRuleFile(fs.readFileSync(path.join(dir, f), 'utf8'), f));
}

/* Why a file applies to this product, or '' when it does not. */
function reasonFor(file, ctx, byName, bySheet) {
  if (file.scope === 'general') return 'general';
  const c = file.criteria;
  const name = String(ctx.productName || '');
  if (c.exclude && c.exclude.test(name)) return '';
  const fam = c.families.find((f) => byName.includes(f));
  if (fam) return `family: ${fam}`;
  const famSheet = c.families.find((f) => bySheet.includes(f));
  if (famSheet) return `family: ${famSheet} (datasheet)`;
  if (c.match && c.match.test(name)) return 'name';
  if (c.type && c.type.test(String(ctx.flyerType || ''))) return 'type';
  if (c.options) {
    if (c.options.test(optionsText(ctx))) return 'options';
  }
  return '';
}

/* ctx: { productId, productName, flyerType, options: [{ name, values }] }
   → { lines: rule lines sorted by number, used: [{ file, why }] } */
/* Family-based rules are switched OFF for now: only the shared core and the category files are used.
   All family files and families.json stay in place. To turn them back on set RULES_USE_FAMILIES=1
   (or call setUseFamilies(true)). */
let USE_FAMILIES = process.env.RULES_USE_FAMILIES === '1';
const setUseFamilies = (on) => { USE_FAMILIES = !!on; };
const familiesEnabled = () => USE_FAMILIES;

function selectRules(ctx = {}, files = loadRuleFiles(), families = loadFamilies(), categories = loadCategories()) {
  const byName = USE_FAMILIES ? productFamilies(ctx, families) : [];
  const bySheet = USE_FAMILIES ? cleanFamilyList(ctx.extraFamilies, families) : [];
  // 1. A category that matches owns the whole rule set.
  for (const cat of categories) {
    const why = categoryReason(cat, ctx, byName, bySheet);
    if (!why) continue;
    const shared = files.filter((f) => f.scope === 'general');
    const rules = [...shared, ...cat.files].flatMap((f) => f.rules).sort((a, b) => a.n - b.n);
    const lines = rules.flatMap((r) => r.lines);
    return {
      lines,
      used: [
        ...shared.map((f) => ({ file: f.name, why: 'general' })),
        ...cat.files.map((f) => ({ file: `${cat.name}/${f.name}`, why: `category ${cat.name} (${why})` })),
      ],
      families: { byName, bySheet },
      category: cat.name,
      hash: hashOf(lines),
    };
  }
  // 2. No category: the shared general + family files.
  // (family files are only read when USE_FAMILIES is on; otherwise just the shared general files)
  const picked = files.filter((f) => USE_FAMILIES || f.scope === 'general').map((f) => ({ f, why: reasonFor(f, ctx, byName, bySheet) })).filter((x) => x.why);
  const rules = picked.flatMap((x) => x.f.rules).sort((a, b) => a.n - b.n);
  const lines = rules.flatMap((r) => r.lines);
  return { lines, used: picked.map((x) => ({ file: x.f.name, why: x.why })), families: { byName, bySheet }, category: null, hash: hashOf(lines) };
}

module.exports = { loadCategories, loadRuleFiles, loadFamilies, describeFamilies, cleanFamilyList, productFamilies, selectRules, setUseFamilies, familiesEnabled, parseRuleFile, RULES_DIR, CATEGORIES_DIR };

/* yarn rules  → which categories exist, what they are for, and the fingerprint of each rule set.
   A fingerprint that did not change means that category's prompt is byte-for-byte the same as before. */
if (require.main === module) {
  const cats = loadCategories();
  const sharedGeneral = loadRuleFiles().filter((f) => f.scope === 'general');
  console.log(`Shared core (every category and the fallback): ${sharedGeneral.map((f) => f.name).join(', ')}  ${hashOf(sharedGeneral.flatMap((f) => f.rules).sort((a, b) => a.n - b.n).flatMap((r) => r.lines))}`);
  console.log('Categories (checked first; prompt = shared core + the category files):');
  for (const c of cats) {
    const lines = [...sharedGeneral, ...c.files].flatMap((f) => f.rules).sort((a, b) => a.n - b.n).flatMap((r) => r.lines);
    const crit = Object.entries(c.criteria).filter(([, v]) => (Array.isArray(v) ? v.length : v)).map(([k, v]) => `${k}=${Array.isArray(v) ? v.join(',') : v}`).join('  ');
    console.log(`  ${c.name.padEnd(14)} prompt ${hashOf(lines)}  own: ${c.files.map((f) => f.name).join(', ')}  [${crit}]`);
  }
  const files = loadRuleFiles();
  const gen = files.filter((f) => f.scope === 'general');
  console.log('Fallback (no category matches): general files + family files');
  console.log(`  general ${hashOf(gen.flatMap((f) => f.rules).sort((a, b) => a.n - b.n).flatMap((r) => r.lines))}  ${gen.map((f) => f.name).join(', ')}`);
  for (const f of files.filter((x) => x.scope === 'specific')) {
    console.log(`  ${f.name.padEnd(18)} ${hashOf(f.rules.flatMap((r) => r.lines))}  families=${f.criteria.families.join(',') || '-'}`);
  }
}
