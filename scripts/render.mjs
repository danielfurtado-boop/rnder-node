#!/usr/bin/env node
// Renderiza as composições geradas em build/ para out/<slug>.mp4.
// Uso: node scripts/render.mjs            (todos)
//      node scripts/render.mjs slug-a slug-b

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUILD_DIR = path.join(ROOT, 'build');
const OUT_DIR = path.join(ROOT, 'out');

let slugs = process.argv.slice(2).filter(Boolean);

if (!slugs.length) {
  slugs = existsSync(BUILD_DIR)
    ? readdirSync(BUILD_DIR, { withFileTypes: true })
        .filter((d) => d.isDirectory())
        .map((d) => d.name)
    : [];
}

if (!slugs.length) {
  console.error('Nada para renderizar. Rode "npm run build" antes.');
  process.exit(1);
}

mkdirSync(OUT_DIR, { recursive: true });

for (const slug of slugs) {
  const dir = path.join(BUILD_DIR, slug);
  if (!existsSync(path.join(dir, 'index.html'))) {
    console.error(`✗ ${slug}: não encontrei build/${slug}/index.html`);
    process.exit(1);
  }

  const saida = path.join(OUT_DIR, `${slug}.mp4`);
  console.log(`▶ renderizando ${slug} → out/${slug}.mp4`);

  const r = spawnSync('npx', ['hyperframes', 'render', '--output', saida], {
    cwd: dir,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });

  if (r.status !== 0) {
    console.error(`✗ falhou: ${slug}`);
    process.exit(r.status ?? 1);
  }

  console.log(`✓ ${slug}`);
}
