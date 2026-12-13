#!/usr/bin/env node
// Lager sitemap.xml og robots.txt i roten (jobb 1667). Kjør etter nye sider: node _bygg/sitemap.mjs
// Tar med alle index.html som ikke har noindex, utenom mapper som starter med _ eller punktum.
// lastmod = dato for siste commit som rørte fila (eller i dag hvis den ikke er commitet ennå).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const ROT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = 'https://ihlerdigital.no';
const idag = new Date().toISOString().slice(0, 10);

function finn(dir, ut = []) {
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    if (d.name.startsWith('_') || d.name.startsWith('.') || d.name === 'node_modules') continue;
    const p = path.join(dir, d.name);
    if (d.isDirectory()) finn(p, ut);
    else if (d.name === 'index.html') ut.push(p);
  }
  return ut;
}

const sider = finn(ROT)
  .filter((f) => !/<meta[^>]+name=["']robots["'][^>]*noindex/i.test(fs.readFileSync(f, 'utf8')))
  .map((f) => {
    const rel = path.relative(ROT, path.dirname(f));
    const url = BASE + '/' + (rel ? rel.split(path.sep).join('/') + '/' : '');
    const g = spawnSync('git', ['log', '-1', '--format=%cs', '--', path.relative(ROT, f)], { cwd: ROT, encoding: 'utf8' });
    const endret = spawnSync('git', ['status', '--porcelain', '--', path.relative(ROT, f)], { cwd: ROT, encoding: 'utf8' }).stdout.trim();
    return { url, lastmod: endret ? idag : (g.stdout || '').trim() || idag };
  })
  .sort((a, b) => a.url.length - b.url.length || a.url.localeCompare(b.url));

const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sider.map((s) => `<url><loc>${s.url}</loc><lastmod>${s.lastmod}</lastmod></url>`).join('\n')}
</urlset>
`;
fs.writeFileSync(path.join(ROT, 'sitemap.xml'), xml);
fs.writeFileSync(path.join(ROT, 'robots.txt'), `User-agent: *\nDisallow: /_bygg/\nDisallow: /_skisser/\n\nSitemap: ${BASE}/sitemap.xml\n`);
console.log(`sitemap.xml: ${sider.length} sider`);
