// Template: lista narrada horizontal (1920x1080).
// Blocos numerados, corte seco, entrada curta.

const esc = (s = '') =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export default function render({ content, cenas, total, slug }) {
  const W = 1920;
  const H = 1080;
  const totalItens = (content.itens ?? []).length;

  const secoes = cenas
    .map((c, i) => {
      const attrs = `id="s${i}" data-start="${c.inicio}" data-duration="${c.duracao}" data-track-index="0"`;
      if (c.tipo === 'texto') {
        return `    <section ${attrs} class="scene cartela">\n      <p class="cartela-texto" data-anim>${esc(c.texto)}</p>\n    </section>`;
      }
      const contador = totalItens
        ? String(c.indice).padStart(2, '0') + ' / ' + String(totalItens).padStart(2, '0')
        : '';
      return `    <section ${attrs} class="scene item">\n      <div class="num" data-anim>${esc(c.numero)}</div>\n      <div class="corpo">\n        <h2 class="nome" data-anim>${esc(c.nome)}</h2>\n        <p class="texto" data-anim>${esc(c.texto)}</p>\n      </div>\n      <div class="contador" data-anim>${esc(contador)}</div>\n    </section>`;
    })
    .join('\n');

  const anim = cenas
    .map((c, i) => {
      const linhas = [
        `tl.set("#s${i}", { autoAlpha: 1 }, ${c.inicio});`,
        `tl.fromTo("#s${i} [data-anim]", { y: 26, opacity: 0 }, { y: 0, opacity: 1, duration: 0.26, ease: "power2.out", stagger: 0.07 }, ${c.inicio});`,
      ];
      if (i < cenas.length - 1) {
        const saida = Math.max(c.inicio, c.inicio + c.duracao - 0.12);
        linhas.push(`tl.set("#s${i}", { autoAlpha: 0 }, ${saida});`);
      }
      return linhas.join('\n');
    })
    .join('\n');

  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { width: ${W}px; height: ${H}px; overflow: hidden; background: #0E0E12; }
  body { font-family: 'Inter', system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif; color: #FFFFFF; -webkit-font-smoothing: antialiased; }
  #raiz { position: relative; width: ${W}px; height: ${H}px; overflow: hidden; background: #0E0E12; }
  .scene { position: absolute; inset: 0; opacity: 0; visibility: hidden; }

  .item { display: flex; align-items: center; gap: 72px; padding: 120px 140px; }
  .num { min-width: 300px; text-align: right; font-size: 220px; font-weight: 800; line-height: 0.88; letter-spacing: -0.05em; color: #F5C451; }
  .corpo { flex: 1; }
  .nome { font-size: 88px; font-weight: 700; line-height: 1.04; letter-spacing: -0.02em; margin-bottom: 30px; }
  .texto { font-size: 44px; line-height: 1.34; color: #B6B6C4; max-width: 1280px; }
  .contador { position: absolute; right: 140px; bottom: 92px; font-size: 26px; font-weight: 600; letter-spacing: 0.2em; color: #565665; }

  .cartela { display: flex; align-items: center; justify-content: center; padding: 160px; }
  .cartela-texto { font-size: 104px; font-weight: 800; line-height: 1.08; letter-spacing: -0.03em; text-align: center; max-width: 1500px; }
</style>
</head>
<body>
<div id="raiz" data-composition-id="${slug}" data-width="${W}" data-height="${H}" data-duration="${total}" data-fps="30">
${secoes}
</div>
<script src="https://cdn.jsdelivr.net/npm/gsap@3.14.2/dist/gsap.min.js"></script>
<script>
window.__timelines = window.__timelines || {};
var tl = gsap.timeline({ paused: true });
${anim}
tl.to({}, { duration: 0.01 }, ${Math.max(0, total - 0.01)});
window.__timelines["${slug}"] = tl;
</script>
</body>
</html>
`;
}
