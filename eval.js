#!/usr/bin/env node
/* Regression check for the rules: "did my rule edit change the answer for products I already approved?"
 *
 *   yarn eval                 re-run ONLY the products whose rule set changed (needs `yarn wizard` running)
 *   yarn eval --dry           just list which approved products your edit touched (free, instant)
 *   yarn eval --all           re-run every approved product (use after changing the prompt code, not only rules)
 *   yarn eval --only 6,12     re-run these products
 *   yarn eval list            approved products and their rule set
 *   yarn eval accept 6 12     approve the newest re-run (evals/<id>/latest.json) or else the wizard's last analysis as the new baseline
 *   yarn eval accept --all    approve every latest analysis (evals/_pending)
 *
 * Every re-run is saved as a new copy: evals/<id>/latest.json and evals/<id>/runs/<time>.json. The approved baseline.json stays untouched until you accept.
 * A baseline = the input (datasheet URLs, 2D images, options) and the model's answer at the time you approved it.
 * It is written automatically when a product is saved to the output file, or by `yarn eval accept`. */
const fs = require('fs');
const path = require('path');
const http = require('http');
const { selectRules } = require('./rules-loader.js');

const EVAL_DIR = path.join(__dirname, 'evals');
const PORT = Number(process.env.WIZARD_PORT || 9097);
const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const value = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : ''; };
const ids = (text) => [...new Set(String(text || '').match(/\d+/g) || [])].map(Number);

const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));

function loadBaselines() {
  if (!fs.existsSync(EVAL_DIR)) return [];
  return fs.readdirSync(EVAL_DIR)
    .filter((d) => /^\d+$/.test(d) && fs.existsSync(path.join(EVAL_DIR, d, 'baseline.json')))
    .map((d) => ({ id: Number(d), ...readJson(path.join(EVAL_DIR, d, 'baseline.json')) }))
    .sort((a, b) => a.id - b.id);
}

/* What the rule set is NOW for this product (same inputs the server uses). */
function currentRules(b) {
  const r = selectRules({
    productId: b.id,
    productName: b.input.productName,
    flyerType: b.input.flyerType,
    productCategories: b.input.productCategories,
    catalogCategory: b.input.catalogCategory,
    options: b.input.flyerOptions,
    extraFamilies: (b.families && b.families.bySheet) || [],
  });
  return { hash: r.hash, category: r.category, files: r.used.map((u) => u.file) };
}

/* ------------------------------------------------------------- comparing */
const IGNORE = new Set(['reason', 'summary', 'meaning', 'warnings']); // free text, changes every run
const COSMETIC = new Set(['name', 'displayName']);
const PATH_RE = /^[MmLlHhVvZzAaCcSsQqTt0-9\s.,-]+$/;
const nums = (s) => (s.match(/-?\d*\.?\d+/g) || []).map(Number);
const near = (a, b, abs, rel) => Math.abs(a - b) <= Math.max(abs, rel * Math.max(Math.abs(a), Math.abs(b)));

function diff(a, b, where, out) {
  const key = where.split('.').pop().replace(/\[\d+\]$/, '');
  if (IGNORE.has(key)) return;
  if (a == null && b == null) return;
  if (typeof a === 'number' && typeof b === 'number') {
    const px = /imageBox/.test(where); // pixel box on the 1024 image: a few px is noise
    if (!near(a, b, px ? 15 : 0.5, px ? 0 : 0.01)) out.push({ level: 'changed', where, from: a, to: b });
    return;
  }
  if (typeof a === 'string' && typeof b === 'string') {
    if (a === b) return;
    if (PATH_RE.test(a) && PATH_RE.test(b) && /[A-Za-z]/.test(a)) {
      const sa = a.replace(/-?\d*\.?\d+/g, '#'), sb = b.replace(/-?\d*\.?\d+/g, '#');
      const na = nums(a), nb = nums(b);
      if (sa === sb && na.every((v, i) => near(v, nb[i], 1, 0.01))) return;
      out.push({ level: 'changed', where, from: a.slice(0, 70), to: b.slice(0, 70) });
      return;
    }
    out.push({ level: COSMETIC.has(key) ? 'cosmetic' : 'changed', where, from: a, to: b });
    return;
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) out.push({ level: 'changed', where: where + '.length', from: a.length, to: b.length });
    for (let i = 0; i < Math.min(a.length, b.length); i++) diff(a[i], b[i], `${where}[${i}]`, out);
    return;
  }
  if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)) {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) diff(a[k], b[k], where ? `${where}.${k}` : k, out);
    return;
  }
  out.push({ level: 'changed', where, from: a == null ? null : JSON.stringify(a).slice(0, 70), to: b == null ? null : JSON.stringify(b).slice(0, 70) });
}

/* ------------------------------------------------------------- server call */
function post(pathname, body) {
  return new Promise((resolve, reject) => {
    const data = Buffer.from(JSON.stringify(body));
    const req = http.request({ host: '127.0.0.1', port: PORT, path: pathname, method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': data.length } }, (res) => {
      let text = '';
      res.on('data', (c) => (text += c));
      res.on('end', () => {
        let j; try { j = JSON.parse(text); } catch { j = { message: text.slice(0, 200) }; }
        res.statusCode >= 200 && res.statusCode < 300 ? resolve(j) : reject(new Error(j.message || `HTTP ${res.statusCode}`));
      });
    });
    req.on('error', reject);
    req.end(data);
  });
}
function serverUp() {
  return new Promise((resolve) => {
    const req = http.get({ host: '127.0.0.1', port: PORT, path: '/api/status' }, (res) => { res.resume(); resolve(true); });
    req.on('error', () => resolve(false));
  });
}

/* ------------------------------------------------------------- commands */
function accept() {
  const pend = path.join(EVAL_DIR, '_pending');
  const want = flag('--all') ? (fs.existsSync(pend) ? fs.readdirSync(pend).map((f) => parseInt(f, 10)).filter(Boolean) : []) : ids(args.slice(1).join(' '));
  if (!want.length) return console.log('Usage: yarn eval accept <id ...>   or   yarn eval accept --all');
  for (const id of want) {
    const rerun = path.join(EVAL_DIR, String(id), 'latest.json'); // the newest eval re-run wins over the wizard's last analysis
    const from = fs.existsSync(rerun) ? rerun : path.join(pend, `${id}.json`);
    if (!fs.existsSync(from)) { console.log(`  ${id}: no analysis stored — run the product in the wizard first.`); continue; }
    fs.mkdirSync(path.join(EVAL_DIR, String(id)), { recursive: true });
    fs.copyFileSync(from, path.join(EVAL_DIR, String(id), 'baseline.json'));
    console.log(`  ${id}: approved as baseline.`);
  }
}

function list() {
  const all = loadBaselines();
  if (!all.length) return console.log('No baselines yet. Save a product in the wizard (or `yarn eval accept <id>`) to create one.');
  for (const b of all) {
    const now = currentRules(b);
    console.log(`${String(b.id).padStart(6)}  ${(b.input.productName || '').slice(0, 42).padEnd(42)}  ${(b.category || 'shared').padEnd(16)} ${b.rulesHash}${now.hash === b.rulesHash ? '' : '  → rules now ' + now.hash + ' (changed)'}`);
  }
}

async function run() {
  let all = loadBaselines();
  if (!all.length) return console.log('No baselines yet. Save a product in the wizard (or `yarn eval accept <id>`) to create one.');
  const only = ids(value('--only'));
  if (only.length) all = all.filter((b) => only.includes(b.id));
  const cat = value('--category');
  if (cat) all = all.filter((b) => (b.category || 'shared') === cat);

  const plan = all.map((b) => {
    const now = currentRules(b);
    const rulesChanged = now.hash !== b.rulesHash || now.category !== (b.category || null);
    return { b, now, rulesChanged };
  });
  const todo = plan.filter((p) => flag('--all') || only.length || p.rulesChanged);

  console.log(`${plan.length} approved product(s): ${plan.length - plan.filter((p) => p.rulesChanged).length} have the same rules as before, ${plan.filter((p) => p.rulesChanged).length} got different rules.`);
  for (const p of plan) {
    const mark = p.rulesChanged ? '≠ rules changed' : '= same rules   ';
    console.log(`  ${mark}  ${String(p.b.id).padStart(6)}  ${(p.b.input.productName || '').slice(0, 40).padEnd(40)} ${(p.b.category || 'shared').padEnd(14)} ${p.b.rulesHash}${p.rulesChanged ? ' → ' + p.now.hash + (p.now.category !== (p.b.category || null) ? ` (category ${p.b.category || 'shared'} → ${p.now.category || 'shared'})` : '') : ''}`);
  }
  if (flag('--dry')) return;
  if (!todo.length) return console.log('\n✅ Nothing to re-run: no approved product received different rules. (Use --all after changing prompt code in wizard-server.ts.)');
  if (!(await serverUp())) return console.log(`\nThe wizard is not running on port ${PORT}. Start it with \`yarn wizard\` in another terminal, then run \`yarn eval\` again.`);

  console.log(`\nRe-running ${todo.length} product(s) with the CURRENT rules (one at a time)…\n`);
  const lines = [];
  let bad = 0;
  for (const p of todo) {
    const { b } = p;
    const started = Date.now();
    process.stdout.write(`  ${b.id} ${(b.input.productName || '').slice(0, 40)} … `);
    let res;
    try {
      res = await post('/api/analyze', { ...b.input, forceFamilies: (b.families && b.families.bySheet) || [], rulePick: 'name', evalRun: true });
    } catch (e) {
      bad++; console.log(`❌ run failed: ${e.message}`);
      lines.push(`## ❌ ${b.id} ${b.input.productName}\nrun failed: ${e.message}\n`);
      continue;
    }
    /* The new run is kept as its own copy (same format as a baseline); the old baseline is never touched. */
    const runDir = path.join(EVAL_DIR, String(b.id));
    const { id: _id, ...oldFile } = b;
    const copy = { ...oldFile, at: new Date().toISOString(), result: res.result, rulesHash: res.rulesHash, category: res.category !== undefined ? res.category : b.category, families: res.families || b.families, previousRulesHash: b.rulesHash };
    fs.mkdirSync(path.join(runDir, 'runs'), { recursive: true });
    fs.writeFileSync(path.join(runDir, 'latest.json'), JSON.stringify(copy, null, 2));
    fs.writeFileSync(path.join(runDir, 'runs', `${copy.at.replace(/[:.]/g, '-')}.json`), JSON.stringify(copy, null, 2));
    const out = [];
    diff(b.result, res.result, '', out);
    const major = out.filter((d) => d.level === 'changed'), cosmetic = out.filter((d) => d.level === 'cosmetic');
    const secs = Math.round((Date.now() - started) / 1000);
    const head = major.length ? `🔴 CHANGED (${major.length})` : cosmetic.length ? `🟡 same, names differ (${cosmetic.length})` : '✅ same';
    console.log(`${head}  ${secs}s`);
    if (major.length) bad++;
    lines.push(`## ${major.length ? '🔴' : cosmetic.length ? '🟡' : '✅'} ${b.id} ${b.input.productName}  (${b.category || 'shared'}: ${b.rulesHash} → ${res.rulesHash})`);
    for (const d of [...major, ...cosmetic].slice(0, 40)) {
      const l = `    ${d.level === 'cosmetic' ? '~' : '•'} ${d.where}: ${JSON.stringify(d.from)} → ${JSON.stringify(d.to)}`;
      lines.push(l);
      if (major.length && d.level === 'changed') console.log(l);
    }
    lines.push('');
  }
  fs.mkdirSync(EVAL_DIR, { recursive: true });
  fs.writeFileSync(path.join(EVAL_DIR, '_last-run.md'), `# yarn eval — ${new Date().toISOString()}\n\n${lines.join('\n')}\n`);
  console.log(`\n${bad ? `🔴 ${bad} of ${todo.length} product(s) changed or failed — your rule edit affects them. ` : `✅ All ${todo.length} re-run product(s) match their baseline. `}Full report: evals/_last-run.md`);
  if (bad) console.log('If the new answer is better, open the product in the wizard, save it, and the baseline updates (or `yarn eval accept <id>` after re-running it).');
  process.exitCode = bad ? 1 : 0;
}

(async () => {
  const cmd = args[0];
  if (cmd === 'accept') return accept();
  if (cmd === 'list') return list();
  return run();
})().catch((e) => { console.error(e); process.exit(2); });
