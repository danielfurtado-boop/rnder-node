#!/usr/bin/env node
// Lê os arquivos de content/, calcula o início de cada cena e escreve
// a composição HTML em build/<slug>/index.html.

import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CONTENT_DIR = path.join(ROOT, 'content');
const TEMPLATES_DIR = path.join(ROOT, 'templates');
const BUILD_DIR = path.join(ROOT, 'build');

const round = (n) => Math.round(n * 1000) / 1000;

function montarCenas(content) {
  const cenas = [];
  let t = 0;

  const add = (cena) => {
    const duracao = round(cena.duracao);
    cenas.push({ ...cena, duracao, inicio: round(t) });
    t += duracao;
  };

  if (content.abertura && content.abertura.texto) {
    add({ tipo: 'texto', texto: content.abertura.texto, duracao: content.abertura.duracao ?? 1.6 });
  }

  for (const [i, item] of (content.itens ?? []).entries()) {
    add({
      tipo: 'item',
      indice: i + 1,
      numero: item.numero ?? '',
      nome: item.nome ?? '',
      texto: item.texto ?? '',
      duracao: item.duracao ?? content.duracaoPadrao ?? 4,
    });
  }

  if (content.fechamento && content.fechamento.texto) {
    add({ tipo: 'texto', texto: content.fechamento.texto, duracao: content.fechamento.duracao ?? 1.6 });
  }

  return { cenas, total: round(t) };
}

async function buildFile(file) {
  const content = JSON.parse(readFileSync(file, 'utf8'));
  const slug = content.slug || path.basename(file, '.json');
  const templateName = content.template || 'lista-16x9';
  const templatePath = path.join(TEMPLATES_DIR, `${templateName}.mjs`);

  if (!existsSync(templatePath)) {
    console.error(`✗ ${slug}: template "${templateName}" não existe em templates/`);
    process.exit(1);
  }

  const mod = await import(pathToFileURL(templatePath).href);
  const { cenas, total } = montarCenas(content);

  if (!cenas.length) {
    console.error(`✗ ${slug}: nenhuma cena. Adicione itens ou abertura.`);
    process.exit(1);
  }

  const html = mod.default({ content, cenas, total, slug });
  const dir = path.join(BUILD_DIR, slug);
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, 'index.html'), html);

  console.log(`✓ ${slug} — ${templateName} — ${cenas.length} cenas — ${total}s`);
  return { slug, template: templateName, total, cenas: cenas.length };
}

const args = process.argv.slice(2);
let files = [];

if (!args.length || args.includes('--all')) {
  files = readdirSync(CONTENT_DIR)
    .filter((f) => f.endsWith('.json'))
    .map((f) => path.join(CONTENT_DIR, f));
} else {
  files = args.map((a) => (a.endsWith('.json') ? path.resolve(a) : path.join(CONTENT_DIR, `${a}.json`)));
}

if (!files.length) {
  console.error('Nenhum conteúdo encontrado em content/');
  process.exit(1);
}

const manifest = [];
for (const f of files) {
  if (!existsSync(f)) {
    console.error(`✗ não encontrei ${f}`);
    process.exit(1);
  }
  manifest.push(await buildFile(f));
}

writeFileSync(path.join(BUILD_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2));
console.log(`\n${manifest.length} composição(ões) gerada(s) em build/`);
