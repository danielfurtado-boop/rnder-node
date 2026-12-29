# rnder-node

Fábrica de vídeos animados. O conteúdo fica em JSON, o estilo fica em um template HTML, e o render sai em MP4 pelo HyperFrames.

Sem conta, sem assinatura, sem cobrança por render. Licença Apache 2.0 do motor.

## Estúdio no navegador

**https://danielfurtado-boop.github.io/rnder-node/**

Página publicada pelo GitHub Pages. Você edita o texto e a duração de cada bloco, vê o preview animado na hora e exporta o vídeo direto do navegador. As alterações ficam salvas no próprio navegador; o botão **Baixar JSON** devolve o arquivo de conteúdo para colar em `content/`.

## Como funciona

```
content/*.json  →  scripts/build.mjs  →  build/<slug>/index.html  →  render  →  out/<slug>.mp4
     (texto)          (calcula tempos)        (composição HTML)         (MP4)
```

- **Um arquivo de conteúdo = um vídeo.** Você edita texto e duração, o build recalcula o início de cada cena.
- **Um template = um estilo.** Cada referência nova vira um template novo, sem tocar nos existentes.
- **O mesmo conteúdo serve vários templates.** Basta trocar o campo `template`.

## Estrutura

```
index.html          estúdio no navegador (publicado pelo Pages)
content/            um JSON por vídeo
  exemplo-16x9.json
  exemplo-9x16.json
templates/          um .mjs por estilo (devolve o HTML da composição)
  lista-16x9.mjs    narrado horizontal, blocos numerados, corte seco
  short-9x16.mjs    vertical, cortes rápidos
scripts/
  build.mjs         conteúdo + template -> build/<slug>/index.html
  render.mjs        build/<slug> -> out/<slug>.mp4
.github/workflows/render.yml   renderiza no GitHub Actions e guarda o MP4 como artefato
```

## Rodar na sua máquina

Precisa de Node 22.19 ou mais novo, FFmpeg e Chrome.

```bash
npm install
npm run build        # gera todas as composições
npm run render       # renderiza todas -> out/*.mp4
```

Um vídeo só:

```bash
node scripts/build.mjs exemplo-16x9
node scripts/render.mjs exemplo-16x9
```

Ver o preview ao vivo antes de renderizar (dentro da pasta gerada):

```bash
cd build/exemplo-16x9
npx hyperframes preview
```

## Rodar no GitHub Actions

Abra a aba **Actions**, escolha **Render videos** e clique em **Run workflow**. Deixe o campo `slug` vazio para renderizar todos, ou escreva um slug para renderizar só ele.

O MP4 sai como artefato do run, em `videos`. O workflow também dispara sozinho quando você mexe em `content/`, `templates/` ou `scripts/`.

## Escrever um vídeo novo

Crie `content/meu-video.json`:

```json
{
  "slug": "meu-video",
  "template": "lista-16x9",
  "duracaoPadrao": 6,
  "abertura": { "texto": "Abertura opcional", "duracao": 2 },
  "itens": [
    { "numero": 20, "nome": "Nome do item", "texto": "Uma frase de apoio.", "duracao": 7 }
  ],
  "fechamento": { "texto": "Fechamento opcional", "duracao": 2 }
}
```

Campos:

- `slug` — nome do arquivo de saída.
- `template` — qual estilo usar.
- `duracaoPadrao` — duração de um item que não define a própria.
- `itens[].duracao` — em segundos. É aqui que você acelera ou desacelera o ritmo.
- `abertura` e `fechamento` — opcionais.

Depois: `npm run build` e `npm run render`.

## Criar um estilo novo

Um template é um arquivo em `templates/` que exporta uma função e devolve o HTML completo da composição:

```js
// templates/meu-estilo.mjs
export default function render({ content, cenas, total, slug }) {
  return `<!doctype html>...`;
}
```

O build entrega `cenas` já com `inicio` e `duracao` calculados. O contrato do HyperFrames é curto:

- o elemento raiz tem `data-composition-id`, `data-width`, `data-height` e `data-duration`;
- cada cena tem `data-start`, `data-duration` e `data-track-index`;
- a animação vive numa timeline GSAP pausada, registrada em `window.__timelines[slug]`.

Use `lista-16x9.mjs` como base. Para 9:16, troque as dimensões para 1080 × 1920.

## Observações

- O GSAP vem de CDN, então o render precisa de internet (o GitHub Actions tem).
- As fontes usam a pilha do sistema, sem download — o resultado é o mesmo em qualquer máquina.
- A duração total é a soma das cenas. Não existe duração fixa: um vídeo de 20 blocos e um de 12 convivem no mesmo repositório.
- O HyperFrames liga telemetria por padrão. Para desligar, defina `HYPERFRAMES_NO_TELEMETRY=1` no ambiente.
- O estúdio no navegador grava o vídeo em tempo real (um vídeo de 30s leva 30s). O render do HyperFrames, via Actions, é mais rápido e sempre sai em MP4.
