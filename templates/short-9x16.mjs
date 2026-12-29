// Template: vertical de cortes rápidos (1080x1920).
// Ritmo curto, número grande, entrada rápida em slide.

const esc = (s = '') =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export default function render({ content, cenas, total, slug }) {
  const W = 1080;
  const H = 1920;
  const totalItens = (content.itens ?? []).length;

  const secoes = cenas
    .map((c, i) => {
      const attrs = `id="s${i}" data-start="${c.inicio}" data-duration="${c.duracao}" data-track-index="0"`;
      if (c.tipo === 'texto') {
        return `    <section ${attrs} class="scene cartela">\n      <p class="cartela-texto" data-anim>${esc(c.texto)}</p>\n      <div class="barra" data-anim></div>\n    </section>`;
      }
      const contador = totalItens
        ? String(c.indice).padStart(2, '0') + '/' + String(totalItens).padStart(2, '0')
        : '';
      return `    <section ${attrs} class="scene item">\n      <div class="topo">\n        <div class="num" data-anim>${esc(c.numero)}</div>\n        <div class="contador" data-anim>${esc(contador)}</div>\n      </div>\n      <h2 class="nome" data-anim>${esc(c.nome)}</h2>\n      <p class="texto" data-anim>${esc(c.texto)}</p>\n      <div class="barra" data-anim></div>\n    </section>`;
    })
    .join('\n');

  const anim = cenas
    .map((c, i) => {
      const linhas = [
        `tl.set("#s${i}", { autoAlpha: 1 }, ${c.inicio});`,
        `tl.fromTo("#s${i} [data-anim]", { x: -44, opacity: 0 }, { x: 0, opacity: 1, duration: 0.18, ease: "power3.out", stagger: 0.05 }, ${c.inicio});`,
      ];
      if (i < cenas.length - 1) {
        const saida = Math.max(c.inicio, c.inicio + c.duracao - 0.08);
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
  html, body { width: ${W}px; height: ${H}px; overflow: hidden; background: #0A0A0F; }
  body { font-family: 'Inter', system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif; color: #FFFFFF; -webkit-font-smoothing: antialiased; }
  #raiz { position: relative; width: ${W}px; height: ${H}px; overflow: hidden; background: #0A0A0F; }
  .scene { position: absolute; inset: 0; opacity: 0; visibility: hidden; }

  .item { display: flex; flex-direction: column; justify-content: center; padding: 170px 96px; }
  .topo { display: flex; align-items: flex-end; justify-content: space-between; margin-bottom: 26px; }
  .num { font-size: 300px; font-weight: 800; line-height: 0.82; letter-spacing: -0.06em; color: #5B8CFF; }
  .contador { font-size: 34px; font-weight: 600; letter-spacing: 0.14em; color: #4C4C5E; padding-bottom: 30px; }
  .nome { font-size: 108px; font-weight: 800; line-height: 1.02; letter-spacing: -0.03em; margin-bottom: 30px; }
  .texto { font-size: 56px; line-height: 1.3; color: #C2C2D0; }
  .barra { width: 132px; height: 12px; border-radius: 6px; background: #5B8CFF; margin-top: 64px; }

  .cartela { display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 180px 110px; text-align: center; }
  .cartela-texto { font-size: 124px; font-weight: 800; line-height: 1.06; letter-spacing: -0.035em; }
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
