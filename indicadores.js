// Indicadores (17/12/2026): mostra no celular os números e gráficos que a planilha já calcula.
// Lê com acao=ler (script versão 3) e acha cada pedaço pelo texto do rótulo, não pelo número da linha,
// para continuar funcionando se as abas ganharem ou perderem linhas.
var abaInd = 'mes', mesInd = new Date().getMonth(), catInd = 'Alimentação';
var CACHE_IND = ler('indicadores', {});

// ---------- leitura da grade ----------
function colNum(l) { var n = 0; for (var i = 0; i < l.length; i++) n = n * 26 + l.charCodeAt(i) - 64; return n; }
function Grade(f) {
  var g = { t: f.textos || [], v: f.valores || [], l0: f.linha, c0: f.coluna };
  g.tx = function (col, lin) { var r = g.t[lin - g.l0], c = colNum(col) - g.c0; return r && r[c] !== undefined ? String(r[c]).trim() : ''; };
  g.vl = function (col, lin) { var r = g.v[lin - g.l0], c = colNum(col) - g.c0; var x = r ? r[c] : ''; return typeof x === 'number' ? x : numero(x) || 0; };
  // primeira linha (a partir de 'de') em que a coluna tem exatamente o texto (ou começa com ele, se prefixo)
  g.acha = function (texto, col, de, prefixo) {
    col = col || 'D';
    for (var l = Math.max(de || g.l0, g.l0); l < g.l0 + g.t.length; l++) {
      var t = g.tx(col, l);
      if (prefixo ? t.indexOf(texto) === 0 : t === texto) return l;
    }
    return 0;
  };
  g.fim = function () { return g.l0 + g.t.length - 1; };
  return g;
}
// linhas de uma tabela: da linha 'ini' até a linha cujo 1º campo é "Total" (ou até 'max' linhas)
function tabela(g, cols, ini, max, paraNoVazio) {
  var out = [];
  for (var l = ini; l <= g.fim() && out.length < (max || 200); l++) {
    var nome = g.tx(cols[0], l);
    if (nome === 'Total') break;
    if (!nome) { if (paraNoVazio) break; continue; }
    out.push({ l: l, c: cols.map(function (c) { return g.tx(c, l); }), n: cols.map(function (c) { return g.vl(c, l); }) });
  }
  return out;
}

// ---------- pedaços de tela ----------
function sec(titulo, corpo, sub) {
  return '<section class="ind"><h3>' + esc(titulo) + '</h3>' + (sub ? '<div class="indsub">' + esc(sub) + '</div>' : '') + corpo + '</section>';
}
function corSeta(t, inverso) {
  if (/^▲/.test(t)) return inverso ? '#156B54' : '#D93B30';
  if (/^▼/.test(t)) return inverso ? '#D93B30' : '#156B54';
  return '';
}
// cartão: rótulo, valor, complemento (e uma 4ª linha opcional, como a seta vs mês anterior)
function kpi(rot, val, sub, extra, opc) {
  if (!rot) return '';
  opc = opc || {};
  var corV = opc.corValor || (/^-|^R\$ -/.test(val) && opc.negVermelho ? '#D93B30' : '');
  return '<div class="k' + (opc.largo ? ' largo' : '') + '"><div class="kl">' + esc(cap(rot)) + '</div><div class="kv"' + (corV ? ' style="color:' + corV + '"' : '') + '>' + esc(val || '—') + '</div>' +
    (sub ? '<div class="ks">' + esc(sub) + '</div>' : '') +
    (extra ? '<div class="ks" style="color:' + (corSeta(extra, opc.inverso) || 'var(--suave)') + '">' + esc(extra) + '</div>' : '') + '</div>';
}
function grade2(h) { return '<div class="kg">' + h + '</div>'; }
// "TOTAL DE GASTOS" → "Total de gastos"
function cap(t) { t = String(t); var base = t.replace(/\(mínimo\)/g, ''); return base === base.toUpperCase() ? t.charAt(0) + t.slice(1).toLowerCase() : t; }
function nota(t, tipo) { return t ? '<div class="indnota' + (tipo ? ' ' + tipo : '') + '">' + esc(t) + '</div>' : ''; }
function olho(t) { return t ? '<div class="olho"><b>Fique de olho</b>' + esc(t) + '</div>' : ''; }

// faixa 🎯: rótulo e texto do painel; barra e cor vêm da aba Metas do mês (mesmo rótulo)
var META_ROT = {};
function faixa(rot, texto) {
  if (!rot) return '';
  var m = META_ROT[rot], semMeta = /^sem (meta|alvo)/.test(texto);
  var barra = m && !semMeta ? '<div class="barra"><div style="width:' + Math.max(2, Math.min(100, m.p * 100)) + '%;background:' + m.cor + '"></div></div>' : '';
  return '<div class="faixa' + (semMeta ? ' vaga' : '') + '"><div class="flin"><span>🎯 ' + esc(cap(rot.replace(/^🎯\s*/, ''))) + '</span>' +
    (m && !semMeta && m.ptxt ? '<b style="color:' + m.cor + '">' + esc(m.ptxt) + '</b>' : '') + '</div>' + barra + nota(texto) + '</div>';
}
function pct(p) { return (Math.round(p * 1000) / 10).toFixed(1).replace('.', ',') + '%'; }

// ---------- gráficos (SVG feitos aqui, nas cores do manual) ----------
function rosca(itens, vazio) {
  var tot = itens.reduce(function (s, i) { return s + Math.max(0, i.v); }, 0);
  if (!tot) return '<div class="vaziog">' + esc(vazio || 'Sem valores neste mês ainda.') + '</div>';
  var R = 42, C = 2 * Math.PI * R, ac = 0, arcos = '';
  itens.forEach(function (i) {
    if (i.v <= 0) return;
    var f = i.v / tot;
    arcos += '<circle r="' + R + '" cx="60" cy="60" fill="none" stroke="' + i.cor + '" stroke-width="20" stroke-dasharray="' + (f * C) + ' ' + C + '" stroke-dashoffset="' + (-ac * C) + '" transform="rotate(-90 60 60)"/>';
    ac += f;
  });
  var leg = itens.filter(function (i) { return i.v > 0; }).map(function (i) {
    return '<div class="lgl"><i style="background:' + i.cor + '"></i><span>' + esc(i.nome) + '</span><b>' + esc(i.txt || brl(i.v)) + '</b><small>' + pct(i.v / tot) + '</small></div>';
  }).join('');
  return '<div class="rosca"><svg viewBox="0 0 120 120" width="128" height="128">' + arcos + '</svg><div class="leg">' + leg + '</div></div>';
}
// barras horizontais com nome, valor e % (uma por linha)
function barrasH(itens) {
  var max = Math.max.apply(null, itens.map(function (i) { return i.v; }).concat([0]));
  return itens.map(function (i) {
    return '<div class="bh"><div class="ml"><span><i style="background:' + i.cor + '"></i>' + esc(i.nome) + '</span><b>' + esc(i.txt) +
      (i.extra ? ' <small style="color:' + (corSeta(i.extra) || 'var(--suave)') + '">' + esc(i.extra) + '</small>' : '') + '</b></div>' +
      '<div class="barra"><div style="width:' + (max > 0 ? Math.max(i.v > 0 ? 1.5 : 0, i.v / max * 100) : 0) + '%;background:' + i.cor + '"></div></div></div>';
  }).join('');
}
function curto(v) {
  var a = Math.abs(v);
  if (a >= 1e6) return (v / 1e6).toFixed(1).replace('.', ',') + ' mi';
  if (a >= 1e3) return (v / 1e3).toFixed(a >= 1e4 ? 0 : 1).replace('.', ',') + ' mil';
  return String(Math.round(v));
}
// colunas (uma ou duas séries) e, opcional, uma linha por cima
function colunas(rot, series, linha, opc) {
  opc = opc || {};
  var W = 320, H = 130, b = 22, topo = 16, n = rot.length;
  var todos = [].concat.apply([], series.map(function (s) { return s.v; })).concat(linha ? linha.v : []);
  var nums = todos.filter(function (x) { return typeof x === 'number'; });
  var max = Math.max.apply(null, nums.concat(opc.semZero ? [] : [0])), min = Math.min.apply(null, nums.concat(opc.semZero ? [] : [0]));
  if (opc.semZero && nums.length) { var folga = (max - min) * 0.25 || Math.abs(max) * 0.1 || 1; max += folga; min = Math.max(0, min - folga); }
  if (!nums.length || max === min) return '<div class="vaziog">' + esc(opc.vazio || 'Sem valores ainda.') + '</div>';
  var y = function (v) { return topo + (max - v) / (max - min) * (H - b - topo); };
  var larg = (W - 8) / n, s = '';
  s += '<line x1="0" x2="' + W + '" y1="' + y(opc.semZero ? min : 0) + '" y2="' + y(opc.semZero ? min : 0) + '" stroke="#C9D3CD"/>';
  rot.forEach(function (r, i) {
    var x0 = 4 + i * larg, bw = (larg - 6) / series.length;
    series.forEach(function (se, k) {
      var v = se.v[i] || 0, y1 = y(Math.max(v, 0)), y2 = y(Math.min(v, 0));
      if (v) s += '<rect x="' + (x0 + 3 + k * bw) + '" y="' + y1 + '" width="' + Math.max(1, bw - 1) + '" height="' + Math.max(1, y2 - y1) + '" rx="2" fill="' + se.cor + '"/>';
    });
    s += '<text x="' + (x0 + larg / 2) + '" y="' + (H - 6) + '" text-anchor="middle">' + esc(r) + '</text>';
  });
  if (linha) {
    var pts = [];
    rot.forEach(function (r, i) { if (typeof linha.v[i] === 'number') pts.push((4 + i * larg + larg / 2) + ',' + y(linha.v[i])); });
    s += '<polyline points="' + pts.join(' ') + '" fill="none" stroke="' + linha.cor + '" stroke-width="2.5" stroke-linejoin="round"/>';
    pts.forEach(function (p) { var xy = p.split(','); s += '<circle cx="' + xy[0] + '" cy="' + xy[1] + '" r="3" fill="' + linha.cor + '"/>'; });
  }
  s += '<text x="2" y="10" class="ymax">' + curto(max) + '</text>';
  var leg = series.concat(linha ? [linha] : []).filter(function (x) { return x.nome; }).map(function (x) {
    return '<span><i style="background:' + x.cor + '"></i>' + esc(x.nome) + '</span>';
  }).join('');
  return '<svg class="graf" viewBox="0 0 ' + W + ' ' + H + '">' + s + '</svg>' + (leg ? '<div class="legc">' + leg + '</div>' : '');
}
function linhaG(rot, v, cor, vazio) {
  var tem = v.filter(function (x) { return x !== '' && x !== null; });
  if (tem.length < 1) return '<div class="vaziog">' + esc(vazio || 'Sem valores ainda.') + '</div>';
  return colunas(rot, [], { v: v, cor: cor }, { vazio: vazio, semZero: 1 });
}
function spark(v, cor) {
  var ok = v.filter(function (x) { return typeof x === 'number'; });
  if (ok.length < 2) return '';
  var max = Math.max.apply(null, ok), min = Math.min.apply(null, ok.concat([0])), W = 120, H = 30, pts = [];
  v.forEach(function (x, i) { if (typeof x === 'number') pts.push((i / (v.length - 1) * W).toFixed(1) + ',' + (H - 2 - (max === min ? 0 : (x - min) / (max - min) * (H - 4))).toFixed(1)); });
  return '<svg class="spark" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none"><polyline points="' + pts.join(' ') + '" fill="none" stroke="' + cor + '" stroke-width="2"/></svg>';
}
// tons de uma cor (para subcategorias): do vivo ao claro
function tom(hex, i, n) {
  var f = n <= 1 ? 0 : i / n * 0.65, c = parseInt(hex.slice(1), 16);
  var r = c >> 16, g = (c >> 8) & 255, b = c & 255;
  var m = function (x) { return Math.round(x + (255 - x) * f); };
  return 'rgb(' + m(r) + ',' + m(g) + ',' + m(b) + ')';
}
function corCat(n) { return CORES_CAT[n] || '#78909C'; }
function listaItens(linhas, f) {
  if (!linhas.length) return '<div class="vaziog">Nenhum lançamento.</div>';
  return '<div class="lst">' + linhas.map(f).join('') + '</div>';
}
function linhaLst(nome, det, val) {
  return '<div class="li"><div class="esq"><div class="nm">' + esc(nome) + '</div>' + (det ? '<div class="det">' + esc(det) + '</div>' : '') + '</div><div class="vl">' + esc(val) + '</div></div>';
}
function dobra(titulo, corpo, n) {
  return '<details class="dobra"><summary>' + esc(titulo) + (n !== undefined ? ' <span>' + n + '</span>' : '') + '</summary>' + corpo + '</details>';
}

// ---------- tela ----------
function nomeMes(m) { return C ? C.meses[m] : MES_CAP[m]; }
function abrirIndicadores() {
  if (vista !== 'indicadores') mostrarVista('indicadores');
  var sel = $('mesInd');
  if (!sel.options.length) {
    (C ? C.meses : MES_CAP).forEach(function (m, i) { var o = document.createElement('option'); o.value = i; o.textContent = m + (C ? ' ' + C.ano : ''); sel.appendChild(o); });
    sel.onchange = function () { mesInd = Number(sel.value); temaDaTela(); carregarInd(); };
    Array.prototype.forEach.call($('seletorInd').children, function (b) {
      b.onclick = function () { abaInd = b.dataset.t; temaDaTela(); carregarInd(); surgir('conteudoInd'); };
    });
  }
  sel.value = mesInd; temaDaTela();
  carregarInd();
}
function chave() { return abaInd === 'ano' ? 'ano' : abaInd + mesInd; }
function carregarInd() {
  Array.prototype.forEach.call($('seletorInd').children, function (b) { b.classList.toggle('ativo', b.dataset.t === abaInd); });
  $('mesInd').parentNode.classList.toggle('oculto', abaInd === 'ano');
  $('catsInd').classList.toggle('oculto', abaInd !== 'cat');
  if (abaInd === 'cat') pintarCatsInd();
  var k = chave(), c = CACHE_IND[k];
  if (c) desenharInd(k, c); else $('conteudoInd').innerHTML = '<div class="carregando">Lendo a planilha…</div>';
  if (!CONF || !navigator.onLine) { if (!c) $('conteudoInd').innerHTML = '<div class="vazio">Sem internet. Os indicadores vêm da planilha.</div>'; return; }
  buscarInd(abaInd, mesInd).then(function (d) {
    if (vista === 'indicadores' && chave() === k) desenharInd(k, d);
  }).catch(function () {
    if (!CACHE_IND[k]) $('conteudoInd').innerHTML = '<div class="vazio">Não consegui ler a planilha.</div>';
  });
}
// Mês e Categorias de um mês vêm num pedido só (Dashboard, Gastos e Metas do mês).
function buscarMesInd(mes) {
  return umaVez('indm' + mes, function () {
    var m = nomeMes(mes), fim = carga('Indicadores de ' + m.toLowerCase(), function () { buscarMesInd(mes).then(redesenharInd).catch(function () {}); });
    return lerFaixas(["'Dashboard " + m + "'!D1:Z", "'Gastos " + m + "'!D1:W", "'Metas " + m + "'!Y8:AN"]).then(function (f) {
      var d = f.map(enxugar);
      CACHE_IND['mes' + mes] = [d[0], d[2]];
      CACHE_IND['cat' + mes] = [d[1], d[2]];
      guardarInd();
      fim(true); return d;
    }).catch(function (e) { fim(false, erroTexto(e)); throw e; });
  });
}
function redesenharInd() { var k = chave(); if (vista === 'indicadores' && CACHE_IND[k]) desenharInd(k, CACHE_IND[k]); }
function guardarInd() {
  try { gravar('indicadores', CACHE_IND); }
  catch (e) { // sem espaço no celular: guarda só o mês aberto e o ano
    var fica = {}; ['ano', 'mes' + mesInd, 'cat' + mesInd].forEach(function (k) { if (CACHE_IND[k]) fica[k] = CACHE_IND[k]; });
    try { gravar('indicadores', fica); } catch (e2) {}
  }
}
function buscarInd(aba, mes) {
  if (aba !== 'ano') return buscarMesInd(mes).then(function () { return CACHE_IND[aba + mes]; });
  return umaVez('indano', function () {
    var fim = carga('Indicadores do ano', function () { buscarInd('ano').then(redesenharInd).catch(function () {}); });
    return Promise.all([lerFaixas(["'Metas do Ano'!D1:R", "'Metas do Ano'!AS1:AV13"]), lerFaixasFormato(["'Metas do Ano'!D50:R90"])]).then(function (rs) {
      var d = rs[0].map(enxugar);
      d.push({ linha: rs[1][0].linha, coluna: rs[1][0].coluna, textos: rs[1][0].textos, valores: [], fundos: rs[1][0].fundos });
      CACHE_IND.ano = d; guardarInd();
      fim(true); return d;
    }).catch(function (e) { fim(false, erroTexto(e)); throw e; });
  });
}
// guarda só o que o app usa (o cache fica pequeno)
function enxugar(f) {
  var corta = function (m) { var n = m.length; while (n && m[n - 1].every(function (x) { return x === '' || x === false; })) n--; return m.slice(0, n); };
  return { linha: f.linha, coluna: f.coluna, textos: corta(f.textos), valores: corta(f.valores).map(function (r) { return r.map(function (x) { return typeof x === 'number' ? x : (x === '' ? '' : String(x).slice(0, 12)); }); }) };
}
function lerFaixasFormato(faixas) {
  return naFila(function () { return fetch(CONF.url + '?chave=' + encodeURIComponent(CONF.chave) + '&acao=ler&formato=1&faixas=' + encodeURIComponent(JSON.stringify(faixas))); })
    .then(function (r) { return r.json(); })
    .then(function (r) { if (r.erro) throw new Error(r.erro); return r.faixas; });
}
function pintarCatsInd() {
  var h = '';
  Object.keys(CORES_CAT).forEach(function (c) {
    var sel = c === catInd;
    h += '<button class="chip' + (sel ? ' sel' : '') + '" style="' + (sel ? 'background:' + CORES_CAT[c] : '') + '" data-c="' + esc(c) + '">' + esc(c) + '</button>';
  });
  $('catsInd').innerHTML = h;
  Array.prototype.forEach.call($('catsInd').children, function (b) {
    b.onclick = function () { catInd = b.dataset.c; pintarCatsInd(); if (CACHE_IND['cat' + mesInd]) desenharInd('cat' + mesInd, CACHE_IND['cat' + mesInd]); surgir('conteudoInd'); };
  });
}
function desenharInd(k, d) {
  var h = '';
  try {
    if (k === 'ano') h = telaAno(Grade(d[0]), Grade(d[1]), d[2]);
    else { lerMetasMes(Grade(d[1])); h = k.indexOf('cat') === 0 ? telaCat(Grade(d[0])) : telaMes(Grade(d[0])); }
  } catch (e) { h = '<div class="vazio">Não consegui montar esta tela: ' + esc(e.message) + '</div>'; }
  $('conteudoInd').innerHTML = h;
}

// ---------- metas do mês (aba Metas {Mês}, colunas Y:AN) ----------
// Y nome · Z teto/alvo · AA usado · AB % · AF cor · AI tipo (1 teto, 2 mínimo) · AM rótulo da faixa · AN texto
var METAS_MES = [];
function lerMetasMes(g) {
  META_ROT = {}; METAS_MES = [];
  for (var l = g.l0; l <= g.fim(); l++) {
    var nome = g.tx('Y', l); // k = linha da aba (8 em diante)
    if (!nome) continue;
    var ptxt = g.tx('AB', l), p = g.vl('AB', l);
    if (ptxt && ptxt.indexOf('%') < 0 && p > 1.5) p = p / 100;
    var m = { k: l, nome: nome, teto: g.tx('Z', l), usado: g.tx('AA', l), p: p || 0, ptxt: ptxt, cor: g.tx('AF', l) || '#9CC5B5',
      tipo: g.tx('AI', l), rot: g.tx('AM', l), texto: g.tx('AN', l) };
    if (m.cor === '#E3E7E4') m.cor = '#9CC5B5';
    METAS_MES.push(m);
    if (m.rot) META_ROT[m.rot] = m;
  }
}
var GRUPOS_META = [[8, 17, 'Tetos por categoria'], [19, 24, 'Tetos à parte'], [25, 26, 'Metas mínimas'],
  [27, 32, 'Tetos por subcategoria'], [33, 36, 'Limite de vezes'], [37, 99, 'Caixinhas']];
function blocoMetasMes() {
  var h = '', semMeta = 0;
  GRUPOS_META.forEach(function (gr) {
    var itens = METAS_MES.filter(function (m) { return m.k >= gr[0] && m.k <= gr[1]; });
    var com = itens.filter(function (m) { return m.teto && !/^sem (meta|alvo)/.test(m.texto); });
    semMeta += itens.length - com.length;
    if (!com.length) return;
    h += '<div class="gmeta">' + esc(gr[2]) + '</div>' + com.map(function (m) {
      var cor = gr[0] === 8 ? corCat(m.nome) : '#156B54';
      return '<div class="faixa"><div class="flin"><span><i style="background:' + cor + '"></i>' + esc(m.nome) + '</span><b style="color:' + m.cor + '">' + esc(m.ptxt) + '</b></div>' +
        '<div class="barra"><div style="width:' + Math.max(2, Math.min(100, m.p * 100)) + '%;background:' + m.cor + '"></div></div>' + nota(m.texto) + '</div>';
    }).join('');
  });
  if (!h) h = '<div class="vaziog">Nenhuma meta definida para este mês. Defina em ☰ Menu › Metas e tetos.</div>';
  else if (semMeta) h += '<div class="indnota">' + semMeta + ' sem valor definido (não aparecem aqui).</div>';
  return h;
}

// ---------- aba Mês (Dashboard {Mês}) ----------
var COLS5 = ['D', 'H', 'L', 'Q', 'U'];
function cartoes(g, l, cols, opc) {
  return (cols || COLS5).map(function (c, i) {
    var o = (opc && opc[i]) || {};
    return kpi(g.tx(c, l), g.tx(c, l + 1), g.tx(c, l + 2), o.seta ? g.tx(c, l + 3) : '', o);
  }).join('');
}
function tabelaItens(g, cols, ini, cores) {
  return tabela(g, cols, ini).map(function (r, i) {
    return { nome: r.c[0], v: r.n[1], txt: r.c[1], pc: r.c[2], cor: typeof cores === 'function' ? cores(r.c[0], i) : (cores[r.c[0]] || '#78909C') };
  });
}
function telaMes(g) {
  var m = nomeMes(mesInd), h = '';
  // resumo
  var r = g.acha('TOTAL DE GASTOS');
  if (r) {
    var opc = [{ seta: 1 }, { seta: 1 }, { seta: 1 }, { seta: 1 }, { seta: 1 }];
    h += sec('Resumo de ' + m, grade2(cartoes(g, r, COLS5, opc)));
  }
  // metas do mês
  var rm = g.acha('🎯 METAS DO MÊS');
  var topo = '';
  if (rm) {
    topo = grade2(kpi('Metas cumpridas', g.tx('J', rm), g.tx('D', rm + 2), '', { largo: 1 }) +
      kpi(g.tx('U', rm).replace(/^🎯\s*/, ''), g.tx('V', rm), g.tx('U', rm + 2), '', { largo: 1 })) + faixa(g.tx('L', rm), g.tx('L', rm + 2));
  }
  h += sec('Metas do mês 🎯', topo + blocoMetasMes());
  // categorias e formas
  var rc = g.acha('Categoria');
  if (rc) {
    var cats = tabela(g, ['D', 'E', 'F'], rc + 1), vsT = g.tx('L', rc);
    var itens = cats.map(function (c) {
      var dif = g.tx('O', c.l);
      return { nome: c.c[0], v: c.n[1], txt: c.c[1], cor: corCat(c.c[0]), extra: dif && dif !== '—' ? dif : '' };
    });
    var subiu = g.tx('Q', rc + 1), caiu = g.tx('U', rc + 1), rol = g.acha('Fique de olho', 'Q', rc);
    h += sec('Gastos por categoria', rosca(itens.map(function (i) { return { nome: i.nome, v: i.v, cor: i.cor, txt: i.txt }; })) +
      '<div class="gmeta">' + esc(vsT ? cap(vsT).replace(/ \(r\$\)/i, '') : 'vs mês anterior') + '</div>' + barrasH(itens) +
      grade2(kpi(g.tx('Q', rc), subiu, '', '', {}) + kpi(g.tx('U', rc), caiu, '', '', {})) +
      (rol ? olho(g.tx('Q', rol + 1)) : ''));
    var formas = tabelaItens(g, ['H', 'I', 'J'], rc + 1, CORES_FORMA);
    h += sec('Gastos por forma de pagamento', rosca(formas));
  }
  // assinaturas, fixos e supérfluos
  [['ASSINATURAS X AVULSOS', 'Assinaturas x avulsos', ['#156B54', '#9CC5B5']],
   ['GASTOS FIXOS X VARIÁVEIS', 'Gastos fixos x variáveis', ['#156B54', '#9CC5B5']],
   ['ESSENCIAIS X SUPÉRFLUOS', 'Essenciais x supérfluos', ['#156B54', '#9CC5B5']]].forEach(function (s) {
    var a = g.acha(s[0]); if (!a) return;
    var hd = a + 2, tab = tabelaItens(g, ['D', 'E', 'F'], hd + 1, function (n, i) { return s[2][i] || '#78909C'; });
    var lst = tabela(g, ['L', 'P', 'S', 'U', 'V'], hd + 1);
    var fo = g.acha('Fique de olho', 'D', a), neste = g.acha('Neste mês', 'D', a, true), fx = g.acha('🎯', 'D', a, true);
    h += sec(s[1], rosca(tab) + grade2(kpi(g.tx('H', hd), g.tx('H', hd + 1), g.tx('H', hd + 3), '', { largo: 1 })) +
      (neste ? nota(g.tx('D', neste)) : '') + (fx ? faixa(g.tx('D', fx), g.tx('D', fx + 2)) : '') +
      dobra(cap(g.tx('H', hd)), listaItens(lst, function (x) { return linhaLst(x.c[0], [x.c[1], ddmm2(x.c[2]), x.c[3]].filter(String).join(' · '), x.c[4]); }), lst.length) +
      (fo ? olho(g.tx('D', fo + 1)) : ''));
  });
  // faturas
  var f = g.acha('FATURAS DO CARTÃO DE CRÉDITO');
  if (f) {
    var hc = g.acha('Compras', 'D', f);
    var comp = tabelaItens(g, ['D', 'E', 'F'], hc + 1, function (n, i) { return ['#1E8A69', '#B9E3D2'][i] || '#78909C'; });
    var parc = tabela(g, ['L', 'O', 'R', 'S', 'U', 'V', 'W'], hc + 1);
    // gráfico "Parcelas já comprometidas nos próximos meses" (colunas Y:Z ocultas, 12 meses)
    var gy = 0; for (var l = f; l <= Math.min(g.fim(), f + 40); l++) if (g.tx('Y', l)) { gy = l; break; }
    var gr = '';
    if (gy) {
      var rr = [], vv = [];
      for (var i = 0; i < 12 && g.tx('Y', gy + i); i++) { rr.push(g.tx('Y', gy + i).slice(0, 3)); vv.push(g.vl('Z', gy + i)); }
      gr = '<div class="gmeta">Parcelas já comprometidas nos próximos meses</div>' + colunas(rr, [{ v: vv, cor: '#1E8A69' }], null, { vazio: 'Nenhuma parcela nos próximos meses.' });
    }
    var fx1 = g.acha('🎯', 'D', hc, true);
    h += sec('Faturas do cartão', grade2(cartoes(g, f + 2)) + rosca(comp) + gr +
      dobra('Compras parceladas', listaItens(parc, function (x) { return linhaLst(x.c[0], [x.c[1], 'parcela ' + x.c[3], x.c[4], 'falta ' + x.c[5], x.c[6] ? 'fim ' + x.c[6] : ''].filter(function (s) { return s && s !== 'falta '; }).join(' · '), x.c[2]); }), parc.length) +
      (fx1 ? faixa(g.tx('D', fx1), g.tx('D', fx1 + 2)) + faixa(g.tx('L', fx1), g.tx('L', fx1 + 2)) : ''));
  }
  // entradas
  var e = g.acha('TOTAL RECEBIDO');
  if (e) {
    var fp = g.acha('FONTE PRINCIPAL', 'D', e), rl = g.acha('RENDA LIVRE', 'D', e);
    var ent = tabelaItens(g, ['H', 'I', 'J'], e + 1, CORES_ENTRADA);
    h += sec('Ganhos de ' + m, grade2(kpi(g.tx('D', e), g.tx('D', e + 1), g.tx('D', e + 2), g.tx('D', e + 3), { inverso: 1 }) +
      (fp ? kpi('Fonte principal', g.tx('D', fp + 1), g.tx('F', fp + 2) || g.tx('D', fp + 2)) : '') +
      (rl ? kpi('Renda livre', g.tx('D', rl + 1), g.tx('D', rl + 2)) : '')) + rosca(ent, 'Nenhum ganho neste mês ainda.') + olho(g.tx('L', e + 1)));
  }
  // entradas x gastos
  var x = g.acha('SOBRA DO MÊS');
  if (x) {
    var x2 = g.acha('GASTO LÍQUIDO', 'D', x), pf = g.acha('PARA ONDE FOI A RENDA', 'D', x);
    var barra = '';
    if (pf) {
      var cores = ['#1A2A80', '#F5B400', '#7B1E57', '#78909C', '#156B54'], corTxt = ['#1A2A80', '#B58500', '#7B1E57', '#5C6B62', '#156B54'], segs = '', leg = '';
      COLS5.forEach(function (c, i) {
        var t = g.tx(c, pf + 2); if (!t) return;
        var mm = t.match(/(-?[\d.]+,\d+|-?\d+)%/), p = mm ? numero(mm[1]) : 0, faltou = /faltou/i.test(t);
        if (p > 0 && !faltou) segs += '<div style="flex:' + p + ';background:' + cores[i] + '"></div>';
        leg += '<span style="color:' + (faltou ? '#D93B30' : corTxt[i]) + '">' + esc(t) + '</span>';
      });
      barra = '<div class="gmeta">Para onde foi a renda</div>' + (segs ? '<div class="stk">' + segs + '</div>' : '') + '<div class="legc lg2">' + leg + '</div>';
    }
    var fxe = pf ? g.acha('🎯', 'D', pf, true) : 0;
    h += sec('Ganhos x gastos', grade2(kpi(g.tx('D', x), g.tx('D', x + 1), g.tx('D', x + 2), g.tx('D', x + 3), { negVermelho: 1, inverso: 1 }) +
      cartoes(g, x, ['H', 'L', 'Q', 'U'], [{ seta: 1 }, { seta: 1 }, { seta: 1 }, { seta: 1, inverso: 1 }]) + (x2 ? cartoes(g, x2, ['D', 'H', 'L', 'Q']) : '')) + barra +
      (fxe ? faixa(g.tx('D', fxe), g.tx('D', fxe + 2)) + faixa(g.tx('L', fxe), g.tx('L', fxe + 2)) + faixa(g.tx('U', fxe), g.tx('U', fxe + 2)) : '') +
      (x2 ? olho(g.tx('U', x2 + 1)) : ''));
  }
  // investimentos
  var iv = g.acha('Investimentos de ', 'D', 1, true);
  if (iv) {
    var re = g.acha('RESERVA DE EMERGÊNCIA', 'D', iv), ou = g.acha('OUTRAS CAIXINHAS ATIVAS', 'D', iv), hi = '';
    if (re) {
      var tri = function (cs) { return '<div class="tri">' + cs.map(function (c) { return '<div><small>' + esc(g.tx(c, re + 1)) + '</small><b' + (/^-|^R\$ -/.test(g.tx(c, re + 2)) ? ' style="color:#D93B30"' : '') + '>' + esc(g.tx(c, re + 2)) + '</b></div>'; }).join('') + '</div>'; };
      hi += '<div class="gmeta">Reserva de emergência</div>' + tri(['D', 'F', 'I']) + nota(g.tx('D', re + 3)) +
        '<div class="gmeta">Total do mês</div>' + tri(['L', 'Q', 'U']) + nota(g.tx('L', re + 3));
      var fr = g.acha('🎯', 'D', re + 1, true);
      if (fr) hi += faixa(g.tx('D', fr), g.tx('D', fr + 2)) + olho(g.tx('L', fr + 1));
    }
    if (ou) {
      var cx = tabela(g, ['D', 'H', 'J', 'N', 'Q', 'U'], ou + 2, 30, true);
      hi += '<div class="gmeta">Outras caixinhas ativas</div>' + listaItens(cx, function (c) {
        return linhaLst(c.c[0], 'depositado ' + c.c[1] + ' · resgatado ' + c.c[2] + ' · líquido ' + c.c[3] + (c.c[5] ? ' · ' + c.c[5] : ''), c.c[4]);
      });
    }
    h += sec('Investimentos de ' + m, hi);
  }
  return h || '<div class="vazio">Não achei o Dashboard de ' + esc(m) + '.</div>';
}
function ddmm2(t) { return /^\d{2}\/\d{2}\/\d{4}$/.test(t) ? t.slice(0, 5) : t; }

// ---------- aba Categorias (Gastos {Mês}) ----------
function telaCat(g) {
  var c = catInd, m = nomeMes(mesInd), cor = corCat(c);
  var t = g.acha('Análise de ' + c + ' em', 'D', 1, true);
  if (!t) return '<div class="vazio">Não achei ' + esc(c) + ' na aba Gastos ' + esc(m) + '.</div>';
  var prox = g.acha('Análise de ', 'D', t + 1, true) || g.fim() + 1;
  var h = '';
  h += sec(c + ' em ' + m, grade2(cartoes(g, t + 3, COLS5, [{}, { corValor: cor }, {}, {}, {}])));
  var fx = g.acha('🎯', 'D', t, true), fxs = '';
  if (fx && fx < prox) ['D', 'L', 'Q', 'U'].forEach(function (col) { fxs += faixa(g.tx(col, fx), g.tx(col, fx + 2)); });
  if (fxs) h += sec('Metas 🎯', fxs);
  var hd = g.acha('Subcategoria', 'D', t);
  if (hd && hd < prox) {
    var subs = tabelaItens(g, ['D', 'E', 'F'], hd + 1, function (n, i) { return tom(cor, i, 5); });
    h += sec('Por subcategoria', rosca(subs));
    h += sec('Por forma de pagamento', rosca(tabelaItens(g, ['H', 'I', 'J'], hd + 1, CORES_FORMA)));
    var bin = function (col, vc, pc) { return tabelaItens(g, [col, vc, pc], hd + 1, function (n, i) { return ['#156B54', '#9CC5B5'][i] || '#78909C'; }); };
    h += sec('Perfil', '<div class="gmeta">' + esc(g.tx('L', hd)) + '</div>' + barrasH(bin('L', 'N', 'O')) +
      '<div class="gmeta">' + esc(g.tx('Q', hd)) + '</div>' + barrasH(bin('Q', 'R', 'S')) +
      '<div class="gmeta">' + esc(g.tx('U', hd)) + '</div>' + barrasH(bin('U', 'V', 'W')));
  }
  var hl = g.acha('Data', 'N', t);
  if (hl && hl < prox) {
    var lst = tabela(g, ['O', 'N', 'S', 'V'], hl + 1), tot = g.acha('Total', 'O', hl);
    h += sec('Lançamentos', listaItens(lst, function (x) { return linhaLst(x.c[0], [ddmm2(x.c[1]), x.c[2]].filter(String).join(' · '), x.c[3]); }) +
      (tot ? '<div class="rodape" style="margin:8px 0 0"><span>Total</span><span>' + esc(g.tx('V', tot)) + '</span></div>' : ''));
  }
  return h;
}

// ---------- aba Ano (Metas do Ano) ----------
var MESES_COL = ['G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R'];
var INICIAIS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
function mesesDe(g, l) { return MESES_COL.map(function (c) { return g.tx(c, l) === '' ? '' : g.vl(c, l); }); }
function telaAno(g, a, placarF) {
  var h = '', ano = C ? C.ano : '';
  var r = g.acha('RECEBIDO NO ANO');
  if (r) {
    var r2 = g.acha('SOBRA PROJETADA', 'D', r);
    h += sec('Resumo de ' + ano, grade2(cartoes(g, r, ['D', 'E', 'G', 'K', 'O'], [{}, {}, { negVermelho: 1 }, {}, {}]) +
      (r2 ? cartoes(g, r2, ['D', 'E']) : '')) + (r2 ? olho(g.tx('G', r2 + 1)) : ''));
  }
  // evolução: gráfico combo (Metas do Ano AS1:AV13) + tabela
  var rot = [], rec = [], gas = [], sob = [];
  for (var i = 2; i <= 13; i++) { rot.push(INICIAIS[i - 2]); rec.push(a.vl('AT', i)); gas.push(a.vl('AU', i)); sob.push(a.tx('AV', i) === '' ? '' : a.vl('AV', i)); }
  var ev = g.acha('Indicador'), tab = '';
  if (ev) {
    tabela(g, ['D', 'E', 'F'].concat(MESES_COL), ev + 1, 8, true).forEach(function (x) {
      tab += '<tr><th>' + esc(x.c[0]) + '</th>' + x.c.slice(1).map(function (v) { return '<td>' + esc(v) + '</td>'; }).join('') + '</tr>';
    });
    tab = '<div class="rolar"><table class="tabano"><tr><th></th><th>No ano</th><th>Média</th>' + MES_CAP.map(function (mm) { return '<th>' + mm + '</th>'; }).join('') + '</tr>' + tab + '</table></div>';
  }
  h += sec('Evolução mês a mês', colunas(rot, [{ v: rec, cor: '#9CC5B5', nome: 'Recebido' }, { v: gas, cor: '#156B54', nome: 'Gasto' }], { v: sob, cor: '#F5B400', nome: 'Sobra' }, { vazio: 'Aparece quando houver meses com dados.' }) + tab);
  // custo fixo
  var gf = ev ? g.acha('Gastos fixos', 'D', ev) : 0, cf = g.acha('CUSTO FIXO DESDE JANEIRO', 'O');
  if (gf || cf) h += sec('Custo fixo no ano', (gf ? linhaG(INICIAIS, mesesDe(g, gf), '#1A2A80', 'Aparece quando houver meses com dados.') : '') +
    (cf ? grade2(kpi(g.tx('O', cf), g.tx('O', cf + 1), g.tx('O', cf + 2), '', { largo: 1 })) : ''));
  // mapa de calor
  var mc = g.acha('Categoria');
  if (mc) {
    var linhas = tabela(g, ['D', 'E', 'F'].concat(MESES_COL), mc + 1), tot = g.acha('Total', 'D', mc);
    var hm = '<div class="calor"><div class="cab"><span></span>' + INICIAIS.map(function (x) { return '<b>' + x + '</b>'; }).join('') + '</div>';
    linhas.concat(tot ? [{ l: tot, c: [g.tx('D', tot), g.tx('E', tot), g.tx('F', tot)] }] : []).forEach(function (x) {
      var vs = mesesDe(g, x.l), max = Math.max.apply(null, vs.map(function (v) { return v || 0; }).concat([0]));
      var cor = x.c[0] === 'Total' ? '#156B54' : corCat(x.c[0]);
      hm += '<button class="lin" onclick="detCalor(' + x.l + ')"><span>' + esc(x.c[0]) + '</span>' + vs.map(function (v) {
        var o = max > 0 && v ? 0.15 + 0.85 * v / max : 0;
        return '<i style="background:' + (o ? hexA(cor, o) : 'var(--neutro)') + '"></i>';
      }).join('') + '</button>';
    });
    h += sec('Gastos por categoria em cada mês', hm + '</div><div class="indnota">Quanto mais forte a cor, maior o gasto naquele mês. Toque numa linha para ver os valores.</div>');
  }
  // placar das metas (cores da própria planilha)
  if (placarF) {
    var p = Grade(placarF), ph = p.acha('Meta'), pl = '';
    if (ph) {
      for (var l = ph + 1; l <= p.fim(); l++) {
        var nm = p.tx('D', l); if (!nm || nm.indexOf('●') === 0) break;
        pl += '<div class="plin"><span>' + esc(nm) + '<small>' + esc(p.tx('E', l)) + (p.tx('F', l) ? ' · ' + esc(p.tx('F', l)) : '') + '</small></span><div>' +
          MESES_COL.map(function (c, j) { var fu = (placarF.fundos[l - p.l0] || [])[colNum(c) - p.c0] || '#ffffff'; var vazio = /^#f{6}$/i.test(fu) || !p.tx(c, l); return '<i title="' + MES_CAP[j] + '" style="background:' + (vazio ? '#F1F3F2' : fu) + '"></i>'; }).join('') + '</div></div>';
      }
    }
    h += sec('Placar das metas', pl ? '<div class="placar"><div class="plin cab"><span></span><div>' + INICIAIS.map(function (x) { return '<b>' + x + '</b>'; }).join('') + '</div></div>' + pl + '</div>' +
      '<div class="indnota">Verde = cumprida · amarelo = perto do teto (conta como cumprida) · vermelho = estourou ou não chegou ao mínimo · cinza = mês sem dados.</div>'
      : '<div class="vaziog">Nenhuma meta definida ainda.</div>');
  }
  // caixinhas
  var cx = g.acha('CAIXINHAS NO ANO');
  if (cx) {
    var hc = g.acha('Caixinha', 'D', cx), hp = hc ? g.acha('Caixinha', 'D', hc + 1) : 0, prev = {};
    if (hp) tabela(g, ['D', 'G'], hp + 1, 30, true).forEach(function (x) { prev[x.c[0]] = x.c[1]; });
    var itens = hc ? tabela(g, ['D', 'E', 'F'], hc + 1, 30, true) : [];
    h += sec('Caixinhas no ano', itens.length ? itens.map(function (x) {
      var alvo = x.n[2], saldo = x.n[1], temAlvo = x.c[2] && x.c[2] !== '—';
      return '<div class="cxano"><div class="ml"><span><i style="background:#7B1E57"></i>' + esc(x.c[0]) + '</span><b>' + esc(x.c[1]) + (temAlvo ? ' de ' + esc(x.c[2]) : '') + '</b></div>' +
        (temAlvo ? '<div class="barra"><div style="width:' + Math.min(100, alvo > 0 ? saldo / alvo * 100 : 0) + '%;background:#7B1E57"></div></div>' : '') +
        spark(mesesDe(g, x.l), '#7B1E57') + nota(prev[x.c[0]]) + '</div>';
    }).join('') : '<div class="vaziog">Nenhuma caixinha ativa.</div>');
  }
  return h;
}
function hexA(hex, a) { var c = parseInt(hex.slice(1), 16); return 'rgba(' + (c >> 16) + ',' + ((c >> 8) & 255) + ',' + (c & 255) + ',' + a.toFixed(2) + ')'; }
function detCalor(l) {
  var d = CACHE_IND.ano; if (!d) return;
  var g = Grade(d[0]), h = '';
  MESES_COL.forEach(function (c, j) { var t = g.tx(c, l); if (t) h += '<div class="li"><div class="esq"><div class="nm">' + MES_CAP[j] + '</div></div><div class="vl">' + esc(t) + '</div></div>'; });
  abrir('<h2>' + esc(g.tx('D', l)) + '</h2><div class="sub">No ano: ' + esc(g.tx('E', l) || '—') + ' · média ' + esc(g.tx('F', l) || '—') + '</div>' +
    '<div class="lst">' + (h || '<div class="vaziog">Sem gastos ainda.</div>') + '</div><button class="btn claro" onclick="fechar()">Fechar</button>');
}

// Pré-carga dos indicadores ao abrir o app: ano + os 12 meses (o mês atual primeiro).
function preCarregarInd() {
  var nada = function () {}, m0 = Number($('mes').value);
  buscarInd('ano').catch(nada);
  buscarMesInd(m0).catch(nada);
  for (var m = 0; m < 12; m++) if (m !== m0) buscarMesInd(m).catch(nada);
}
// Se o app já pediu a carga antes deste arquivo existir, começa agora.
if (typeof PEDIU_IND !== 'undefined' && PEDIU_IND) preCarregarInd();
