#!/usr/bin/env node
/* Prints every product category (level 1 > 2 > 3) from the Nest API, read-only.
   Usage:  NEST_TOKEN=<jwt> node list-categories.js [DE]        (yarn categories)
   The token is read from the environment only; it is never saved or printed. */
const API = process.env.API_BASE_URL || 'http://localhost:8080/api/v1';
const token = process.env.NEST_TOKEN;
const region = process.argv[2] || 'DE';
if (!token) { console.error('Set NEST_TOKEN=<your JWT> first.'); process.exit(1); }

async function get(p) {
  const r = await fetch(`${API}${p}${p.includes('?') ? '&' : '?'}region=${region}`, { headers: { Authorization: `Bearer ${token}` } });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${p}: ${r.status} ${body.message || ''}`);
  const d = body && body.data !== undefined ? body.data : body;
  return Array.isArray(d) ? d : d.items || d.data || d.categories || [];
}
const label = (c) => `${c.name || c.title || c.slug || '?'} (id ${c.id})`;

(async () => {
  const main = await get('/categories/main');
  for (const m of main) {
    console.log(label(m));
    const subs = await get(`/categories/main/${m.id}/subcategories`).catch((e) => (console.log('  !', e.message), []));
    for (const s of subs) {
      console.log('  ' + label(s));
      const kids = await get(`/categories/subcategories/${s.id}/children`).catch(() => []);
      for (const k of kids) console.log('    ' + label(k));
    }
  }
})().catch((e) => { console.error(e.message); process.exit(1); });
