(function(){
'use strict';

var FONT = "Inter, system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif";
var FORMATOS = {
  '16x9': { w:1920, h:1080, maxLinhas:3, maxW:1500, sizeMax:190, sizeMin:44 },
  '9x16': { w:1080, h:1920, maxLinhas:5, maxW:900, sizeMax:132, sizeMin:38 }
};
var ESTILOS = ['pop','rise','type','focus','marker'];
var TRANSICOES = ['fade','slide','sobe','zoom','cortina'];

var EXEMPLO = [
  'Você lembra quando a gente ficava esperando a *música favorita* tocar no rádio?',
  'Era uma questão de *sorte*. O dedo ficava parado em cima do botão, pronto pra gravar.',
  '[ilustracao:balanca lado=direita forca=0.85 esq="Assinatura" drt="Financiamento"] Qual pesa mais no seu bolso?',
  '[marker] E adivinha o que acontecia? *Bem no finalzinho* o locutor começava a falar.',
  '[ilustracao:barras valores=28,54,81 destaque=3 labels=2023|2024|2025] O crescimento veio junto.'
].join('\n\n');

var state = {
  versao: '',
  roteiro: EXEMPLO,
  formato: '16x9',
  estilo: 'auto',
  transicao: 'auto',
  ritmo: 1,
  slug: 'meu-video',
  cores: { fundo:'#0E0E12', texto:'#FFFFFF', destaque:'#FFC24B' },
  bg: { data:null, modo:'preencher', escurecer:0.35 }
};

try {
  var salvo = JSON.parse(localStorage.getItem('rnder-dinamico-2'));
  if (salvo && salvo.roteiro){
    state.versao = salvo.versao || '';
    state.roteiro = salvo.roteiro;
    state.formato = salvo.formato || state.formato;
    state.estilo = salvo.estilo || state.estilo;
    state.transicao = salvo.transicao || state.transicao;
    state.ritmo = salvo.ritmo || 1;
    state.slug = salvo.slug || state.slug;
    if (salvo.cores) state.cores = { fundo: salvo.cores.fundo || '#0E0E12', texto: salvo.cores.texto || '#FFFFFF', destaque: salvo.cores.destaque || '#FFC24B' };
    if (salvo.bg) state.bg = { data: salvo.bg.data || null, modo: salvo.bg.modo || 'preencher', escurecer: (typeof salvo.bg.escurecer === 'number') ? salvo.bg.escurecer : 0.35 };
  }
} catch (e) {}

var canvas = document.getElementById('tela');
var ctx = canvas.getContext('2d');
var off = document.createElement('canvas');
var octx = off.getContext('2d');
var bgImg = null;
var playing = false, exportando = false, t0 = 0, currentT = 0;
var W = 1920, H = 1080;

function salvar(){
  try { localStorage.setItem('rnder-dinamico-2', JSON.stringify(state)); }
  catch (e) {
    try {
      var cp = JSON.parse(JSON.stringify(state));
      cp.bg.data = null;
      localStorage.setItem('rnder-dinamico-2', JSON.stringify(cp));
    } catch (e2) {}
  }
}
function setStatus(s){ document.getElementById('status').textContent = s; }
function clamp01(p){ return p < 0 ? 0 : p > 1 ? 1 : p; }
function clamp(v, a, b){ return v < a ? a : v > b ? b : v; }
function easeOutCubic(p){ return 1 - Math.pow(1 - p, 3); }
function easeOutBack(p){ var c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2); }
function hexA(hex, a){
  var h = String(hex || '#000').replace('#', '');
  if (h.length === 3) h = h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2);
  var r = parseInt(h.substr(0, 2), 16), g = parseInt(h.substr(2, 2), 16), b = parseInt(h.substr(4, 2), 16);
  if (isNaN(r) || isNaN(g) || isNaN(b)) { r = 0; g = 0; b = 0; }
  return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
}
function roundRectPath(g, x, y, w, h, r){
  r = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
function fitFont(g, text, maxW, startSize, weight){
  var size = startSize;
  while (size > 10){
    g.font = (weight || 700) + ' ' + size + 'px ' + FONT;
    if (g.measureText(text).width <= maxW) break;
    size -= 2;
  }
  return size;
}

function parseParams(s){
  var out = {}, re = /(\w+)=("([^"]*)"|(\S+))/g, m;
  while ((m = re.exec(s))) out[m[1]] = (m[3] !== undefined) ? m[3] : m[4];
  return out;
}
function wordsOf(texto){
  return String(texto || '').split(/\s+/).filter(Boolean).map(function(raw){
    var kw = false, t = raw;
    var m = raw.match(/^\*([^*]+)\*([.,;:!?…)\]]*)$/);
    if (m) { kw = true; t = m[1] + (m[2] || ''); }
    return { text: t, kw: kw };
  });
}
function parseRoteiro(texto){
  return String(texto).split(/\n\s*\n/).map(function(b){ return b.trim(); }).filter(Boolean).map(function(bloco){
    var mIl = bloco.match(/^\[ilustracao:([\w-]+)([^\]]*)\]\s*/i);
    if (mIl){
      return { tipo:'ilustracao', nome: mIl[1].toLowerCase(), params: parseParams(mIl[2]), texto: bloco.slice(mIl[0].length).trim(), estilo: null };
    }
    var estilo = null;
    var mE = bloco.match(/^\[(\w+)\]\s*/);
    if (mE && ESTILOS.indexOf(mE[1]) >= 0){ estilo = mE[1]; bloco = bloco.slice(mE[0].length); }
    return { tipo:'texto', words: wordsOf(bloco), texto: bloco, estilo: estilo };
  });
}

function montar(){
  var blocos = parseRoteiro(state.roteiro);
  var cenas = [], t = 0;
  blocos.forEach(function(b){
    var dur, lt = 0;
    var durParam = b.params ? Number(b.params.dur) : NaN;
    if (b.tipo === 'ilustracao'){
      b.words = wordsOf(b.texto);
      b.words.forEach(function(w){ w.aparece = lt; lt += (0.15 + w.text.length * 0.055) / state.ritmo; });
      if (isFinite(durParam) && durParam > 0) dur = durParam;
      else dur = b.words.length ? Math.max(lt + 0.9, 2.4) : 2.4;
    } else {
      b.words.forEach(function(w){ w.aparece = lt; lt += (0.15 + w.text.length * 0.055) / state.ritmo; });
      dur = Math.max(lt + 0.55, 0.9);
    }
    cenas.push({ tipo: b.tipo, nome: b.nome, params: b.params, words: b.words, inicio: t, duracao: dur, estilo: b.estilo });
    t += dur;
  });
  return { cenas: cenas, total: Math.round(t * 1000) / 1000 };
}

var cacheLayout = {};
function getLayout(words, fmtKey, maxLinhas, maxW, sizeMax, sizeMin){
  var key = fmtKey + '|' + maxLinhas + '|' + maxW + '|' + sizeMax + '|' + words.map(function(w){ return (w.kw ? '*' : '') + w.text; }).join(' ');
  if (cacheLayout[key]) return cacheLayout[key];
  var size = sizeMax, out = null;
  while (size >= sizeMin){
    out = tryLayout(words, size, maxW);
    if (out.lines.length <= maxLinhas) break;
    size -= 6;
  }
  cacheLayout[key] = out;
  return out;
}
function tryLayout(words, size, maxW){
  ctx.font = '800 ' + size + 'px ' + FONT;
  var space = ctx.measureText(' ').width;
  var lines = [], line = [], lineW = 0;
  words.forEach(function(w){
    var ww = ctx.measureText(w.text).width;
    var add = line.length ? space + ww : ww;
    if (line.length && lineW + add > maxW){
      lines.push({ tokens: line, w: lineW });
      line = [{ t: w, ww: ww, x: 0 }];
      lineW = ww;
    } else {
      line.push({ t: w, ww: ww, x: lineW + (line.length ? space : 0) });
      lineW += add;
    }
  });
  if (line.length) lines.push({ tokens: line, w: lineW });
  return { size: size, lines: lines, lh: size * 1.16, h: lines.length * size * 1.16 };
}

function desenharFundo(g, w, h, cena){
  g.fillStyle = state.cores.fundo;
  g.fillRect(0, 0, w, h);
  if (cena && cena.params && cena.params.fundo === 'gradiente'){
    var grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, hexA(state.cores.destaque, 0.6));
    grad.addColorStop(1, hexA(state.cores.destaque, 0));
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
  }
  if (bgImg && bgImg.complete && bgImg.naturalWidth){
    var iw = bgImg.naturalWidth, ih = bgImg.naturalHeight;
    var dw, dh, s;
    if (state.bg.modo === 'preencher'){ s = Math.max(w / iw, h / ih); dw = iw * s; dh = ih * s; }
    else if (state.bg.modo === 'altura'){ s = h / ih; dw = iw * s; dh = h; }
    else if (state.bg.modo === 'largura'){ s = w / iw; dw = w; dh = ih * s; }
    else { dw = iw; dh = ih; }
    g.drawImage(bgImg, (w - dw) / 2, (h - dh) / 2, dw, dh);
  }
  var esc = Number(state.bg.escurecer) || 0;
  if (esc > 0){ g.fillStyle = hexA(state.cores.fundo, esc); g.fillRect(0, 0, w, h); }
}

function desenharPalavras(g, cena, t, lay, box, estilo, cores){
  var size = lay.size;
  var y0 = box.y + box.h / 2 - lay.h / 2;
  var tokens = [];
  lay.lines.forEach(function(l, li){
    var x0 = box.x + (box.w - l.w) / 2;
    var y = y0 + li * lay.lh + size * 0.82;
    l.tokens.forEach(function(tok){ tokens.push({ w: tok.t, x: x0 + tok.x, y: y, ww: tok.ww }); });
  });
  var ATIVO = cores.destaque, TXT = cores.texto, APAGADO = hexA(cores.texto, 0.16);

  if (estilo === 'focus'){
    var cur = -1;
    for (var i = 0; i < tokens.length; i++){ if (tokens[i].w.aparece <= t) cur = i; }
    g.font = '800 ' + size + 'px ' + FONT;
    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    tokens.forEach(function(tk, i){
      var w = tk.w, falado = i <= cur;
      g.fillStyle = w.kw ? (falado ? ATIVO : hexA(cores.destaque, 0.28)) : (falado ? TXT : APAGADO);
      g.fillText(w.text, tk.x, tk.y);
    });
    return;
  }

  if (estilo === 'marker'){
    var fade = clamp01(t / 0.25);
    g.font = '800 ' + size + 'px ' + FONT;
    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    tokens.forEach(function(tk){
      var w = tk.w;
      if (!w.kw || t < w.aparece) return;
      var p = easeOutCubic(clamp01((t - w.aparece) / 0.2));
      g.save();
      g.globalAlpha = fade;
      g.fillStyle = ATIVO;
      var padX = size * 0.09;
      roundRectPath(g, tk.x - padX, tk.y - size * 0.86, (tk.ww + padX * 2) * p, size * 1.05, size * 0.12);
      g.fill();
      g.restore();
    });
    tokens.forEach(function(tk){
      var w = tk.w;
      var marcado = w.kw && t >= w.aparece + 0.16;
      g.save();
      g.globalAlpha = fade;
      g.fillStyle = marcado ? cores.fundo : TXT;
      g.fillText(w.text, tk.x, tk.y);
      g.restore();
    });
    return;
  }

  if (estilo === 'type'){
    var lastX = 0, lastY = 0, any = false;
    g.font = '800 ' + size + 'px ' + FONT;
    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    tokens.forEach(function(tk){
      var w = tk.w;
      if (t < w.aparece) return;
      any = true;
      g.fillStyle = w.kw ? ATIVO : TXT;
      g.fillText(w.text, tk.x, tk.y);
      lastX = tk.x + tk.ww; lastY = tk.y;
    });
    if (any && Math.floor(t * 2.5) % 2 === 0){
      g.fillStyle = ATIVO;
      g.fillRect(lastX + size * 0.05, lastY - size * 0.78, size * 0.08, size * 0.86);
    }
    return;
  }

  if (estilo === 'rise'){
    g.font = '800 ' + size + 'px ' + FONT;
    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    tokens.forEach(function(tk){
      var w = tk.w;
      if (t < w.aparece) return;
      var p = clamp01((t - w.aparece) / 0.26);
      var e = easeOutCubic(p);
      g.save();
      g.globalAlpha = p;
      g.fillStyle = w.kw ? ATIVO : TXT;
      g.fillText(w.text, tk.x, tk.y + (1 - e) * size * 0.55);
      g.restore();
    });
    return;
  }

  tokens.forEach(function(tk){
    var w = tk.w;
    if (t < w.aparece) return;
    var p = clamp01((t - w.aparece) / 0.2);
    var e = easeOutBack(p);
    var scale = 0.72 + 0.28 * e;
    if (w.kw) scale *= 1 + 0.06 * Math.sin(p * Math.PI);
    var cx = tk.x + tk.ww / 2, cy = tk.y - size * 0.3;
    g.save();
    g.globalAlpha = clamp01(p * 2.2);
    g.translate(cx, cy);
    g.scale(scale, scale);
    g.translate(-cx, -cy);
    g.font = '800 ' + size + 'px ' + FONT;
    g.fillStyle = w.kw ? ATIVO : TXT;
    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.fillText(w.text, tk.x, tk.y);
    g.restore();
  });
}

/* ---------- ilustrações ---------- */

function ilBalanca(g, p, t, cores){
  var lado = String(p.lado || 'direita').toLowerCase();
  var forca = Number(p.forca);
  if (!isFinite(forca) || forca <= 0) forca = 0.8;
  forca = clamp(forca, 0.15, 1);
  var prog = easeOutCubic(clamp01(t / 0.9));
  var wob = Math.sin(t * 5) * Math.exp(-t * 2.2) * 0.10;
  var sinal = (lado === 'esquerda') ? -1 : 1;
  var ang = sinal * forca * 0.30 * (prog + wob);
  var L = 330, pivotY = -290, corda = 100, R = 120;

  g.lineCap = 'round';
  g.strokeStyle = cores.texto;
  g.lineWidth = 22;
  g.beginPath(); g.moveTo(0, pivotY); g.lineTo(0, 300); g.stroke();

  g.fillStyle = cores.texto;
  g.beginPath();
  g.moveTo(-150, 400); g.lineTo(150, 400); g.lineTo(40, 300); g.lineTo(-40, 300);
  g.closePath(); g.fill();

  g.beginPath(); g.arc(0, pivotY, 26, 0, Math.PI * 2); g.fill();

  var ex = [-L * Math.cos(ang), L * Math.cos(ang)];
  var ey = [pivotY - L * Math.sin(ang), pivotY + L * Math.sin(ang)];

  g.strokeStyle = cores.texto;
  g.lineWidth = 26;
  g.beginPath(); g.moveTo(ex[0], ey[0]); g.lineTo(ex[1], ey[1]); g.stroke();

  for (var i = 0; i < 2; i++){
    var px = ex[i], py = ey[i] + corda;
    g.strokeStyle = hexA(cores.texto, 0.5);
    g.lineWidth = 8;
    g.beginPath();
    g.moveTo(px - 70, py); g.lineTo(ex[i], ey[i]); g.lineTo(px + 70, py);
    g.stroke();
    g.strokeStyle = cores.texto;
    g.lineWidth = 18;
    g.beginPath(); g.arc(px, py, R, 0, Math.PI); g.stroke();
  }

  var hi = (lado === 'esquerda') ? 0 : 1;
  var temBoletos = (p.boletos === 'esq' || p.boletos === 'drt');
  var bi = (p.boletos === 'esq') ? 0 : 1;

  if (!temBoletos || bi !== hi){
    var hx = ex[hi], hy = ey[hi] + corda;
    var coins = [[-70,-22],[0,-22],[70,-22],[-36,-76],[36,-76],[0,-130]];
    for (var k = 0; k < coins.length; k++){
      var ap = clamp01((t - 0.5 - k * 0.09) / 0.25);
      if (ap <= 0) continue;
      var e = easeOutBack(ap);
      var r = Math.max(0, 32 * e);
      var cxp = hx + coins[k][0], cyp = hy + coins[k][1] - (1 - ap) * 40;
      g.fillStyle = cores.destaque;
      g.beginPath(); g.arc(cxp, cyp, r, 0, Math.PI * 2); g.fill();
      g.strokeStyle = hexA(cores.fundo, 0.45);
      g.lineWidth = 6;
      g.beginPath(); g.arc(cxp, cyp, r * 0.55, 0, Math.PI * 2); g.stroke();
    }
  }

  if (temBoletos){
    var bx = ex[bi], by = ey[bi] + corda;
    for (var b = 0; b < 4; b++){
      var ap2 = clamp01((t - 0.5 - b * 0.1) / 0.25);
      if (ap2 <= 0) continue;
      g.save();
      g.translate(bx + (b % 2 ? 16 : -16), by - 16 - b * 30 - (1 - ap2) * 60);
      g.rotate(b % 2 ? 0.05 : -0.05);
      g.globalAlpha = ap2;
      g.fillStyle = hexA(cores.texto, 0.9);
      roundRectPath(g, -66, -20, 132, 40, 6);
      g.fill();
      g.fillStyle = hexA(cores.fundo, 0.55);
      g.fillRect(-46, -8, 62, 5);
      g.fillRect(-46, 4, 40, 5);
      g.restore();
    }
  }

  g.font = '800 58px ' + FONT;
  g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  var ly = [ey[0] + corda + R + 96, ey[1] + corda + R + 96];
  if (p.esq){ g.fillStyle = (hi === 0) ? cores.destaque : cores.texto; g.fillText(p.esq, ex[0], ly[0]); }
  if (p.drt){ g.fillStyle = (hi === 1) ? cores.destaque : cores.texto; g.fillText(p.drt, ex[1], ly[1]); }

  if (p.xis === 'esq' || p.xis === 'drt'){
    var xi = (p.xis === 'esq') ? 0 : 1;
    var xp = clamp01((t - 1.0) / 0.3);
    if (xp > 0){
      var kk = 62 * easeOutCubic(xp);
      g.save();
      g.translate(ex[xi], ly[xi] - 22);
      g.strokeStyle = cores.destaque;
      g.lineWidth = 14; g.lineCap = 'round';
      g.beginPath(); g.moveTo(-kk, -kk); g.lineTo(kk, kk); g.stroke();
      g.beginPath(); g.moveTo(kk, -kk); g.lineTo(-kk, kk); g.stroke();
      g.restore();
    }
  }
}

function ilBarras(g, p, t, cores){
  var vals = String(p.valores || '30,55,80').split(',').map(function(v){ var n = Number(v); return isFinite(n) ? n : 0; });
  if (!vals.length) vals = [30, 55, 80];
  var maxV = Math.max.apply(null, vals);
  var maxRef = Number(p.max);
  if (!isFinite(maxRef) || maxRef < maxV) maxRef = maxV || 1;
  var labels = String(p.labels || '').split('|');
  var dest = Number(p.destaque);
  dest = (isFinite(dest) && dest >= 1 && dest <= vals.length) ? dest - 1 : vals.length - 1;

  var n = vals.length;
  var totalW = Math.min(780, n * 180);
  var gap = 36;
  var bw = (totalW - gap * (n - 1)) / n;
  var x0 = -totalW / 2;
  var baseY = 300, topY = -300;

  g.strokeStyle = hexA(cores.texto, 0.35);
  g.lineWidth = 10;
  g.beginPath(); g.moveTo(x0 - 30, baseY); g.lineTo(x0 + totalW + 30, baseY); g.stroke();

  vals.forEach(function(v, i){
    var pr = easeOutCubic(clamp01((t - i * 0.12) / 0.6));
    var h = (baseY - topY) * (v / maxRef) * pr;
    var x = x0 + i * (bw + gap);
    g.fillStyle = (i === dest) ? cores.destaque : hexA(cores.texto, 0.28);
    roundRectPath(g, x, baseY - h, bw, h, 18);
    g.fill();
    g.save();
    g.globalAlpha = pr;
    g.fillStyle = (i === dest) ? cores.destaque : cores.texto;
    g.font = '800 56px ' + FONT;
    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.fillText(String(v), x + bw / 2, baseY - h - 22);
    if (labels[i]){
      g.fillStyle = hexA(cores.texto, 0.7);
      g.font = '600 46px ' + FONT;
      g.fillText(labels[i], x + bw / 2, baseY + 80);
    }
    g.restore();
  });
}

function ilSeta(g, p, t, cores){
  var sobe = String(p.direcao || 'sobe').toLowerCase() !== 'desce';
  var pr = easeOutCubic(clamp01(t / 0.7));
  var yStart = sobe ? 300 : -300;
  var yEnd = sobe ? -280 : 280;
  var y = yStart + (yEnd - yStart) * pr;
  var ax = -120;

  g.strokeStyle = cores.destaque;
  g.lineWidth = 46; g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(ax, yStart); g.lineTo(ax, y); g.stroke();

  var hw = 110;
  g.beginPath();
  g.moveTo(ax - hw, sobe ? y + hw : y - hw);
  g.lineTo(ax, y);
  g.lineTo(ax + hw, sobe ? y + hw : y - hw);
  g.stroke();

  if (p.valor){
    g.fillStyle = cores.texto;
    g.font = '800 150px ' + FONT;
    g.textAlign = 'left'; g.textBaseline = 'middle';
    g.fillText(p.valor, 40, 0);
  }
}

function ilRosca(g, p, t, cores){
  var v = clamp(Number(p.valor) || 70, 0, 100);
  var pr = easeOutCubic(clamp01(t / 0.9));
  var R = 250;
  g.lineWidth = 46; g.lineCap = 'round';
  g.strokeStyle = hexA(cores.texto, 0.18);
  g.beginPath(); g.arc(0, 0, R, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = cores.destaque;
  g.beginPath();
  g.arc(0, 0, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (v / 100) * pr);
  g.stroke();
  g.fillStyle = cores.texto;
  g.font = '800 150px ' + FONT;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(Math.round(v * pr) + '%', 0, 0);
  if (p.label){
    g.font = '600 52px ' + FONT;
    g.fillStyle = hexA(cores.texto, 0.7);
    g.fillText(p.label, 0, 160);
  }
}

function ilSelo(g, p, t, cores){
  var xis = String(p.tipo || 'check').toLowerCase() === 'xis';
  var pr = easeOutCubic(clamp01(t / 0.6));
  var R = 260;
  g.lineWidth = 30; g.lineCap = 'round'; g.lineJoin = 'round';
  g.strokeStyle = xis ? hexA(cores.texto, 0.5) : cores.destaque;
  g.beginPath();
  g.arc(0, 0, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pr);
  g.stroke();

  g.strokeStyle = xis ? cores.destaque : cores.texto;
  g.lineWidth = 44;
  if (xis){
    var p2 = easeOutCubic(clamp01((t - 0.4) / 0.3));
    if (p2 > 0){ g.beginPath(); g.moveTo(-110, -110); g.lineTo(-110 + 220 * p2, -110 + 220 * p2); g.stroke(); }
    var p3 = easeOutCubic(clamp01((t - 0.72) / 0.3));
    if (p3 > 0){ g.beginPath(); g.moveTo(110, -110); g.lineTo(110 - 220 * p3, -110 + 220 * p3); g.stroke(); }
  } else {
    var p4 = easeOutCubic(clamp01((t - 0.45) / 0.4));
    if (p4 > 0){
      var a = [-120, 10], b = [-30, 105], c = [130, -100];
      var s1 = Math.sqrt(Math.pow(a[0]-b[0],2) + Math.pow(a[1]-b[1],2));
      var s2 = Math.sqrt(Math.pow(b[0]-c[0],2) + Math.pow(b[1]-c[1],2));
      var d = (s1 + s2) * p4;
      g.beginPath();
      g.moveTo(a[0], a[1]);
      if (d <= s1){
        var q = d / s1;
        g.lineTo(a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q);
      } else {
        g.lineTo(b[0], b[1]);
        var q2 = (d - s1) / s2;
        g.lineTo(b[0] + (c[0] - b[0]) * q2, b[1] + (c[1] - b[1]) * q2);
      }
      g.stroke();
    }
  }
}

function chaveForma(g, cores){
  g.strokeStyle = cores.destaque;
  g.lineWidth = 22;
  g.lineCap = 'round';
  g.beginPath(); g.arc(0, -40, 46, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.moveTo(0, 6); g.lineTo(0, 150); g.stroke();
  g.beginPath(); g.moveTo(0, 88); g.lineTo(42, 88); g.stroke();
  g.beginPath(); g.moveTo(0, 128); g.lineTo(32, 128); g.stroke();
}

function ilCarro(g, p, t, cores){
  var pr = easeOutCubic(clamp01(t / 0.4));
  var len = 2200;

  g.save();
  g.translate(0, 40);
  g.strokeStyle = cores.texto;
  g.lineWidth = 14;
  g.lineJoin = 'round';
  g.lineCap = 'round';

  g.beginPath();
  g.moveTo(-380, 120);
  g.lineTo(-380, 20);
  g.quadraticCurveTo(-380, -60, -300, -70);
  g.lineTo(-180, -70);
  g.lineTo(-110, -190);
  g.quadraticCurveTo(-90, -225, -45, -225);
  g.lineTo(90, -225);
  g.quadraticCurveTo(140, -225, 170, -180);
  g.lineTo(235, -70);
  g.lineTo(330, -70);
  g.quadraticCurveTo(390, -60, 390, 20);
  g.lineTo(390, 120);
  g.lineTo(-380, 120);
  g.closePath();
  g.setLineDash([len]);
  g.lineDashOffset = len * (1 - pr);
  g.stroke();

  var wp = easeOutCubic(clamp01((t - 0.3) / 0.35));
  if (wp > 0){
    g.setLineDash([700]);
    g.lineDashOffset = 700 * (1 - wp);
    g.beginPath(); g.arc(-235, 130, 84, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(250, 130, 84, 0, Math.PI * 2); g.stroke();
  }
  g.setLineDash([]);
  g.restore();

  if (String(p.chave) !== '0'){
    g.save();
    g.translate(0, -420);
    g.rotate(t * 1.4);
    chaveForma(g, cores);
    g.restore();
  }
}

function icone(g, nome, cx, cy, s, cores){
  g.save();
  g.translate(cx, cy);
  g.scale(s, s);
  g.strokeStyle = cores.destaque;
  g.lineWidth = 18;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  if (nome === 'chave'){
    g.beginPath(); g.arc(-30, -30, 52, Math.PI * 0.15, Math.PI * 1.85); g.stroke();
    g.beginPath(); g.moveTo(-4, 12); g.lineTo(92, 108); g.stroke();
  } else if (nome === 'escudo'){
    g.beginPath();
    g.moveTo(0, -110);
    g.quadraticCurveTo(64, -88, 102, -76);
    g.quadraticCurveTo(102, 34, 0, 110);
    g.quadraticCurveTo(-102, 34, -102, -76);
    g.quadraticCurveTo(-64, -88, 0, -110);
    g.closePath();
    g.stroke();
  } else {
    g.beginPath();
    g.moveTo(-76, -112); g.lineTo(34, -112); g.lineTo(86, -60); g.lineTo(86, 112); g.lineTo(-76, 112);
    g.closePath(); g.stroke();
    g.beginPath(); g.moveTo(-46, -50); g.lineTo(52, -50); g.stroke();
    g.beginPath(); g.moveTo(-46, 0); g.lineTo(52, 0); g.stroke();
    g.beginPath(); g.moveTo(-46, 50); g.lineTo(20, 50); g.stroke();
  }
  g.restore();
}

function ilCards(g, p, t, cores){
  var labels = String(p.labels || 'Item 1|Item 2|Item 3').split('|');
  var icons = String(p.icons || 'chave|escudo|documento').split('|');
  var n = labels.length;
  var cw = 280, ch = 330, gap = 26;
  var totalW = n * cw + (n - 1) * gap;
  var x0 = -totalW / 2;
  var y = -130;

  for (var i = 0; i < n; i++){
    var pr = easeOutCubic(clamp01((t - i * 0.45) / 0.4));
    if (pr <= 0) continue;
    var x = x0 + i * (cw + gap);
    var sc = 0.72 + 0.28 * pr;
    g.save();
    g.globalAlpha = clamp01(pr * 1.4);
    g.translate(x + cw / 2, y + ch / 2);
    g.scale(sc, sc);
    g.translate(-(x + cw / 2), -(y + ch / 2));

    g.fillStyle = hexA(cores.texto, 0.09);
    roundRectPath(g, x, y, cw, ch, 26);
    g.fill();
    g.strokeStyle = hexA(cores.texto, 0.32);
    g.lineWidth = 6;
    g.stroke();

    icone(g, String(icons[i] || 'escudo').trim(), x + cw / 2, y + 118, 0.78, cores);

    var lab = String(labels[i] || '').trim();
    fitFont(g, lab, cw - 28, 46, 700);
    g.fillStyle = cores.texto;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(lab, x + cw / 2, y + 268);

    var ck = easeOutBack(clamp01((t - i * 0.45 - 0.22) / 0.3));
    if (ck > 0){
      g.save();
      g.translate(x + cw - 44, y + 44);
      g.scale(ck, ck);
      g.strokeStyle = cores.destaque;
      g.lineWidth = 14;
      g.lineCap = 'round';
      g.lineJoin = 'round';
      g.beginPath();
      g.moveTo(-20, 0); g.lineTo(-4, 16); g.lineTo(24, -16);
      g.stroke();
      g.restore();
    }
    g.restore();
  }

  if (p.selo){
    var sp = easeOutCubic(clamp01((t - 1.55) / 0.35));
    if (sp > 0){
      g.save();
      g.translate(0, 320);
      g.rotate(-0.1);
      g.globalAlpha = sp;
      var s2 = 0.82 + 0.18 * sp;
      g.scale(s2, s2);
      g.strokeStyle = cores.destaque;
      g.lineWidth = 14;
      roundRectPath(g, -230, -78, 460, 156, 22);
      g.stroke();
      g.fillStyle = cores.destaque;
      g.font = '800 90px ' + FONT;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(String(p.selo), 0, 4);
      g.restore();
    }
  }
}

function carroForma(g, x, y, s, cor, fundo){
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  g.fillStyle = cor;
  roundRectPath(g, -170, -30, 340, 92, 26);
  g.fill();
  g.beginPath();
  g.moveTo(-118, -30);
  g.lineTo(-68, -112);
  g.quadraticCurveTo(-52, -132, -26, -132);
  g.lineTo(50, -132);
  g.quadraticCurveTo(82, -132, 102, -106);
  g.lineTo(142, -30);
  g.closePath();
  g.fill();
  g.fillStyle = fundo;
  g.beginPath(); g.arc(-98, 62, 38, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.arc(98, 62, 38, 0, Math.PI * 2); g.fill();
  g.restore();
}

function ilTroca(g, p, t, cores){
  var y = 10;
  var outA = easeOutCubic(clamp01(t / 0.55));
  var inB = easeOutCubic(clamp01((t - 0.42) / 0.55));

  if (outA < 1){
    g.globalAlpha = 1 - outA * 0.6;
    carroForma(g, -600 * outA, y, 1.5, cores.texto, state.cores.fundo);
    g.globalAlpha = 1;
  }
  if (inB > 0){
    g.globalAlpha = clamp01(inB * 1.3);
    carroForma(g, 620 * (1 - inB), y, 1.5, cores.destaque, state.cores.fundo);
    g.globalAlpha = 1;
  }

  if (p.rotulo){
    var lp = clamp01((t - 0.95) / 0.85);
    if (lp > 0 && lp < 1){
      g.save();
      g.globalAlpha = 1 - lp;
      g.translate(0, 250 + lp * 280);
      g.rotate(0.08);
      g.fillStyle = cores.texto;
      roundRectPath(g, -158, -48, 316, 96, 16);
      g.fill();
      g.fillStyle = state.cores.fundo;
      g.font = '800 52px ' + FONT;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(String(p.rotulo), 0, 2);
      g.restore();
    }
  }

  if (p.marca){
    g.save();
    g.globalAlpha = 0.75;
    g.fillStyle = cores.texto;
    g.font = '700 38px ' + FONT;
    g.textAlign = 'right';
    g.textBaseline = 'top';
    g.fillText(String(p.marca), 470, -480);
    g.restore();
  }
}

function ilLogo(g, p, t, cores){
  var bp = easeOutBack(clamp01(t / 0.5));
  g.save();
  g.translate(0, -120);
  g.scale(0.78 + 0.22 * bp, 0.78 + 0.22 * bp);
  g.fillStyle = cores.texto;
  g.font = '800 96px ' + FONT;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(String(p.texto || 'Carrera Signature'), 0, 0);
  g.restore();

  if (String(p.seta) !== '0'){
    var pul = 0.5 + 0.5 * Math.sin(t * 4.5);
    var ay = 20 + pul * 46;
    g.save();
    g.strokeStyle = cores.texto;
    g.lineWidth = 26;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.beginPath(); g.moveTo(0, ay); g.lineTo(0, ay + 130); g.stroke();
    g.beginPath(); g.moveTo(-62, ay + 74); g.lineTo(0, ay + 136); g.lineTo(62, ay + 74); g.stroke();
    g.restore();
  }

  g.save();
  g.globalAlpha = 0.45;
  carroForma(g, 300, 360, 0.62, cores.texto, state.cores.fundo);
  g.restore();
}

function desenharIlustracao(g, cena, t, box, cores){
  var s = Math.min(box.w, box.h) / 1000;
  g.save();
  g.translate(box.x + box.w / 2, box.y + box.h / 2);
  g.scale(s, s);
  var p = cena.params || {};
  if (cena.nome === 'balanca') ilBalanca(g, p, t, cores);
  else if (cena.nome === 'barras') ilBarras(g, p, t, cores);
  else if (cena.nome === 'seta') ilSeta(g, p, t, cores);
  else if (cena.nome === 'rosca') ilRosca(g, p, t, cores);
  else if (cena.nome === 'selo') ilSelo(g, p, t, cores);
  else if (cena.nome === 'carro') ilCarro(g, p, t, cores);
  else if (cena.nome === 'cards') ilCards(g, p, t, cores);
  else if (cena.nome === 'troca') ilTroca(g, p, t, cores);
  else if (cena.nome === 'logo') ilLogo(g, p, t, cores);
  g.restore();
}

function desenharCenaAlvo(g, cena, t, idx, w, h){
  desenharFundo(g, w, h, cena);
  var cores = state.cores;
  var fmt = FORMATOS[state.formato];
  var estilo = cena.estilo || (state.estilo === 'auto' ? ESTILOS[idx % ESTILOS.length] : state.estilo);

  if (cena.tipo === 'ilustracao'){
    if (cena.words && cena.words.length){
      var layT = getLayout(cena.words, state.formato, 3, Math.round(w * 0.84), Math.round(fmt.sizeMax * 0.7), 34);
      desenharPalavras(g, cena, t, layT, { x: w * 0.06, y: h * 0.04, w: w * 0.88, h: h * 0.36 }, estilo, cores);
      desenharIlustracao(g, cena, t, { x: w * 0.08, y: h * 0.42, w: w * 0.84, h: h * 0.54 }, cores);
    } else {
      desenharIlustracao(g, cena, t, { x: w * 0.10, y: h * 0.12, w: w * 0.80, h: h * 0.76 }, cores);
    }
    return;
  }

  var lay = getLayout(cena.words, state.formato, fmt.maxLinhas, fmt.maxW, fmt.sizeMax, fmt.sizeMin);
  desenharPalavras(g, cena, t, lay, { x: 0, y: 0, w: w, h: h }, estilo, cores);
}

function aplicarTransicao(g, src, tipo, p, w, h){
  var e = easeOutCubic(p);
  g.save();
  if (tipo === 'fade'){ g.globalAlpha = p; g.drawImage(src, 0, 0); }
  else if (tipo === 'slide'){ g.drawImage(src, (1 - e) * w, 0); }
  else if (tipo === 'sobe'){ g.drawImage(src, 0, (1 - e) * h); }
  else if (tipo === 'zoom'){
    g.globalAlpha = p;
    g.translate(w / 2, h / 2);
    g.scale(0.88 + 0.12 * e, 0.88 + 0.12 * e);
    g.translate(-w / 2, -h / 2);
    g.drawImage(src, 0, 0);
  }
  else if (tipo === 'cortina'){
    g.beginPath(); g.rect(0, 0, w * e, h); g.clip();
    g.drawImage(src, 0, 0);
  }
  else { g.drawImage(src, 0, 0); }
  g.restore();
}

function desenharQuadro(m, t){
  var fmt = FORMATOS[state.formato];
  W = fmt.w; H = fmt.h;
  if (canvas.width !== W || canvas.height !== H){
    canvas.width = W; canvas.height = H;
    off.width = W; off.height = H;
  }
  ctx.fillStyle = state.cores.fundo;
  ctx.fillRect(0, 0, W, H);
  if (!m.cenas.length) return;

  var idx = m.cenas.length - 1;
  for (var i = 0; i < m.cenas.length; i++){
    if (t >= m.cenas[i].inicio && t < m.cenas[i].inicio + m.cenas[i].duracao){ idx = i; break; }
  }
  var cena = m.cenas[idx];
  var local = t - cena.inicio;
  var trans = (state.transicao === 'auto') ? TRANSICOES[idx % TRANSICOES.length] : state.transicao;
  var td = (trans === 'corte') ? 0 : 0.42;

  if (idx > 0 && td > 0 && local < td){
    var prev = m.cenas[idx - 1];
    desenharCenaAlvo(ctx, prev, prev.duracao, idx - 1, W, H);
    octx.clearRect(0, 0, W, H);
    desenharCenaAlvo(octx, cena, local, idx, W, H);
    aplicarTransicao(ctx, off, trans, local / td, W, H);
  } else {
    desenharCenaAlvo(ctx, cena, local, idx, W, H);
  }
}

function desenhar(){
  var m = montar();
  var maxT = Math.max(0, m.total - 0.001);
  desenharQuadro(m, Math.min(currentT, maxT));
}
function aplicarFormato(){
  var fmt = FORMATOS[state.formato];
  W = fmt.w; H = fmt.h;
  canvas.width = W; canvas.height = H;
  off.width = W; off.height = H;
  desenhar();
}
function loop(){
  if (!playing) return;
  var m = montar();
  var t = (performance.now() - t0) / 1000;
  if (t >= m.total){ t0 = performance.now(); t = 0; }
  currentT = t;
  desenharQuadro(m, t);
  requestAnimationFrame(loop);
}
function play(){
  if (playing || exportando) return;
  playing = true;
  t0 = performance.now() - currentT * 1000;
  document.getElementById('btnPlay').textContent = 'Pausar';
  requestAnimationFrame(loop);
}
function pause(){
  playing = false;
  document.getElementById('btnPlay').textContent = 'Tocar';
}
function pickMime(){
  var cands = ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
  for (var i = 0; i < cands.length; i++){
    if (window.MediaRecorder && MediaRecorder.isTypeSupported(cands[i])) return cands[i];
  }
  return '';
}
function exportar(){
  if (exportando) return;
  pause();
  var m = montar();
  if (!m.cenas.length){ setStatus('Escreva um roteiro primeiro.'); return; }
  var fmt = FORMATOS[state.formato];
  W = fmt.w; H = fmt.h;
  canvas.width = W; canvas.height = H;
  off.width = W; off.height = H;
  var mime = pickMime();
  if (!window.MediaRecorder || !mime){ setStatus('Este navegador não permite gravar vídeo. Tente no Chrome.'); return; }

  exportando = true;
  document.getElementById('btnExport').disabled = true;

  var stream = canvas.captureStream(30);
  var rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 14000000 });
  var chunks = [];
  rec.ondataavailable = function(e){ if (e.data && e.data.size) chunks.push(e.data); };
  rec.onstop = function(){
    var type = mime.indexOf('mp4') >= 0 ? 'video/mp4' : 'video/webm';
    var blob = new Blob(chunks, { type: type });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = (state.slug || 'video') + (type === 'video/mp4' ? '.mp4' : '.webm');
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function(){ URL.revokeObjectURL(url); }, 5000);
    exportando = false;
    document.getElementById('btnExport').disabled = false;
    setStatus('Pronto. O arquivo foi baixado.');
    currentT = 0;
    desenhar();
  };

  rec.start();
  var start = performance.now();
  setStatus('Gravando... o vídeo sai em tempo real, leva ' + m.total.toFixed(1) + 's.');
  var tick = function(){
    var t = (performance.now() - start) / 1000;
    desenharQuadro(m, Math.min(t, m.total - 0.001));
    setStatus('Gravando ' + Math.min(t, m.total).toFixed(1) + 's de ' + m.total.toFixed(1) + 's');
    if (t >= m.total){ rec.stop(); return; }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
function carregarBg(){
  if (!state.bg.data){ bgImg = null; desenhar(); return; }
  var im = new Image();
  im.onload = function(){ bgImg = im; desenhar(); };
  im.src = state.bg.data;
}

var elRoteiro = document.getElementById('roteiro');
var elFormato = document.getElementById('formato');
var elEstilo = document.getElementById('estilo');
var elTransicao = document.getElementById('transicao');
var elRitmo = document.getElementById('ritmo');
var elSlug = document.getElementById('slug');
var elCFundo = document.getElementById('cFundo');
var elCTexto = document.getElementById('cTexto');
var elCDestaque = document.getElementById('cDestaque');
var elBgModo = document.getElementById('bgModo');
var elBgEsc = document.getElementById('bgEsc');
var elBgFile = document.getElementById('bgFile');
var elVersao = document.getElementById('versao');

function syncUI(){
  elRoteiro.value = state.roteiro;
  elFormato.value = state.formato;
  elEstilo.value = state.estilo;
  elTransicao.value = state.transicao;
  elRitmo.value = state.ritmo;
  elSlug.value = state.slug;
  elCFundo.value = state.cores.fundo;
  elCTexto.value = state.cores.texto;
  elCDestaque.value = state.cores.destaque;
  elBgModo.value = state.bg.modo;
  elBgEsc.value = state.bg.escurecer;
  if (elVersao) elVersao.textContent = state.versao ? ('projeto ' + state.versao) : '';
}

function aplicarProjeto(p, forcar){
  if (!p || !p.versao) return;
  if (!forcar && p.versao === state.versao) return;
  state.versao = p.versao;
  if (typeof p.roteiro === 'string') state.roteiro = p.roteiro;
  if (p.formato) state.formato = p.formato;
  if (p.estilo) state.estilo = p.estilo;
  if (p.transicao) state.transicao = p.transicao;
  if (typeof p.ritmo === 'number') state.ritmo = p.ritmo;
  if (p.slug) state.slug = p.slug;
  if (p.cores) state.cores = { fundo: p.cores.fundo || state.cores.fundo, texto: p.cores.texto || state.cores.texto, destaque: p.cores.destaque || state.cores.destaque };
  if (p.bg){
    if (p.bg.modo) state.bg.modo = p.bg.modo;
    if (typeof p.bg.escurecer === 'number') state.bg.escurecer = p.bg.escurecer;
  }
  syncUI();
  salvar();
  aplicarFormato();
  setStatus(forcar ? 'Projeto recarregado do repositório.' : 'Projeto atualizado: ' + p.versao);
}

function carregarProjeto(forcar){
  if (typeof fetch !== 'function') return;
  fetch('projeto.json', { cache: 'no-store' })
    .then(function(r){ return r.ok ? r.json() : null; })
    .then(function(p){ if (p) aplicarProjeto(p, forcar); })
    .catch(function(){});
}

elRoteiro.addEventListener('input', function(){ state.roteiro = elRoteiro.value; salvar(); desenhar(); });
elFormato.addEventListener('change', function(){ state.formato = elFormato.value; salvar(); aplicarFormato(); });
elEstilo.addEventListener('change', function(){ state.estilo = elEstilo.value; salvar(); desenhar(); });
elTransicao.addEventListener('change', function(){ state.transicao = elTransicao.value; salvar(); desenhar(); });
elRitmo.addEventListener('input', function(){ state.ritmo = Number(elRitmo.value) || 1; salvar(); desenhar(); });
elSlug.addEventListener('input', function(){ state.slug = elSlug.value; salvar(); });
elCFundo.addEventListener('input', function(){ state.cores.fundo = elCFundo.value; salvar(); desenhar(); });
elCTexto.addEventListener('input', function(){ state.cores.texto = elCTexto.value; salvar(); desenhar(); });
elCDestaque.addEventListener('input', function(){ state.cores.destaque = elCDestaque.value; salvar(); desenhar(); });
elBgModo.addEventListener('change', function(){ state.bg.modo = elBgModo.value; salvar(); desenhar(); });
elBgEsc.addEventListener('input', function(){ state.bg.escurecer = Number(elBgEsc.value) || 0; salvar(); desenhar(); });

elBgFile.addEventListener('change', function(e){
  var f = e.target.files && e.target.files[0];
  if (!f) return;
  var fr = new FileReader();
  fr.onload = function(){ state.bg.data = String(fr.result); salvar(); carregarBg(); };
  fr.readAsDataURL(f);
});
document.getElementById('btnBgOff').addEventListener('click', function(){
  state.bg.data = null;
  elBgFile.value = '';
  salvar();
  carregarBg();
});
document.getElementById('btnExemplo').addEventListener('click', function(){
  state.roteiro = EXEMPLO;
  elRoteiro.value = EXEMPLO;
  salvar();
  desenhar();
});
document.getElementById('btnProjeto').addEventListener('click', function(){ carregarProjeto(true); });
document.getElementById('btnPlay').addEventListener('click', function(){ playing ? pause() : play(); });
document.getElementById('btnExport').addEventListener('click', exportar);

syncUI();
aplicarFormato();
carregarBg();
setStatus('Pronto.');
carregarProjeto(false);
play();
})();
