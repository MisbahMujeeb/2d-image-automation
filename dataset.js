#!/usr/bin/env node
/* Exact, code-only check per category. No LLM, no wizard server, no network.
 *
 *   yarn dataset                 compare every dataset product with its frozen result
 *   yarn dataset add             fill every category up to 2 products from evals/<id>/baseline.json
 *   yarn dataset add 1486 427    freeze or re-freeze these products
 *   yarn dataset update 1486     accept today's rules and constant as the new expected result (--all for every one)
 *
 * datasets/<category>/<id>.json holds fixed product data, the recorded model answer and what is expected from them:
 *   rules     the category's rule lines this product gets
 *   constant  the code the wizard builds from the recorded answer
 * NOT covered: what the model would answer after a rule change (only `yarn eval` can tell), and the fixed
 * prompt text in wizard-server.ts. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const FlowRules = require('./flow-rules.js');
const { selectRules, loadCategories } = require('./rules-loader.js');

const PER_CATEGORY = 2;
const DATA_DIR = path.join(__dirname, 'datasets');
const EVAL_DIR = path.join(__dirname, 'evals');
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const writeJson = (f, o) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(o, null, 2) + '\n'); };

/* The constant builder lives in wizard.html. Run that exact source, so there is no second copy to drift. */
const HTML = fs.readFileSync(path.join(__dirname, 'wizard.html'), 'utf8');
function between(from, to) {
  const a = HTML.indexOf(from), b = HTML.indexOf(to, a);
  if (a < 0 || b < 0) throw new Error(`wizard.html: cannot find the code between "${from}" and "${to}"`);
  return HTML.slice(a, b);
}
function line(start) {
  const m = HTML.match(new RegExp(`^\\s*${start}.*$`, 'm'));
  if (!m) throw new Error(`wizard.html: cannot find "${start}"`);
  return m[0];
}
const BUILDER = new vm.Script([
  line('const CANVAS_W ='),
  line('const PENDING ='),
  line('function round2\\('),
  between('function imageRef(', 'async function rebuildFromAnalysis'),
  between('/* TS formatting', "$('btnCopyCode')"),
  'state.entries = mergeCustomRoundOval(state.analysis.result.views).map(viewToEntry); syncCode();',
].join('\n'));

function buildConstant(d) {
  const result = structuredClone(d.answer);
  result.views = FlowRules.mergeCustomRoundOval(result.views || []);
  const fields = { productId: { value: String(d.productId) }, code: { value: '' }, codeMsg: {} };
  const state = {
    product: { name: d.input.productName },
    images: d.input.images,
    sentDatasheets: d.input.datasheets,
    flyerOptions: d.input.flyerOptions || [],
    analysis: { result },
    entries: [],
  };
  BUILDER.runInNewContext({ FlowRules, state, $: (id) => fields[id], structuredClone });
  return fields.code.value.split('\n');
}

function currentRules(d) {
  const r = selectRules({
    productId: d.productId,
    productName: d.input.productName,
    flyerType: d.input.flyerType,
    productCategories: d.input.productCategories,
    catalogCategory: d.input.catalogCategory,
    options: d.input.flyerOptions,
    extraFamilies: d.families,
  });
  return { category: r.category || 'shared', rules: r.lines };
}

function files() {
  if (!fs.existsSync(DATA_DIR)) return [];
  return fs.readdirSync(DATA_DIR).filter((c) => fs.statSync(path.join(DATA_DIR, c)).isDirectory()).sort()
    .flatMap((c) => fs.readdirSync(path.join(DATA_DIR, c)).filter((f) => f.endsWith('.json')).map((f) => path.join(DATA_DIR, c, f)));
}

/* Writes the dataset file in the folder of today's category. */
function freeze(d, oldFile) {
  const now = currentRules(d);
  const file = path.join(DATA_DIR, now.category, `${d.productId}.json`);
  writeJson(file, { ...d, expected: { category: now.category, rules: now.rules, constant: buildConstant(d) } });
  if (oldFile && oldFile !== file) fs.rmSync(oldFile);
  console.log(`  ${d.productId}: frozen in datasets/${now.category}/`);
}

function add(wanted) {
  const known = new Map(files().map((f) => [Number(path.basename(f, '.json')), f]));
  const approved = fs.existsSync(EVAL_DIR)
    ? fs.readdirSync(EVAL_DIR).filter((d) => /^\d+$/.test(d) && fs.existsSync(path.join(EVAL_DIR, d, 'baseline.json'))).map(Number)
    : [];
  const todo = wanted.length ? wanted : approved.filter((id) => !known.has(id)).sort((a, b) => a - b);
  if (!todo.length) console.log('Nothing to add: every approved product is already in datasets/.');
  /* Without ids a full category gets no more; ids named by hand are always taken. */
  for (const id of todo) {
    if (!approved.includes(id)) { console.log(`  ${id}: no approved baseline in evals/.`); process.exitCode = 1; continue; }
    const b = readJson(path.join(EVAL_DIR, String(id), 'baseline.json'));
    const d = {
      productId: id,
      /* Image pixels are not needed by the builder, only label and size. */
      input: { ...b.input, images: b.input.images.map(({ label, width, height }) => ({ label, width, height })) },
      families: (b.families && b.families.bySheet) || [],
      answer: b.result,
    };
    const { category } = currentRules(d);
    if (!wanted.length && files().filter((f) => path.basename(path.dirname(f)) === category).length >= PER_CATEGORY) continue;
    freeze(d, known.get(id));
  }
}

function update(wanted, all) {
  if (!wanted.length && !all) return console.log('Usage: yarn dataset update <id ...>   or   yarn dataset update --all');
  for (const file of files()) {
    const { expected, ...d } = readJson(file);
    if (all || wanted.includes(d.productId)) freeze(d, file);
  }
}

/* Lines only in one of the two lists, in order (longest common subsequence). */
function lineDiff(a, b) {
  const t = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) t[i][j] = a[i] === b[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
  const out = [];
  let i = 0, j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) { i++; j++; } else if (j >= b.length || (i < a.length && t[i + 1][j] >= t[i][j + 1])) out.push('- ' + a[i++]);
    else out.push('+ ' + b[j++]);
  }
  return out;
}

function check() {
  const all = files();
  const count = {};
  let bad = 0;
  for (const file of all) {
    const d = readJson(file);
    const folder = path.basename(path.dirname(file));
    count[folder] = (count[folder] || 0) + 1;
    const problems = [];
    try {
      const now = currentRules(d);
      if (now.category !== d.expected.category) problems.push([`category moved: ${d.expected.category} → ${now.category}`, []]);
      const rules = lineDiff(d.expected.rules, now.rules);
      if (rules.length) problems.push(['rules changed (the model gets a different prompt)', rules]);
      const code = lineDiff(d.expected.constant, buildConstant(d));
      if (code.length) problems.push(['constant changed (code gives a different result)', code]);
    } catch (e) {
      problems.push([`failed: ${e.message}`, []]);
    }
    if (!problems.length) continue;
    bad++;
    console.log(`\n🔴 ${folder}/${d.productId}  ${d.input.productName}`);
    for (const [title, lines] of problems) {
      console.log(`  ${title}`);
      for (const l of lines.slice(0, 20)) console.log(`    ${l.slice(0, 160)}`);
      if (lines.length > 20) console.log(`    … ${lines.length - 20} more line(s)`);
    }
  }
  const names = loadCategories().map((c) => c.name);
  console.log(`\nProducts per category: ${names.map((n) => `${n} ${count[n] || 0}`).join(', ')}`);
  const empty = names.filter((n) => !count[n]);
  if (empty.length) console.log(`⚠️  Not checked, no dataset product: ${empty.join(', ')}`);
  if (!all.length) console.log('No dataset yet. Run `yarn dataset add`.');
  else console.log(bad ? `🔴 ${bad} of ${all.length} product(s) affected.` : `✅ All ${all.length} product(s) are exactly the same.`);
  process.exitCode = bad || !all.length ? 1 : 0;
}

const [cmd, ...rest] = process.argv.slice(2);
const wanted = rest.filter((a) => /^\d+$/.test(a)).map(Number);
if (cmd === 'add') add(wanted);
else if (cmd === 'update') update(wanted, rest.includes('--all'));
else if (!cmd) check();
else { console.log('Usage: yarn dataset [add|update] [ids]'); process.exitCode = 1; }
