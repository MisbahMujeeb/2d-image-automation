/* Make a new self-contained rule category.
 *
 *   node new-category.js <name> --like <category|families> [--product-category "regex"] [--match "regex"] [--priority 50]
 *
 *   --like garment            copy the rule files of an existing category (rules/categories/garment)
 *   --like family:drinkware   start from the shared files: general + the files for those families (comma separated)
 *
 * Only the category's OWN files are copied. The shared core (_core, thumbnail in rules/) is not copied: every category
 * gets it from there. After this, editing the new category's files changes only the products this category matches. Run `yarn rules` to see all categories and their prompt fingerprints. */
const fs = require('fs');
const path = require('path');
const { loadRuleFiles, CATEGORIES_DIR } = require('./rules-loader.js');

function createCategory({ name, like, productCategory = '', match = '', priority = 50, description = '', notes = null, dir = CATEGORIES_DIR }) {
  if (!/^[a-z0-9-]+$/i.test(name)) throw new Error(`bad category name "${name}"`);
  const target = path.join(dir, name);
  if (fs.existsSync(target)) throw new Error(`category "${name}" already exists`);
  const sharedNames = loadRuleFiles().filter((f) => f.scope === 'general').map((f) => `${f.name}.md`); // _core, thumbnail: shared, not copied
  let sources; // [{ file, from }]
  if (String(like).startsWith('family:')) {
    const fams = String(like).slice(7).split(',').map((x) => x.trim()).filter(Boolean);
    sources = loadRuleFiles().filter((f) => f.scope === 'specific' && f.criteria.families.some((x) => fams.includes(x)))
      .map((f) => ({ file: `${f.name}.md`, from: path.join(path.dirname(CATEGORIES_DIR), `${f.name}.md`) }));
  } else {
    const from = path.join(dir, String(like));
    if (!fs.existsSync(path.join(from, 'category.json'))) throw new Error(`--like "${like}": no such category`);
    sources = fs.readdirSync(from).filter((f) => f.endsWith('.md') && !sharedNames.includes(f)).map((f) => ({ file: f, from: path.join(from, f) }));
  }
  if (!sources.length) console.log('Note: no category-specific files to copy; the category starts with only the shared core. Add your own .md files to it.');
  fs.mkdirSync(target, { recursive: true });
  for (const s of sources) {
    const text = fs.readFileSync(s.from, 'utf8').replace(/^(---\n[\s\S]*?)\nscope: \w+/m, '$1\nscope: general')
      .replace(/^(---\n[\s\S]*?)\n(?:match|options|type|exclude|families): .*$/gm, '$1');
    fs.writeFileSync(path.join(target, s.file), text);
  }
  const cfg = { description: description || `Rules for ${name}. Own rule files on top of the shared core; editing them changes only this category.`, priority };
  if (productCategory) cfg.productCategory = productCategory;
  if (match) cfg.match = match;
  fs.writeFileSync(path.join(target, 'category.json'), JSON.stringify(cfg, null, 2) + '\n');
  return { name, files: sources.map((s) => s.file) };
}

module.exports = { createCategory };

if (require.main === module) {
  const args = process.argv.slice(2);
  const get = (k) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : undefined; };
  const name = args[0];
  if (!name || name.startsWith('--') || !get('like')) {
    console.error('usage: node new-category.js <name> --like <category|family:a,b> [--product-category "regex"] [--match "regex"] [--priority 50]');
    process.exit(1);
  }
  const r = createCategory({
    name, like: get('like'),
    productCategory: get('product-category') || '',
    match: get('match') || '', priority: Number(get('priority') || 50),
  });
  console.log(`Created rules/categories/${r.name}/ with ${r.files.length} files: ${r.files.join(', ')}`);
}
