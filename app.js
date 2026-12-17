// App de lançamentos v2 — abre na hora; envia para a planilha em segundo plano.
// Etapa 2 (17/12/2026): atalhos dos últimos lançamentos, modelos, lista do mês com editar/apagar.
var CORES_CAT = { 'Alimentação':'#FF6B1A', 'Transporte':'#1E88E5', 'Casa e contas':'#8E44EC', 'Entretenimento':'#E91E63',
  'Moda e beleza':'#F5B400', 'Saúde':'#00BFA5', 'Educação':'#1A2A80', 'Presentes/doações':'#A0522D', 'Viagem':'#8DC21F',
  'Outros tipos de gastos':'#78909C' };
var CORES_FORMA = { 'Pix':'#0B4F3C', 'Crédito':'#1E8A69', 'Débito':'#6CC2A1', 'Transf Bancária':'#B9E3D2', 'Dinheiro':'#45A685', 'Caixinha':'#7B1E57' };
var CORES_ENTRADA = { 'Salário':'#00897B', 'Benefícios':'#B58500', 'Renda extra':'#1E88E5', 'Rendimentos':'#7B1E57',
  'Reembolso':'#3F51B5', 'Presentes recebidos':'#A0522D', 'Outros':'#78909C' };
var CORES_MOV = { 'Depósito':'#156B54', 'Resgate':'#9CC5B5' };
var CLAROS = ['#B9E3D2', '#9CC5B5', '#6CC2A1', '#F5B400'];
var VERSAO_APP = '2-21'; // igual à do sw.js e à do index.html
var SCRIPT_MINIMO = 4; // versão do Codigo.gs que este app espera
var TITULO = { despesa:'Gasto salvo', entrada:'Ganho salvo', investimento:'Investimento salvo' };
// Cores da planilha (manual): cada mês tem a sua (a da guia da aba) e cada tipo de lançamento também.
// [título, subtítulo, tinta 90% branco, fundo 95% branco]
var TEMA_MES = [['#084228','#062E1C','#E6ECEA','#F3F6F4'],['#7E3AB5','#58297F','#F2EBF8','#F9F5FB'],['#926900','#664A00','#FCF6E6','#FDFAF2'],
  ['#2A52A0','#1D3970','#EAEEF6','#F4F6FA'],['#D32F2F','#942121','#FBEAEA','#FDF5F5'],['#0F766E','#0A534D','#E7F1F0','#F3F8F8'],
  ['#A3268A','#721B61','#F6E9F3','#FAF4F9'],['#587E18','#3E5811','#F0F5E8','#F8FAF4'],['#4338A0','#2F2770','#ECEBF6','#F6F5FA'],
  ['#C55408','#8A3B06','#FDEFE6','#FEF7F3'],['#0369A1','#024A71','#E6F0F6','#F2F8FA'],['#C2185B','#881140','#F9E8EF','#FCF3F7']];
var TEMA_ANO = ['#5C6B62','#3F4A44','#ECEFED','#F4F6F5'];   // abas Dados e Metas do Ano (cinza)
var TEMA_CX = ['#7B1E57','#561540','#F2E9EF','#F9F4F7'];    // caixinhas = cor de Investimentos
var COR_TIPO = { despesa:'#E5484D', entrada:'#12B76A', investimento:'#7B1E57' };
// Modo: claro (padrão), escuro ou amoled (preto puro). As cores do mês e dos tipos são as mesmas nos três.
var MODO = JSON.parse(localStorage.getItem('modo') || '"claro"'), temaAplicado = '', temaAtual = null;
document.documentElement.setAttribute('data-modo', MODO);
function mistura(a, b, p) { // p = quanto de a
  var x = function (h, i) { return parseInt(h.slice(1 + i * 2, 3 + i * 2), 16); };
  return '#' + [0, 1, 2].map(function (i) { return ('0' + Math.round(x(a, i) * p + x(b, i) * (1 - p)).toString(16)).slice(-2); }).join('');
}
function aplicarTema(t) {
  var k = MODO + t.join(); if (k === temaAplicado) return; temaAplicado = k; temaAtual = t;
  var r = document.documentElement.style, escuro = MODO !== 'claro', base = MODO === 'amoled' ? '#000000' : '#101413';
  r.setProperty('--verde', t[0]); r.setProperty('--escuro', t[1]);
  r.setProperty('--tinta', escuro ? mistura(t[0], base, .28) : t[2]);
  r.setProperty('--fundo', escuro ? (MODO === 'amoled' ? '#000000' : mistura(t[0], base, .08)) : t[3]);
  r.setProperty('--destaque', escuro ? mistura(t[0], '#ffffff', .55) : t[0]);
  document.querySelector('meta[name=theme-color]').setAttribute('content', MODO === 'amoled' ? '#000000' : t[0]);
}
function trocarModo(m) {
  MODO = m; gravar('modo', m); document.documentElement.setAttribute('data-modo', m);
  if (temaAtual) { temaAplicado = ''; aplicarTema(temaAtual); }
  abrirMenu();
}
// O tema segue o mês que está na tela.
function temaDaTela() {
  var m;
  if (vista === 'lista') m = mesLista;
  else if (vista === 'tetos') m = mesTetos;
  else if (vista === 'caixinhas') return aplicarTema(TEMA_CX);
  else if (vista === 'indicadores') { if (abaInd === 'ano') return aplicarTema(TEMA_ANO); m = mesInd; }
  else m = Number($('mes').value);
  aplicarTema(TEMA_MES[isNaN(m) ? new Date().getMonth() : m] || TEMA_MES[0]);
}
var NOME_TIPO = { despesa:'gasto', entrada:'ganho', investimento:'investimento' }; // nomes que aparecem na tela

var $ = function (id) { return document.getElementById(id); };
var brl = function (v) { return 'R$ ' + Number(v).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.'); };
var esc = function (s) { var d = document.createElement('div'); d.textContent = s; return d.innerHTML; };
var ler = function (k, padrao) { try { return JSON.parse(localStorage.getItem(k)) || padrao; } catch (e) { return padrao; } };
var gravar = function (k, v) { localStorage.setItem(k, JSON.stringify(v)); };

var CONF = ler('conf', null);           // { url, chave }
var C = ler('listas', null);            // última cópia das listas da planilha
var FILA = ler('fila', []);             // lançamentos ainda não confirmados pela planilha
var tipo = 'despesa', escolha = { forma:'', categoria:'', movimento:'', caixinha:'' }, mesTocado = false;
var folhaAtual = null, enviando = false, enviandoId = null;
var HIST = ler('historico', []);        // últimos lançamentos feitos neste celular (atalhos)
var MODELOS = ler('modelos', []);       // modelos salvos (preenchem tudo menos a data)
var CACHE_LISTA = ler('listaMes', {});  // última cópia de cada lista do mês, para abrir na hora
var vista = 'form', editando = null, ultimo = null;
var tipoLista = 'despesa', mesLista = new Date().getMonth(), mesTetos = new Date().getMonth();
var CX = ler('cfgCx', null);
// Onde ficam as configurações na aba Metas do Ano (ver manual). Mudou a planilha? Ajuste só aqui.
var CFG = { aba: "'Metas do Ano'", tetoIni: 147, tetoFim: 156, cxIni: 208, cxFim: 227 };

// ---------- configuração pelo link (#url=...&chave=...) ----------
(function () {
  if (location.hash.indexOf('url=') < 0) return;
  var p = new URLSearchParams(location.hash.slice(1));
  CONF = { url: p.get('url'), chave: p.get('chave') };
  gravar('conf', CONF);
  history.replaceState(null, '', location.pathname);
})();

// ---------- conversa com a planilha ----------
function buscarListas() {
  if (!CONF || !navigator.onLine) return;
  if (EM_CURSO.listas) return;
  EM_CURSO.listas = true;
  var fim = carga('Listas da planilha', buscarListas), primeira = !C;
  fetch(CONF.url + '?chave=' + encodeURIComponent(CONF.chave))
    .then(function (r) { return r.json(); })
    .then(function (c) {
      delete EM_CURSO.listas;
      if (c.erro) return fim(false, c.erro);
      C = c; gravar('listas', C); gravar('listasEm', Date.now());
      AVISO = (c.versaoScript || 0) < SCRIPT_MINIMO ? 'Script desatualizado: cole o Codigo.gs novo e faça Nova versão' : '';
      montar(true); temaDaTela(); fim(true);
      enviarFila();
      if (primeira) carregarTudo();
    })
    .catch(function () {
      delete EM_CURSO.listas;
      fim(false, 'sem conexão');
      if (!C) {
        var dev = /\/dev(\?|$)/.test(CONF.url);
        $('carregando').innerHTML = 'Não consegui falar com a planilha.<br><br>' +
          (dev ? '<b>O link configurado termina em /dev.</b> Ele só funciona dentro do editor.<br>' : '') +
          'Cole aqui o "URL do app da Web" (termina em <b>/exec</b>), que aparece em Implantar › Gerenciar implantações:<br>' +
          '<input id="novaUrl" type="url" style="background:var(--cartao);color:var(--texto);border-radius:8px;padding:10px;margin:8px 0;font-size:14px" placeholder="https://script.google.com/macros/s/…/exec">' +
          '<button class="btn" onclick="trocarUrl()">Usar este link</button><br>' +
          '<button class="btn" onclick="buscarListas()">Tentar de novo</button>' +
          '<button class="btn claro" onclick="window.open(CONF.url + \'?chave=\' + encodeURIComponent(CONF.chave))">Abrir o script para ver o erro</button>';
      }
    });
}

function enviarFila() {
  if (enviando || !CONF) return;
  if (!navigator.onLine) {
    if (FILA.length) sinc('Sem internet: ' + FILA.length + ' na fila, envio quando voltar');
    if ($('statusEnvio') && folhaAtual) $('statusEnvio').textContent = 'Guardado no celular. Envio quando a internet voltar.';
    return;
  }
  var item = FILA.filter(function (f) { return !f.erro; })[0];
  if (!item) { pintarFila(); return; }
  enviando = true; enviandoId = item.id; sinc('Enviando para a planilha…');
  var corpo = Object.assign({}, item, { chave: CONF.chave, confirmar: true });
  fetch(CONF.url, { method:'POST', body: JSON.stringify(corpo) })
    .then(function (r) { return r.json(); })
    .then(function (r) {
      enviando = false; enviandoId = null;
      if (r.ok) {
        FILA = FILA.filter(function (f) { return f.id !== item.id; });
        if (C) { C.uso[r.tipo][r.mes] = r.usadas; C.recentes[r.tipo][r.mes].push([item.valor, item.data]); gravar('listas', C); }
        sinc('Tudo na planilha ✓');
        if (folhaAtual === item.id) completarFolha(r);
      } else {
        item.erro = r.lotado ? 'O bloco de ' + r.mesNome + ' está lotado.' : (r.erro || 'Erro desconhecido.');
        sinc('Um lançamento não gravou');
        if (folhaAtual === item.id) completarFolha({ erro: item.erro });
      }
      gravar('fila', FILA); pintarFila(); avisoBloco();
      enviarFila();
    })
    .catch(function () {
      enviando = false; enviandoId = null; pintarFila();
      sinc('Sem internet: ' + FILA.length + ' na fila, envio quando voltar');
      if (folhaAtual === item.id) $('statusEnvio').textContent = 'Guardado no celular. Envio quando a internet voltar.';
    });
}

function trocarUrl() {
  var u = $('novaUrl').value.trim();
  if (!/^https:\/\/script\.google\.com\/.+\/exec$/.test(u)) { alert('O link precisa começar com https://script.google.com e terminar em /exec'); return; }
  CONF.url = u; gravar('conf', CONF); $('carregando').textContent = 'Tentando de novo…'; buscarListas();
}

// ---------- status das leituras, no topo ----------
// Uma leitura só: mostra o nome dela. Várias juntas: "Carregando 2 de 9 ▾" e a seta abre a lista.
var CARGAS = [], MSG = '', AVISO = '', EM_CURSO = {}, verRodada = false, retentando = false;
function lendo() { return CARGAS.filter(function (c) { return c.estado === 'lendo'; }); }
function sinc(t) { MSG = t; verRodada = false; if (!lendo().length) pintarStatus(); }
function carga(nome, refazer) {
  // Tentar de novo: a linha que falhou volta a girar no mesmo lugar da lista.
  var c = CARGAS.filter(function (x) { return x.nome === nome && x.estado === 'erro'; })[0];
  if (c && retentando) { c.estado = 'lendo'; c.msg = ''; }
  else {
    if (!lendo().length) CARGAS = []; // começa uma rodada nova
    c = { nome: nome, estado: 'lendo', msg: '' };
    CARGAS.push(c);
  }
  c.refazer = refazer; verRodada = true; pintarStatus();
  return function (ok, msg) {
    if (c.estado !== 'lendo') return;
    c.estado = ok ? 'ok' : 'erro'; c.msg = msg || '';
    if (!lendo().length) {
      var erros = CARGAS.filter(function (x) { return x.estado === 'erro'; });
      if (CARGAS.length === 1) MSG = erros.length ? c.nome + ': ' + c.msg : '✓ ' + c.nome + ' em dia';
      else MSG = erros.length ? '⚠ ' + erros.length + ' de ' + CARGAS.length + ' não carregaram' : '✓ Tudo carregado';
      if (!erros.length) setTimeout(function () { if (!lendo().length && verRodada) { verRodada = false; fecharCargas(); pintarStatus(); } }, 6000);
    }
    pintarStatus();
  };
}
function erroTexto(e) { return e && e.message && e.message !== 'Failed to fetch' ? e.message : 'sem conexão'; }
function pintarStatus() {
  var el = $('sinc'), l = lendo(), t;
  // Com falha, a seta fica para dar acesso ao botão de tentar de novo.
  var falhou = !l.length && CARGAS.some(function (c) { return c.estado === 'erro'; });
  var varias = (CARGAS.length > 1 && verRodada) || falhou;
  if (l.length) t = varias ? 'Carregando ' + (CARGAS.length - l.length) + ' de ' + CARGAS.length + '…' : 'Lendo ' + l[0].nome.toLowerCase() + '…';
  else t = AVISO || MSG || '\u00a0';
  el.innerHTML = esc(t) + (varias ? ' <span class="seta">▾</span>' : '');
  el.classList.toggle('clicavel', varias);
  if (!varias) fecharCargas(); else if (!$('painelCargas').classList.contains('oculto')) pintarCargas();
}
function pintarCargas() {
  var botao = !lendo().length && CARGAS.some(function (c) { return c.estado === 'erro' && c.refazer; }) ?
    '<button class="btn claro" id="btnRetentar" onclick="retentar(event)">↻ Tentar de novo os que falharam</button>' : '';
  $('painelCargas').innerHTML = botao + CARGAS.map(function (c) {
    var ic = c.estado === 'lendo' ? '<span class="gira"></span>' : c.estado === 'ok' ? '<span class="ok">✓</span>' : '<span class="er">!</span>';
    return '<div class="lc">' + ic + '<div><div>' + esc(c.nome) + '</div>' + (c.msg ? '<small>' + esc(c.msg) + '</small>' : '') + '</div></div>';
  }).join('');
}
// Só quando a pessoa toca no botão (nunca sozinho).
function retentar(e) {
  e.stopPropagation();
  var falhas = CARGAS.filter(function (c) { return c.estado === 'erro' && c.refazer; });
  retentando = true;
  falhas.forEach(function (c) { c.refazer(); });
  retentando = false;
  pintarCargas();
}
function fecharCargas() { $('painelCargas').classList.add('oculto'); }
$('sinc').onclick = function (e) {
  if (!this.classList.contains('clicavel')) return;
  e.stopPropagation(); pintarCargas(); $('painelCargas').classList.toggle('oculto');
};
document.addEventListener('click', function (e) { if (!$('painelCargas').contains(e.target)) fecharCargas(); });

// Lê tudo de uma vez ao abrir o app, para os menus já abrirem prontos.
// Ordem: o mês aberto primeiro, depois os outros. Listas de meses sem lançamento não precisam ir à planilha.
// Cada passo protegido: um erro num deles não impede os outros de começar.
function tentar(f) { try { f(); } catch (e) { console.log('carregarTudo', e); } }
var PEDIU_IND = false; // o indicadores.js pode carregar depois do app.js; ele confere isto
function carregarTudo() {
  if (!CONF || !navigator.onLine || !C) return;
  var m0 = Number($('mes').value), nada = function () {}, meses = [m0];
  for (var i = 0; i < 12; i++) if (i !== m0) meses.push(i);
  meses.forEach(function (m) {
    ['despesa', 'entrada', 'investimento'].forEach(function (t) {
      tentar(function () {
        if (m !== m0 && C.uso && C.uso[t] && C.uso[t][m] === 0) { if (!CACHE_LISTA[t + m] || CACHE_LISTA[t + m].length) { CACHE_LISTA[t + m] = []; gravar('listaMes', CACHE_LISTA); } return; }
        buscarLista(t, m).catch(nada);
      });
    });
    if (m === m0) { tentar(lerTetos); tentar(lerCaixinhas); }
  });
  PEDIU_IND = true;
  if (typeof preCarregarInd === 'function') tentar(preCarregarInd);
}
// No máximo 2 pedidos à planilha ao mesmo tempo (o Apps Script engasga com muitos juntos).
var NA_VEZ = 0, ESPERANDO = [];
function naFila(f) {
  return new Promise(function (ok, falha) {
    ESPERANDO.push(function () {
      NA_VEZ++;
      var fim = function () { NA_VEZ--; proximoDaFila(); };
      f().then(function (v) { fim(); ok(v); }, function (e) { fim(); falha(e); });
    });
    proximoDaFila();
  });
}
function proximoDaFila() { while (NA_VEZ < 2 && ESPERANDO.length) ESPERANDO.shift()(); }
// Mesma leitura pedida duas vezes (ex.: abriu o menu enquanto carregava) = um pedido só.
function umaVez(k, f) {
  if (EM_CURSO[k]) return EM_CURSO[k];
  var p = f();
  EM_CURSO[k] = p;
  var limpa = function () { if (EM_CURSO[k] === p) delete EM_CURSO[k]; };
  p.then(limpa, limpa);
  return p;
}

function pintarFila() {
  var el = $('fila'), erros = FILA.filter(function (f) { return f.erro; }), pend = FILA.length - erros.length;
  var h = '';
  if (pend) h += '<button class="fila filaBtn" onclick="verFila()">⏳ ' + pend + ' lançamento' + (pend > 1 ? 's' : '') + ' esperando para ir à planilha <b>Ver fila ›</b></button>';
  erros.forEach(function (f) {
    h += '<div class="fila"><b>Não gravou:</b> ' + esc(f.nome) + ' · ' + brl(f.valor) + '<br>' + esc(f.erro) +
      '<div class="acoes"><button onclick="tentarDeNovo(\'' + f.id + '\')">Tentar de novo</button>' +
      '<button onclick="descartar(\'' + f.id + '\')">Descartar</button></div></div>';
  });
  el.innerHTML = h;
}
// ---------- fila de envio: ver e cancelar ----------
var cancelarArmado = null;
function verFila() {
  if (!FILA.length) { fechar(); return; }
  var h = '<h2>Fila de envio</h2><div class="sub">' + (navigator.onLine ? 'Enviando um por vez para a planilha.' : 'Sem internet: vão para a planilha quando ela voltar.') +
    ' Cancelar tira o lançamento da fila; ele não vai para a planilha.</div><div class="itens" style="margin:0 0 12px;border:1px solid #DDE3DF">';
  FILA.forEach(function (f) {
    var agora = f.id === enviandoId, armado = cancelarArmado === f.id;
    h += '<div class="item"><div class="esq"><div class="nm">' + esc(f.nome) + '</div><div class="det">' +
      esc([f.tipo.charAt(0).toUpperCase() + f.tipo.slice(1), ddmm(f.data), C ? C.meses[f.mes] : ''].join(' · ')) +
      (f.erro ? ' · <span style="color:#D93B30">não gravou</span>' : '') + '</div></div>' +
      '<div style="text-align:right"><div class="vl">' + brl(f.valor) + '</div>' +
      (agora ? '<div class="det">enviando…</div>' :
        '<button class="chip' + (armado ? ' armado' : '') + '" style="margin-top:4px" onclick="cancelarEnvio(\'' + f.id + '\')">' + (armado ? 'Confirmar' : 'Cancelar') + '</button>') +
      '</div></div>';
  });
  abrir(h + '</div><button class="btn claro" onclick="fechar()">Fechar</button>');
}
function cancelarEnvio(id) {
  if (id === enviandoId) return verFila();
  if (cancelarArmado !== id) { cancelarArmado = id; return verFila(); } // 1º toque arma, 2º confirma
  cancelarArmado = null;
  FILA = FILA.filter(function (f) { return f.id !== id; }); gravar('fila', FILA);
  pintarFila(); avisoBloco(); if (vista === 'lista') pintarLista(CACHE_LISTA[tipoLista + mesLista], false);
  sinc(FILA.length ? FILA.length + ' na fila' : 'Fila vazia');
  verFila();
}

function tentarDeNovo(id) { FILA.forEach(function (f) { if (f.id === id) delete f.erro; }); gravar('fila', FILA); enviarFila(); pintarFila(); }
function descartar(id) { FILA = FILA.filter(function (f) { return f.id !== id; }); gravar('fila', FILA); pintarFila(); avisoBloco(); }

// ---------- formulário ----------
function hojeISO() { var d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); }

function chips(el, itens, cores, chave) {
  el.innerHTML = '';
  itens.forEach(function (it) {
    var b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.textContent = it;
    b.onclick = function () { escolha[chave] = it; pintar(el, cores, chave); validar(); };
    el.appendChild(b);
  });
  if (itens.indexOf(escolha[chave]) < 0) escolha[chave] = '';
  pintar(el, cores, chave);
}
function pintar(el, cores, chave) {
  Array.prototype.forEach.call(el.children, function (b) {
    var sel = b.textContent === escolha[chave], cor = cores[b.textContent] || '#156B54';
    b.classList.toggle('sel', sel);
    b.style.background = sel ? cor : '';
    b.style.color = sel ? (CLAROS.indexOf(cor) >= 0 ? '#084228' : '#fff') : '';
  });
}

var montado = false;
function montar(atualizacao) {
  if (!C) return;
  if (!montado) atualizacao = false; // primeira abertura: data de hoje e mês pela data
  montado = true;
  var mesSel = $('mes').value, subSel = $('subcategoria').value;
  $('mes').innerHTML = '';
  C.meses.forEach(function (m, i) { var o = document.createElement('option'); o.value = i; o.textContent = m + ' ' + C.ano; $('mes').appendChild(o); });
  chips($('formas'), C.formas, CORES_FORMA, 'forma');
  chips($('catEntrada'), C.categoriasEntrada, CORES_ENTRADA, 'categoria');
  chips($('movimentos'), C.movimentos, CORES_MOV, 'movimento');
  chips($('caixinhas'), C.caixinhas, {}, 'caixinha');
  var sel = $('subcategoria'), grupo = null, atual = '';
  sel.innerHTML = '<option value="">Escolha…</option>';
  C.subcategorias.forEach(function (s) {
    if (s.cat !== atual) { grupo = document.createElement('optgroup'); grupo.label = s.cat; sel.appendChild(grupo); atual = s.cat; }
    var o = document.createElement('option'); o.value = s.sub; o.textContent = s.sub; grupo.appendChild(o);
  });
  if (atualizacao) { $('mes').value = mesSel; sel.value = subSel; subChip(); }
  else { $('data').value = hojeISO(); mesPelaData(); }
  $('carregando').classList.add('oculto');
  if (vista === 'form') $('app').classList.remove('oculto');
  $('btnTopo').classList.toggle('oculto', vista !== 'form');
  $('mesLista').innerHTML = $('mes').innerHTML; $('mesLista').value = mesLista;
  $('mesTetos').innerHTML = $('mes').innerHTML; $('mesTetos').value = mesTetos;
  if (!atualizacao) trocarTipo('despesa'); else { avisoBloco(); validar(); }
}

function catDe(sub) { var c = ''; C.subcategorias.forEach(function (s) { if (s.sub === sub) c = s.cat; }); return c; }

function mesPelaData() {
  if (mesTocado || !$('data').value) return;
  $('mes').value = Number($('data').value.slice(5, 7)) - 1; avisoBloco(); temaDaTela();
}

function trocarTipo(t) {
  tipo = t;
  document.documentElement.style.setProperty('--tipo', COR_TIPO[t]);
  Array.prototype.forEach.call($('seletor').children, function (b) { b.classList.toggle('ativo', b.dataset.t === t); });
  ['despesa', 'entrada', 'investimento'].forEach(function (x) {
    document.querySelectorAll('.so-' + x).forEach(function (el) { el.classList.add('oculto'); });
  });
  document.querySelectorAll('.so-' + t).forEach(function (el) { el.classList.remove('oculto'); });
  $('rotNome').textContent = t === 'investimento' ? 'Descrição' : 'Nome';
  if (montado) { surgir('atalhos'); surgir('cartaoForm'); }
  $('btnSalvar').textContent = editando ? 'Salvar alterações' : 'Salvar ' + NOME_TIPO[t];
  pintarAtalhos(); avisoBloco(); validar();
}

// linhas usadas = planilha + o que está na fila para o mesmo bloco
function usadas(t, m) {
  return C.uso[t][m] + FILA.filter(function (f) { return f.tipo === t && f.mes === m && !f.erro; }).length;
}

function avisoBloco() {
  if (!C) return;
  if (editando) { $('aviso').innerHTML = ''; validar(); return; }
  var m = Number($('mes').value), u = usadas(tipo, m), vagas = C.vagas[tipo], el = $('aviso');
  if (u >= vagas) el.innerHTML = '<div class="aviso vermelho">O bloco de ' + NOME_TIPO[tipo] + 's de ' + C.meses[m] + ' está lotado (' + vagas + ' de ' + vagas + '). Não dá para gravar mais neste mês.</div>';
  else if (u >= Math.ceil(vagas * C.alerta)) el.innerHTML = '<div class="aviso amarelo">Atenção: ' + u + ' de ' + vagas + ' linhas de ' + NOME_TIPO[tipo] + 's de ' + C.meses[m] + ' já usadas.</div>';
  else el.innerHTML = '';
  validar();
}

function valorNum() { var n = numero($('valor').value); return n === '' ? 0 : n; }

function validar() {
  if (!C) return;
  var m = Number($('mes').value);
  var cabe = (editando && editando.mes === m) || usadas(tipo, m) < C.vagas[tipo];
  var ok = $('nome').value.trim() && valorNum() > 0 && $('data').value && cabe;
  if (tipo === 'despesa') ok = ok && escolha.forma && $('subcategoria').value && (!$('parcela').value === !$('de').value);
  if (tipo === 'entrada') ok = ok && escolha.categoria;
  if (tipo === 'investimento') ok = ok && escolha.movimento && escolha.caixinha;
  $('btnSalvar').disabled = !ok;
}

function lancamento() {
  return { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), tipo:tipo, nome:$('nome').value.trim(),
    valor:valorNum(), data:$('data').value, mes:Number($('mes').value),
    forma:escolha.forma, subcategoria:$('subcategoria').value, parcela:$('parcela').value, de:$('de').value,
    assinatura:$('assinatura').checked, fixo:$('fixo').checked, superfluo:$('superfluo').checked,
    categoria:escolha.categoria, movimento:escolha.movimento, caixinha:escolha.caixinha, obs:$('obs').value };
}

function repetido(l) {
  var naPlanilha = (C.recentes[l.tipo][l.mes] || []).some(function (r) { return r[0] === l.valor && r[1] === l.data; });
  var naFila = FILA.some(function (f) { return f.tipo === l.tipo && f.mes === l.mes && f.valor === l.valor && f.data === l.data; });
  return naPlanilha || naFila;
}

function salvar(forcar) {
  if (editando) return salvarEdicao();
  var l = lancamento();
  if (!forcar && repetido(l)) {
    return abrir('<h2>Parece repetido</h2><div class="sub">Já existe um lançamento de ' + brl(l.valor) +
      ' nessa data. Gravar mesmo assim?</div><button class="btn" onclick="fechar();salvar(true)">Gravar mesmo assim</button>' +
      '<button class="btn claro" onclick="fechar()">Cancelar</button>');
  }
  FILA.push(l); gravar('fila', FILA);
  lembrar(l); ultimo = l;
  folhaAtual = l.id;
  abrir('<h2>✓ ' + TITULO[l.tipo] + '</h2><div class="sub">' + esc(l.nome) + ' · ' + brl(l.valor) + ' · ' + C.meses[l.mes] + '</div>' +
    '<div id="retorno"></div><div class="status" id="statusEnvio">Enviando para a planilha…</div>' +
    '<button class="btn" onclick="fechar();limpar()">Novo lançamento</button>' +
    '<button class="btn claro" id="btnModelo" onclick="guardarModelo()">☆ Guardar como modelo</button>');
  pintarFila(); avisoBloco();
  enviarFila();
}

function blocoMeta(titulo, m) {
  if (!m.teto) return '<div class="meta"><div class="tit">' + esc(titulo) + '</div><div class="lin"><span>Usado</span><span>' + brl(m.usado) + ' · sem teto definido</span></div></div>';
  var pct = m.usado / m.teto, falta = m.teto - m.usado;
  return '<div class="meta"><div class="tit">' + esc(titulo) + '</div><div class="lin"><span>Usado</span><span>' + brl(m.usado) + ' de ' + brl(m.teto) + '</span></div>' +
    '<div class="barra"><div style="width:' + Math.min(100, pct * 100) + '%;background:' + m.cor + '"></div></div>' +
    '<div class="nota">' + (falta >= 0 ? 'Faltam <b>' + brl(falta) + '</b>' : 'Passou <b>' + brl(-falta) + '</b>') + ' · ' + Math.round(pct * 100) + '% usado</div></div>';
}

function completarFolha(r) {
  if (!$('retorno')) return;
  if (r.erro) { $('statusEnvio').innerHTML = '<span style="color:#D93B30"><b>Não gravou:</b> ' + esc(r.erro) + '</span>'; return; }
  var h = '';
  if (r.tetos) {
    if (r.tetos.foraDoTeto) h += '<div class="sub">Tipo Caixinha não conta nos tetos.</div>';
    else { if (r.tetos.categoria) h += blocoMeta('Teto de ' + r.tetos.categoria.nome, r.tetos.categoria); h += blocoMeta('Mês de ' + r.mesNome, r.tetos.mes); }
  }
  if (r.usadas >= Math.ceil(r.vagas * C.alerta)) h += '<div class="aviso ' + (r.usadas >= r.vagas ? 'vermelho' : 'amarelo') + '">' + r.usadas + ' de ' + r.vagas + ' linhas do bloco de ' + r.mesNome + ' usadas.</div>';
  $('retorno').innerHTML = h;
  $('statusEnvio').textContent = 'Na planilha ✓';
}

function limpar() {
  ['nome', 'valor', 'parcela', 'de', 'obs'].forEach(function (id) { $(id).value = ''; });
  ['assinatura', 'fixo', 'superfluo'].forEach(function (id) { $(id).checked = false; });
  $('subcategoria').value = ''; subChip();
  escolha = { forma:'', categoria:'', movimento:'', caixinha:'' };
  pintar($('formas'), CORES_FORMA, 'forma'); pintar($('catEntrada'), CORES_ENTRADA, 'categoria');
  pintar($('movimentos'), CORES_MOV, 'movimento'); pintar($('caixinhas'), {}, 'caixinha');
  pintarAtalhos(); validar(); window.scrollTo(0, 0);
  if (window._recarregarDepois) location.reload(); // versão nova esperando o formulário esvaziar
}

function subChip() {
  var s = $('subcategoria').value, c = catDe(s), el = $('subChip');
  if (!s) { el.classList.add('oculto'); return; }
  el.classList.remove('oculto'); el.textContent = c;
  var cor = CORES_CAT[c] || '#78909C'; el.style.color = cor; el.style.background = cor + '22';
}

function abrir(html) { $('folha').innerHTML = html; $('veu').classList.add('aberto'); }
function fechar() { $('veu').classList.remove('aberto'); folhaAtual = null; }

$('seletor').onclick = function (e) { var b = e.target.closest('button'); if (b && b.dataset.t) trocarTipo(b.dataset.t); };
$('data').onchange = function () { mesPelaData(); validar(); };
$('mes').onchange = function () { mesTocado = true; avisoBloco(); temaDaTela(); };
$('subcategoria').onchange = function () { subChip(); validar(); };
['nome', 'valor', 'parcela', 'de'].forEach(function (id) { $(id).oninput = validar; });
$('btnSalvar').onclick = function () { salvar(false); };
$('btnTopo').onclick = abrirMenu;
$('mesTetos').onchange = function () { mesTetos = Number($('mesTetos').value); temaDaTela(); pintarTetos(); surgir('listaTetos'); };
$('btnSalvarTetos').onclick = salvarTetos;
$('btnNovaCaixinha').onclick = function () { var i = vagaLivre(); if (i >= 0) editarCaixinha(i); };
$('btnApagar').onclick = pedirApagar;
$('seletorLista').onclick = function (e) { var b = e.target.closest('button'); if (b && b.dataset.t) { tipoLista = b.dataset.t; mostrarLista(); surgir('itens'); } };
$('mesLista').onchange = function () { mesLista = Number($('mesLista').value); temaDaTela(); mostrarLista(); surgir('itens'); };
window.addEventListener('popstate', voltar);
window.addEventListener('online', function () { enviarFila(); buscarListas(); carregarTudo(); });
document.addEventListener('visibilitychange', function () { if (!document.hidden) enviarFila(); });

// ---------- início: mostra na hora com a cópia guardada ----------
if (!CONF) {
  $('carregando').classList.remove('oculto');
  $('carregando').innerHTML = 'App ainda não configurado.<br>Abra o link de configuração que aparece no Apps Script (função <b>linkDoApp</b>).';
} else if (!C) {
  $('carregando').classList.remove('oculto');
  $('carregando').textContent = 'Primeira abertura: lendo as listas da planilha…';
  buscarListas();
} else {
  montar(false); temaDaTela();
  pintarFila();
  // atualiza as listas em segundo plano no máximo a cada 10 minutos
  if (Date.now() - ler('listasEm', 0) > 600000) buscarListas(); else enviarFila();
  // o resto (listas do mês, metas, caixinhas, indicadores) começa a carregar já
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', carregarTudo); else carregarTudo();
}

// ---------- atalhos: últimos lançamentos e modelos ----------
var CAMPOS = ['tipo', 'nome', 'valor', 'forma', 'subcategoria', 'parcela', 'de', 'assinatura', 'fixo', 'superfluo',
  'categoria', 'movimento', 'caixinha', 'obs'];
function copia(l) { var o = {}; CAMPOS.forEach(function (k) { o[k] = l[k]; }); return o; }
function assinaturaDe(l) { return JSON.stringify(copia(l)); }

function lembrar(l) {
  var c = copia(l), k = assinaturaDe(c);
  HIST = [c].concat(HIST.filter(function (h) { return assinaturaDe(h) !== k; })).slice(0, 30);
  gravar('historico', HIST);
}

function pintarAtalhos() {
  var el = $('atalhos');
  if (!el) return;
  if (editando || !C) { el.innerHTML = ''; return; }
  var mods = MODELOS.filter(function (m) { return m.tipo === tipo; });
  var recs = HIST.filter(function (h) { return h.tipo === tipo; }).slice(0, 8);
  var h = '';
  if (mods.length) {
    h += '<div class="atalhos"><div class="rot">Modelos</div><div class="trilho">';
    mods.forEach(function (m) {
      h += '<button class="atalho modelo" onclick="usarModelo(' + MODELOS.indexOf(m) + ')"><b>★ ' + esc(m.nome) + '</b><span>' + brl(m.valor) + '</span></button>';
    });
    h += '<button class="atalho editar" onclick="gerenciarModelos()">Editar</button></div></div>';
  }
  if (recs.length) {
    h += '<div class="atalhos"><div class="rot">Repetir um recente</div><div class="trilho">';
    recs.forEach(function (r) {
      h += '<button class="atalho" onclick="usarRecente(' + HIST.indexOf(r) + ')"><b>' + esc(r.nome) + '</b><span>' + brl(r.valor) + '</span></button>';
    });
    h += '</div></div>';
  }
  el.innerHTML = h;
}

// Preenche o formulário. Em atalho e modelo a data continua a de hoje; na edição vem a do lançamento.
function preencher(l, comData) {
  if (l.tipo !== tipo) trocarTipo(l.tipo);
  $('nome').value = l.nome || '';
  $('valor').value = l.valor ? Number(l.valor).toFixed(2).replace('.', ',') : '';
  $('subcategoria').value = l.subcategoria || ''; subChip();
  $('parcela').value = l.parcela || ''; $('de').value = l.de || '';
  $('assinatura').checked = !!l.assinatura; $('fixo').checked = !!l.fixo; $('superfluo').checked = !!l.superfluo;
  $('obs').value = l.obs || '';
  escolha = { forma: l.forma || '', categoria: l.categoria || '', movimento: l.movimento || '', caixinha: l.caixinha || '' };
  pintar($('formas'), CORES_FORMA, 'forma'); pintar($('catEntrada'), CORES_ENTRADA, 'categoria');
  pintar($('movimentos'), CORES_MOV, 'movimento'); pintar($('caixinhas'), {}, 'caixinha');
  if (comData) { $('data').value = l.data; $('mes').value = l.mes; mesTocado = true; }
  avisoBloco(); validar();
}
function usarRecente(i) { preencher(HIST[i], false); sinc('Copiado. Confira a data e salve.'); }
function usarModelo(i) { preencher(MODELOS[i], false); sinc('Modelo aplicado. Confira a data e salve.'); }

function guardarModelo() {
  if (!ultimo) return;
  var m = copia(ultimo);
  MODELOS = MODELOS.filter(function (x) { return !(x.tipo === m.tipo && x.nome === m.nome); });
  MODELOS.push(m); gravar('modelos', MODELOS);
  var b = $('btnModelo'); if (b) { b.textContent = '★ Guardado como modelo'; b.disabled = true; }
  pintarAtalhos();
}

function gerenciarModelos() {
  var h = '<h2>Modelos</h2><div class="sub">Toque em Apagar para tirar um modelo. Para criar, salve um lançamento e toque em “Guardar como modelo”.</div><div class="modelos">';
  MODELOS.forEach(function (m, i) {
    h += '<div class="lin"><span>★ ' + esc(m.nome) + ' · ' + brl(m.valor) + ' <small style="color:#5C6B62">(' + m.tipo + ')</small></span>' +
      '<button onclick="apagarModelo(' + i + ')">Apagar</button></div>';
  });
  if (!MODELOS.length) h += '<div class="vazio">Nenhum modelo.</div>';
  abrir(h + '</div><button class="btn claro" onclick="fechar()">Fechar</button>');
}
function apagarModelo(i) { MODELOS.splice(i, 1); gravar('modelos', MODELOS); pintarAtalhos(); gerenciarModelos(); }

// ---------- lista do mês, editar e apagar ----------
var TITULOS = { form:'Novo lançamento', lista:'Lançamentos do mês', tetos:'Metas e tetos', caixinhas:'Caixinhas', indicadores:'Indicadores' };
var ORDEM_VISTA = { form:0, lista:1, tetos:1, caixinhas:1, indicadores:1, editar:2 };
function surgir(id) { var el = $(id); if (!el) return; el.classList.remove('surge'); void el.offsetWidth; el.classList.add('surge'); }
function mostrarVista(v) {
  var dir = ORDEM_VISTA[v] >= ORDEM_VISTA[vista] ? 'entra' : 'volta';
  vista = v;
  var noForm = v === 'form' || v === 'editar';
  $('app').classList.toggle('oculto', !noForm);
  $('lista').classList.toggle('oculto', v !== 'lista');
  $('tetos').classList.toggle('oculto', v !== 'tetos');
  $('telaCaixinhas').classList.toggle('oculto', v !== 'caixinhas');
  $('telaInd').classList.toggle('oculto', v !== 'indicadores');
  document.querySelector('.salvar').classList.toggle('oculto', !noForm);
  $('btnTopo').classList.toggle('oculto', v !== 'form');
  $('titulo').textContent = v === 'editar' ? 'Editar ' + NOME_TIPO[editando.tipo] : TITULOS[v];
  temaDaTela();
  $('acoesEdicao').classList.toggle('oculto', v !== 'editar');
  $('seletor').classList.toggle('oculto', v === 'editar');
  var tela = { form:'app', editar:'app', lista:'lista', tetos:'tetos', caixinhas:'telaCaixinhas', indicadores:'telaInd' }[v];
  ['app', 'lista', 'tetos', 'telaCaixinhas', 'telaInd'].forEach(function (id) { $(id).classList.remove('entra', 'volta'); });
  void $(tela).offsetWidth; // reinicia a animação
  $(tela).classList.add(dir);
  window.scrollTo(0, 0);
}

function voltar() {
  if ($('veuSel').classList.contains('aberto')) $('veuSel').classList.remove('aberto');
  if ($('veu').classList.contains('aberto')) fechar();
  if (vista === 'editar') { sairEdicao(); mostrarVista('lista'); mostrarLista(); }
  else if (vista !== 'form') { mostrarVista('form'); }
}

function abrirMenu() {
  abrir('<h2>Menu</h2><div class="menu" style="margin-top:12px">' +
    '<button class="btn claro" onclick="irPara(\'indicadores\')">📊 Indicadores</button>' +
    '<button class="btn claro" onclick="irPara(\'lista\')">📋 Lançamentos do mês</button>' +
    '<button class="btn claro" onclick="irPara(\'tetos\')">🎯 Metas e tetos</button>' +
    '<button class="btn claro" onclick="irPara(\'caixinhas\')">🐷 Caixinhas</button></div>' +
    '<div class="sub" style="margin:14px 0 6px">Tema</div><div class="modos">' +
    [['claro', '☀️ Claro'], ['escuro', '🌙 Escuro'], ['amoled', '⚫ AMOLED']].map(function (o) {
      return '<button class="' + (MODO === o[0] ? 'sel' : '') + '" onclick="trocarModo(\'' + o[0] + '\')">' + o[1] + '</button>';
    }).join('') + '</div>' +
    '<button class="btn" onclick="fechar()">Fechar</button>' +
    '<div class="sub" style="text-align:center;margin:12px 0 0">Versão do app ' + VERSAO_APP + '</div>');
}
function irPara(v) {
  fechar(); history.pushState({ v: v }, '');
  if (v === 'lista') mostrarLista();
  if (v === 'tetos') { mesTetos = Number($('mes').value); $('mesTetos').value = mesTetos; mostrarVista('tetos'); pintarTetos(); lerTetos(); }
  if (v === 'caixinhas') { mostrarVista('caixinhas'); pintarCaixinhas(); lerCaixinhas(); }
  if (v === 'indicadores') { mesInd = Number($('mes').value); abrirIndicadores(); }
}

function mostrarLista() {
  if (vista !== 'lista') mostrarVista('lista');
  Array.prototype.forEach.call($('seletorLista').children, function (b) { b.classList.toggle('ativo', b.dataset.t === tipoLista); });
  $('itens').style.borderLeftColor = COR_TIPO[tipoLista];
  $('mesLista').value = mesLista;
  var k = tipoLista + mesLista;
  pintarLista(CACHE_LISTA[k], !CACHE_LISTA[k]);
  if (!CONF || !navigator.onLine) { if (!CACHE_LISTA[k]) $('itens').innerHTML = '<div class="vazio">Sem internet. A lista precisa da planilha.</div>'; return; }
  var pedido = k;
  buscarLista(tipoLista, mesLista).then(function (linhas) {
    if (pedido === tipoLista + mesLista && vista === 'lista') pintarLista(linhas, false);
  }).catch(function () {});
}
function buscarLista(t, m) {
  return umaVez('lista' + t + m, function () {
    var fim = carga('Lançamentos: ' + NOME_TIPO[t] + 's de ' + (C ? C.meses[m] : MES_CAP[m]).toLowerCase(), function () {
      buscarLista(t, m).then(function (linhas) { if (vista === 'lista' && tipoLista === t && mesLista === m) pintarLista(linhas, false); }).catch(function () {});
    });
    return naFila(function () { return fetch(CONF.url + '?chave=' + encodeURIComponent(CONF.chave) + '&acao=lista&tipo=' + t + '&mes=' + m); })
      .then(function (r) { return r.json(); })
      .then(function (r) {
        if (r.erro) throw new Error(r.erro);
        CACHE_LISTA[t + m] = r.linhas; gravar('listaMes', CACHE_LISTA);
        if (C) { C.uso[t][m] = r.linhas.length; gravar('listas', C); }
        fim(true); return r.linhas;
      })
      .catch(function (e) { fim(false, erroTexto(e)); throw e; });
  });
}

function ddmm(iso) { return iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) : ''; }

// bolinha na cor da categoria (gasto), da categoria de ganho ou do movimento (investimento), como na planilha
function corItem(t, l) {
  if (t === 'despesa') return CORES_CAT[catDe(l.subcategoria)] || '#78909C';
  if (t === 'entrada') return CORES_ENTRADA[l.categoria] || '#78909C';
  return CORES_MOV[l.movimento] || '#7B1E57';
}
function detalhe(t, l) {
  if (t === 'despesa') return [ddmm(l.data), l.forma, l.subcategoria, l.parcela ? l.parcela + '/' + l.de : ''].filter(String).join(' · ');
  if (t === 'entrada') return [ddmm(l.data), l.categoria, l.obs].filter(String).join(' · ');
  return [ddmm(l.data), l.movimento, l.caixinha, l.obs].filter(String).join(' · ');
}

function pintarLista(linhas, carregando) {
  var t = tipoLista, m = mesLista, h = '';
  var pend = FILA.filter(function (f) { return f.tipo === t && f.mes === m; });
  pend.forEach(function (f) {
    h += '<button class="item pendente" onclick="verFila()"><div class="esq"><div class="nm">⏳ ' + esc(f.nome) + '</div><div class="det">' +
      (f.erro ? 'Não gravou: ' + esc(f.erro) : 'Na fila · toque para ver') + '</div></div><div class="vl">' + brl(f.valor) + '</div></button>';
  });
  (linhas || []).forEach(function (l, i) {
    h += '<button class="item" onclick="editar(' + i + ')"><div class="esq"><div class="nm"><i class="ponto" style="background:' + corItem(t, l) + '"></i>' + esc(l.nome) + '</div><div class="det">' +
      esc(detalhe(t, l)) + '</div></div><div class="vl">' + brl(l.valor) + '</div></button>';
  });
  if (!h) h = '<div class="vazio">' + (carregando ? 'Carregando…' : 'Nada lançado neste mês.') + '</div>';
  $('itens').innerHTML = h;
  var total = (linhas || []).reduce(function (s, l) { return s + l.valor; }, 0);
  $('resumoLista').textContent = linhas ? linhas.length + ' de ' + (C ? C.vagas[t] : '') + ' linhas · total ' + brl(total) + ' · toque para editar' : '';
}

function editar(i) {
  var l = CACHE_LISTA[tipoLista + mesLista][i];
  editando = { tipo: tipoLista, mes: mesLista, pos: l.pos, original: { nome: l.nome, valor: l.valor, data: l.data } };
  history.pushState({ v:'editar' }, '');
  mostrarVista('editar');
  preencher(Object.assign({ tipo: tipoLista, mes: mesLista }, l), true);
  trocarTipo(tipoLista);
}

function sairEdicao() {
  editando = null; mesTocado = false; limpar();
  $('data').value = hojeISO(); mesPelaData();
  trocarTipo(tipo);
}

function pedidoAlterar(acao, extra) {
  var corpo = Object.assign({ chave: CONF.chave, acao: acao, id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
    tipo: editando.tipo, mes: editando.mes, pos: editando.pos, original: editando.original }, extra || {});
  return fetch(CONF.url, { method: 'POST', body: JSON.stringify(corpo) }).then(function (r) { return r.json(); });
}

function depoisDeAlterar(r, titulo) {
  if (!r.ok) {
    abrir('<h2>Não deu certo</h2><div class="sub">' + esc(r.erro || 'Erro desconhecido.') + '</div>' +
      '<button class="btn claro" onclick="fechar()">Fechar</button>');
    return;
  }
  delete CACHE_LISTA[editando.tipo + editando.mes];
  if (r.mes !== undefined) delete CACHE_LISTA[editando.tipo + r.mes];
  gravar('listaMes', CACHE_LISTA);
  abrir('<h2>✓ ' + titulo + '</h2><div class="sub">A planilha já está atualizada.</div>' +
    '<button class="btn" onclick="fechar();history.back()">Voltar à lista</button>');
  buscarListas();
}

function salvarEdicao() {
  if (!navigator.onLine) return abrir('<h2>Sem internet</h2><div class="sub">Editar precisa falar com a planilha na hora. Tente quando a internet voltar.</div><button class="btn claro" onclick="fechar()">Fechar</button>');
  var novo = lancamento();
  abrir('<h2>Salvando…</h2><div class="sub">' + esc(novo.nome) + ' · ' + brl(novo.valor) + '</div>');
  pedidoAlterar('editar', { novo: novo })
    .then(function (r) { depoisDeAlterar(r, 'Alteração salva'); })
    .catch(function () { depoisDeAlterar({ erro: 'Sem conexão com a planilha. Nada foi mudado; tente de novo.' }); });
}

function pedirApagar() {
  var o = editando.original;
  abrir('<h2>Apagar lançamento?</h2><div class="sub">' + esc(o.nome) + ' · ' + brl(o.valor) + ' · ' + ddmm(o.data) +
    '<br>Os lançamentos de baixo sobem uma linha no bloco do mês.</div>' +
    '<button class="btn vermelho" onclick="apagarAgora()">Apagar</button><button class="btn claro" onclick="fechar()">Cancelar</button>');
}

function apagarAgora() {
  if (!navigator.onLine) return abrir('<h2>Sem internet</h2><div class="sub">Apagar precisa falar com a planilha na hora.</div><button class="btn claro" onclick="fechar()">Fechar</button>');
  abrir('<h2>Apagando…</h2>');
  pedidoAlterar('apagar')
    .then(function (r) { depoisDeAlterar(r, 'Lançamento apagado'); })
    .catch(function () { depoisDeAlterar({ erro: 'Sem conexão com a planilha. Tente de novo.' }); });
}

// ---------- conversa genérica com a planilha (script versão 3) ----------
function lerFaixas(faixas) {
  return naFila(function () { return fetch(CONF.url + '?chave=' + encodeURIComponent(CONF.chave) + '&acao=ler&faixas=' + encodeURIComponent(JSON.stringify(faixas)))
    .then(function (r) { return r.json(); })
    }).then(function (r) { if (r.erro) throw new Error(r.erro); return r.faixas; });
}
function gravarFaixas(gravacoes) {
  var corpo = { chave: CONF.chave, acao: 'gravar', id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), gravacoes: gravacoes };
  return fetch(CONF.url, { method: 'POST', body: JSON.stringify(corpo) })
    .then(function (r) { return r.json(); })
    .then(function (r) { if (!r.ok) throw new Error(r.erro || 'Erro desconhecido.'); return r; });
}
function online() {
  if (CONF && navigator.onLine) return true;
  abrir('<h2>Sem internet</h2><div class="sub">Isto precisa falar com a planilha na hora. Tente quando a internet voltar.</div><button class="btn claro" onclick="fechar()">Fechar</button>');
  return false;
}
function falhou(e) {
  abrir('<h2>Não deu certo</h2><div class="sub">' + esc(e && e.message && e.message !== 'Failed to fetch' ? e.message : 'Sem conexão com a planilha. Nada foi mudado.') +
    '</div><button class="btn claro" onclick="fechar()">Fechar</button>');
}
function numero(t) {
  t = String(t).replace(/[^\d,.-]/g, '');
  if (t === '') return '';
  if (t.indexOf(',') >= 0) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, ''); // 6.000 = seis mil
  var n = Number(t); return isFinite(n) ? Math.round(n * 100) / 100 : '';
}
function mostraNum(n) {
  if (n === '' || n === null || n === undefined || isNaN(Number(n))) return '';
  n = Math.round(Number(n) * 100) / 100;
  return (n % 1 ? n.toFixed(2) : String(n)).replace('.', ',');
}
function letra(c) { var s = ''; while (c > 0) { var m = (c - 1) % 26; s = String.fromCharCode(65 + m) + s; c = (c - m - 1) / 26; } return s; }

// ---------- metas e tetos (configuração da Metas do Ano) ----------
// Linhas da planilha: mudou a configuração? Ajuste só aqui.
var GRUPOS = [
  { id:'cat', titulo:'Tetos por categoria', ini:147, fim:156, modo:'fixo', aberto:true,
    nota:'O teto do mês é a soma destes 10. Gastos com Tipo Caixinha não contam.' },
  { id:'aparte', titulo:'Tetos à parte', ini:174, fim:179, modo:'fixo',
    nota:'Não entram na soma do teto do mês. Um mesmo gasto pode contar em mais de um.' },
  { id:'min', titulo:'Metas mínimas', ini:184, fim:185, modo:'fixo',
    nota:'Aqui o objetivo é chegar ao valor. Guardado = sobra do mês + depósitos nas caixinhas.' },
  { id:'sub', titulo:'Tetos por subcategoria', ini:190, fim:195, modo:'sub', nota:'Até 6. Linha sem subcategoria = sem teto.' },
  { id:'vez', titulo:'Limite de vezes no mês', ini:200, fim:203, modo:'vezes',
    nota:'Conta quantos lançamentos houve. Com duas subcategorias, as vezes das duas somam juntas. Até 4.' }
];
var REM = { ini:162, fim:169 };
var MES_CAP = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
var METAS = ler('cfgMetas', null), RASC = null, abertos = { cat: true };

function faixasMetas() {
  var f = [CFG.aba + '!D147:R157', CFG.aba + '!D' + REM.ini + ':R' + REM.fim];
  GRUPOS.slice(1).forEach(function (g) { f.push(CFG.aba + '!D' + g.ini + ':R' + g.fim); });
  return f;
}

function lerTetos() {
  if (!CONF || !navigator.onLine) return;
  umaVez('tetos', function () {
  var fim = carga('Metas e tetos', lerTetos);
  return lerFaixas(faixasMetas()).then(function (f) {
    METAS = { g: { cat: f[0].valores.slice(0, 10) }, soma: f[0].textos[10], rem: f[1].valores, remTxt: f[1].textos };
    GRUPOS.slice(1).forEach(function (g, i) { METAS.g[g.id] = f[2 + i].valores; });
    gravar('cfgMetas', METAS);
    RASC = null;
    if (vista === 'tetos') pintarTetos();
    fim(true);
  }).catch(function (e) { fim(false, erroTexto(e)); });
  });
}

function ehPct(tipo) { return String(tipo).indexOf('%') >= 0; }

// Rascunho: o que está na tela, em texto, para não perder ao trocar de mês ou de tipo.
function montarRascunho() {
  RASC = {};
  GRUPOS.forEach(function (g) {
    RASC[g.id] = METAS.g[g.id].map(function (r) {
      var pct = g.modo !== 'vezes' && ehPct(r[1]);
      var d = function (v) { return v === '' ? '' : pct ? mostraNum(v * 100) : mostraNum(v); };
      return { a: String(r[0]), b: g.modo === 'vezes' ? String(r[1]) : (r[1] || 'R$'), padrao: d(r[2]), meses: r.slice(3, 15).map(d) };
    });
  });
  RASC.rem = METAS.rem.map(function (r, i) {
    return { mes: String(r[0]), de: String(r[1]), para: String(r[4]), valor: mostraNum(r[7]), conf: METAS.remTxt[i][9] };
  });
}

function md(g, i, k, v) { var r = RASC[g][i]; if (k === 'mes') r.meses[mesTetos] = v; else r[k] = v; }
function tp(g, i, t) { RASC[g][i].b = t; pintarTetos(); }
function mr(i, k, v) { RASC.rem[i][k] = v; }

function opcoesSub(sel) {
  var h = '<option value="">— nenhuma —</option>', atual = '';
  (C ? C.subcategorias : []).forEach(function (s) {
    if (s.cat !== atual) { h += (atual ? '</optgroup>' : '') + '<optgroup label="' + esc(s.cat) + '">'; atual = s.cat; }
    h += '<option' + (s.sub === sel ? ' selected' : '') + '>' + esc(s.sub) + '</option>';
  });
  return h + (atual ? '</optgroup>' : '');
}
function opcoesCat(sel) {
  return '<option value="">Escolha…</option>' + METAS.g.cat.map(function (r) {
    return '<option' + (r[0] === sel ? ' selected' : '') + '>' + esc(r[0]) + '</option>';
  }).join('');
}

function cartaoMeta(g, r, i, mesNome) {
  var gid = '\'' + g.id + '\'', pct = g.modo !== 'vezes' && ehPct(r.b), h = '<div class="cfg">';
  var tipo = g.modo === 'vezes' ? '' : '<span class="tipo"><button class="' + (!pct ? 'sel' : '') + '" onclick="tp(' + gid + ',' + i + ',\'R$\')">R$</button>' +
    '<button class="' + (pct ? 'sel' : '') + '" onclick="tp(' + gid + ',' + i + ',\'% da renda\')">% renda</button></span>';
  if (g.modo === 'fixo') {
    var cor = CORES_CAT[r.a];
    h += '<div class="nm">' + (cor ? '<span class="ponto" style="background:' + cor + '"></span>' : '') + esc(r.a) + tipo + '</div>';
  } else if (g.modo === 'sub') {
    h += '<div class="nm"><select onchange="md(' + gid + ',' + i + ',\'a\',this.value)">' + opcoesSub(r.a) + '</select>' + tipo + '</div>';
  } else {
    h += '<div class="nm"><select onchange="md(' + gid + ',' + i + ',\'a\',this.value)">' + opcoesSub(r.a) + '</select></div>' +
      '<div class="nm"><span style="color:#5C6B62;font-size:14px">+</span><select onchange="md(' + gid + ',' + i + ',\'b\',this.value)">' + opcoesSub(r.b) + '</select></div>';
  }
  var un = g.modo === 'vezes' ? ' (vezes)' : pct ? ' (%)' : ' (R$)', modoNum = g.modo === 'vezes' ? 'numeric' : 'decimal';
  h += '<div class="dupla"><div><label class="rot">Padrão' + un + '</label><input inputmode="' + modoNum + '" value="' + esc(r.padrao) + '" placeholder="sem meta" oninput="md(' + gid + ',' + i + ',\'padrao\',this.value)"></div>' +
    '<div><label class="rot">Só em ' + esc(mesNome) + '</label><input inputmode="' + modoNum + '" value="' + esc(r.meses[mesTetos]) + '" placeholder="usa o padrão" oninput="md(' + gid + ',' + i + ',\'mes\',this.value)"></div></div></div>';
  return h;
}

function pintarTetos() {
  var el = $('listaTetos');
  if (!METAS || !METAS.g) { el.innerHTML = '<div class="vazio">Carregando…</div>'; return; }
  if (!RASC) montarRascunho();
  var mesNome = C ? C.meses[mesTetos] : MES_CAP[mesTetos], h = '';
  GRUPOS.forEach(function (g) {
    h += '<details class="grupo" data-g="' + g.id + '"' + (abertos[g.id] ? ' open' : '') + '><summary>' + g.titulo + '</summary><div class="resumo">' + g.nota + '</div>';
    RASC[g.id].forEach(function (r, i) { h += cartaoMeta(g, r, i, mesNome); });
    if (g.id === 'cat') h += '<div class="rodape"><span>Teto do mês</span><span>' + esc((METAS.soma || [])[3 + mesTetos] || '—') + '</span></div>';
    h += '</details>';
    if (g.id === 'cat') h += pintarRemanejamentos(mesNome);
  });
  el.innerHTML = h;
  Array.prototype.forEach.call(el.querySelectorAll('details'), function (d) {
    d.ontoggle = function () { abertos[d.dataset.g] = d.open; };
  });
}

function pintarRemanejamentos(mesNome) {
  var m = MES_CAP[mesTetos], h = '<details class="grupo" data-g="rem"' + (abertos.rem ? ' open' : '') + '><summary>Emprestar teto (remanejamentos)</summary>' +
    '<div class="resumo">O valor sai do teto de uma categoria e entra no de outra só em ' + esc(mesNome) + '. O teto do mês não muda. Se passar do que sobra na origem, vale só a parte que cabe.</div>';
  var n = 0;
  RASC.rem.forEach(function (r, i) {
    if (r.mes !== m) return;
    n++;
    h += '<div class="cfg"><div class="dupla"><div><label class="rot">De</label><select onchange="mr(' + i + ',\'de\',this.value)">' + opcoesCat(r.de) + '</select></div>' +
      '<div><label class="rot">Para</label><select onchange="mr(' + i + ',\'para\',this.value)">' + opcoesCat(r.para) + '</select></div></div>' +
      '<div class="dupla" style="margin-top:8px;align-items:flex-end"><div><label class="rot">Valor (R$)</label><input inputmode="decimal" value="' + esc(r.valor) + '" oninput="mr(' + i + ',\'valor\',this.value)"></div>' +
      '<div style="flex:none"><button class="chip" onclick="tirarRem(' + i + ')">Remover</button></div></div>' +
      (r.conf ? '<div class="det" style="margin-top:6px;font-size:13px;color:#5C6B62">' + esc(r.conf) + '</div>' : '') + '</div>';
  });
  if (!n) h += '<div class="resumo">Nenhum empréstimo em ' + esc(mesNome) + '.</div>';
  return h + '<button class="btn claro" onclick="novoRem()" style="margin-bottom:10px">+ Emprestar teto</button></details>';
}
function novoRem() {
  var i = -1;
  RASC.rem.forEach(function (r, j) { if (i < 0 && !r.mes && !r.de && !r.para && !r.valor) i = j; });
  if (i < 0) return alert('As 8 linhas de remanejamento do ano estão usadas. Remova alguma.');
  RASC.rem[i] = { mes: MES_CAP[mesTetos], de: '', para: '', valor: '', conf: '' };
  abertos.rem = true; pintarTetos();
}
function tirarRem(i) { RASC.rem[i] = { mes: '', de: '', para: '', valor: '', conf: '' }; pintarTetos(); }

function guardarRascunhoTetos() {} // o rascunho já é atualizado a cada tecla

function salvarTetos() {
  if (!RASC) return;
  var erro = '';
  RASC.rem.forEach(function (r) {
    if (!r.mes) return;
    if (!r.de || !r.para || numero(r.valor) === '') erro = 'Complete De, Para e Valor em todo empréstimo (ou remova).';
    else if (r.de === r.para) erro = 'Num empréstimo, De e Para precisam ser categorias diferentes.';
  });
  if (erro) return alert(erro);
  if (!online()) return;
  var conv = function (t, pct) { var n = numero(t); return n === '' ? '' : pct ? Math.round(n * 100) / 10000 : n; };
  var grav = GRUPOS.map(function (g) {
    var valores = RASC[g.id].map(function (r) {
      var pct = g.modo !== 'vezes' && ehPct(r.b);
      var nums = [conv(r.padrao, pct)].concat(r.meses.map(function (x) { return conv(x, pct); }));
      if (g.modo === 'vezes') nums = nums.map(function (x) { return x === '' ? '' : Math.round(x); });
      if (g.modo === 'fixo') return [r.b].concat(nums);
      var vazia = !r.a && !(g.modo === 'vezes' && r.b) && nums.every(function (x) { return x === ''; });
      if (vazia) return nums.map(function () { return ''; }).concat(['', '']);
      return [r.a, r.b].concat(nums);
    });
    return { faixa: CFG.aba + '!' + (g.modo === 'fixo' ? 'E' : 'D') + g.ini + ':R' + g.fim, valores: valores };
  });
  grav.push({ faixa: CFG.aba + '!D' + REM.ini + ':L' + REM.fim, valores: RASC.rem.map(function (r) {
    return r.mes ? [r.mes, r.de, '', '', r.para, '', '', numero(r.valor), ''] : ['', '', '', '', '', '', '', '', ''];
  }) });
  abrir('<h2>Salvando metas…</h2>');
  gravarFaixas(grav).then(function () {
    abrir('<h2>✓ Metas salvas</h2><div class="sub">A planilha já está atualizada.</div><button class="btn" onclick="fechar()">Ok</button>');
    lerTetos();
  }).catch(falhou);
}

// ---------- caixinhas (Metas do Ano, linhas 208–227: D nome, E alvo, F prazo, G saldo 01/01, J saldo real, M situação) ----------
// Vaga 1 (Reserva): E208 é fórmula (alvo automático); N208 = "6 meses"/"12 meses"; P208 = texto da conta. O app nunca grava em E208.
var MES_CURTO = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
function faixaCx() { return CFG.aba + '!D' + CFG.cxIni + ':P' + CFG.cxFim; }

function lerCaixinhas() {
  if (!CONF || !navigator.onLine) return;
  umaVez('caixinhas', function () {
    var fim = carga('Caixinhas', lerCaixinhas);
    return lerFaixas([faixaCx()]).then(function (f) {
      CX = f[0].valores; gravar('cfgCx', CX);
      if (vista === 'caixinhas') pintarCaixinhas();
      fim(true);
    }).catch(function (e) { fim(false, erroTexto(e)); });
  });
}

function prazoTexto(v) { return v ? MES_CURTO[Number(String(v).slice(5, 7)) - 1] + '/' + String(v).slice(0, 4) : ''; }
function vagaLivre() { if (!CX) return -1; for (var i = 0; i < CX.length; i++) if (!String(CX[i][0]).trim()) return i; return -1; }

function pintarCaixinhas() {
  var el = $('listaCaixinhas');
  if (!CX) { el.innerHTML = '<div class="vazio">Carregando…</div>'; return; }
  var h = '';
  CX.forEach(function (l, i) {
    if (!String(l[0]).trim()) return;
    var det = [l[1] !== '' ? 'Alvo ' + brl(l[1]) + (i === 0 ? ' (auto, ' + (l[10] || '6 meses') + ')' : '') : (i === 0 ? 'alvo automático' : 'sem alvo'), l[2] ? 'até ' + prazoTexto(l[2]) : '', l[9] || 'Ativa'].filter(String).join(' · ');
    h += '<button class="item cx' + (l[9] === 'Encerrada' ? ' encerrada' : '') + '" onclick="editarCaixinha(' + i + ')"><div class="esq">' +
      '<span class="chipcx">' + esc(l[0]) + '</span><div class="det">' + esc(det) + '</div></div>' +
      '<div class="vl">' + (l[3] !== '' ? brl(l[3]) : '') + '</div></button>';
  });
  el.innerHTML = h || '<div class="vazio">Nenhuma caixinha cadastrada.</div>';
  $('btnNovaCaixinha').disabled = vagaLivre() < 0;
  $('btnNovaCaixinha').textContent = vagaLivre() < 0 ? 'As 20 vagas estão ocupadas' : '+ Nova caixinha';
}

var situacaoCx = 'Ativa';
function editarCaixinha(i) {
  var l = CX[i], nova = !String(l[0]).trim();
  situacaoCx = l[9] || 'Ativa';
  var campo = function (id, rot, val, extra) {
    return '<div class="campo"><label class="rot">' + rot + '</label><input id="' + id + '" value="' + esc(val) + '" ' + (extra || '') + '></div>';
  };
  var h = '<h2>' + (nova ? 'Nova caixinha' : esc(l[0])) + '</h2><div class="sub">Vaga ' + (i + 1) + (i === 0 ? ' · fixa da Reserva de emergência' : '') + '</div>' +
    (nova ? campo('cxNome', 'Nome', '', 'autocomplete="off"') : '') +
    (i === 0 ?
      '<div class="campo"><label class="rot">Alvo automático</label><div class="chips" id="cxMeses">' +
        ['6 meses', '12 meses'].map(function (s) { return '<button class="chip" onclick="mesesCx(\'' + s + '\')">' + s + ' de gastos</button>'; }).join('') +
        '</div><div class="sub" style="margin-top:6px">Alvo hoje: ' + (l[1] !== '' ? brl(l[1]) : '—') + (l[12] ? ' · ' + esc(l[12]) : '') +
        '. Usa a média dos meses já encerrados; antes disso, o teto do mês. Gastos pagos com caixinha ficam de fora.</div></div>' :
      campo('cxAlvo', 'Alvo (R$)', mostraNum(l[1]), 'inputmode="decimal" placeholder="opcional"')) +
    campo('cxPrazo', 'Prazo (mês)', l[2] ? String(l[2]).slice(0, 7) : '', 'type="month"') +
    campo('cxSaldo', 'Saldo em 01/01 (R$)', mostraNum(l[3]), 'inputmode="decimal" placeholder="digite uma vez no ano"') +
    campo('cxReal', 'Saldo real hoje (R$)', mostraNum(l[6]), 'inputmode="decimal" placeholder="opcional; vale no lugar do estimado"');
  if (i > 0 && !nova) {
    h += '<div class="campo"><label class="rot">Situação</label><div class="chips" id="cxSit">' +
      ['Ativa', 'Encerrada'].map(function (s) { return '<button class="chip" onclick="sitCx(\'' + s + '\')">' + s + '</button>'; }).join('') + '</div></div>';
  }
  h += '<button class="btn" style="margin-top:14px" onclick="salvarCaixinha(' + i + ')">Salvar caixinha</button><button class="btn claro" onclick="fechar()">Cancelar</button>';
  abrir(h);
  sitCx(situacaoCx);
  if (i === 0) { mesesEscolha = l[10] === '12 meses' ? '12 meses' : '6 meses'; mesesCx(mesesEscolha); }
}
var mesesEscolha = '6 meses';
function mesesCx(s) {
  mesesEscolha = s;
  if (!$('cxMeses')) return;
  Array.prototype.forEach.call($('cxMeses').children, function (b) {
    var sel = b.textContent.indexOf(s) === 0; b.classList.toggle('sel', sel); b.style.background = sel ? '#7B1E57' : '';
  });
}
function sitCx(s) {
  situacaoCx = s;
  if (!$('cxSit')) return;
  Array.prototype.forEach.call($('cxSit').children, function (b) {
    var sel = b.textContent === s; b.classList.toggle('sel', sel); b.style.background = sel ? (s === 'Ativa' ? '#156B54' : '#78909C') : '';
  });
}

function salvarCaixinha(i) {
  var l = CX[i], nome = $('cxNome') ? $('cxNome').value.trim() : l[0];
  if (!nome) return alert('Falta o nome.');
  var repetida = CX.some(function (o, j) { return j !== i && String(o[0]).trim().toLowerCase() === nome.toLowerCase(); });
  if (repetida) return alert('Já existe uma caixinha com esse nome (talvez encerrada). Use outro nome.');
  if (!online()) return;
  var prazo = $('cxPrazo').value ? $('cxPrazo').value + '-01' : '';
  var r = CFG.cxIni + i;
  var grav = i === 0 ? [
    { faixa: CFG.aba + '!F' + r + ':G' + r, valores: [[prazo, numero($('cxSaldo').value)]] },
    { faixa: CFG.aba + '!N' + r, valores: [[mesesEscolha]] }
  ] : [
    { faixa: CFG.aba + '!D' + r + ':G' + r, valores: [[nome, numero($('cxAlvo').value), prazo, numero($('cxSaldo').value)]] }
  ];
  grav = grav.concat([
    { faixa: CFG.aba + '!J' + r, valores: [[numero($('cxReal').value)]] },
    { faixa: CFG.aba + '!M' + r, valores: [[i === 0 ? 'Ativa' : situacaoCx]] }
  ]);
  abrir('<h2>Salvando…</h2><div class="sub">' + esc(nome) + '</div>');
  gravarFaixas(grav).then(function () {
    abrir('<h2>✓ Caixinha salva</h2><div class="sub">' + esc(nome) + ' · a planilha já está atualizada.</div><button class="btn" onclick="fechar()">Ok</button>');
    lerCaixinhas(); buscarListas();
  }).catch(falhou);
}

// ---------- listas de escolha dentro do app (no lugar do menu nativo do celular) ----------
// Cada <select> fica escondido e ganha um botão; tocar abre a lista numa folha do próprio app.
(function () {
  var orig = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
  Object.defineProperty(HTMLSelectElement.prototype, 'value', {
    get: function () { return orig.get.call(this); },
    set: function (v) { orig.set.call(this, v); rotularSel(this); }
  });
})();

function rotularSel(sel) {
  var b = sel._btn; if (!b) return;
  var o = sel.options[sel.selectedIndex], t = o ? o.textContent : '';
  if (b.firstChild.textContent !== t) b.firstChild.textContent = t;
}

function enfeitarSelects() {
  Array.prototype.forEach.call(document.querySelectorAll('select'), function (sel) {
    if (!sel._btn) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'selbtn';
      b.appendChild(document.createElement('span'));
      b.onclick = function () { abrirEscolha(sel); };
      sel._btn = b; sel.style.display = 'none'; sel.parentNode.insertBefore(b, sel.nextSibling);
    }
    rotularSel(sel);
  });
}

function abrirEscolha(sel) {
  var rot = sel.closest('div') && sel.closest('div').querySelector('label.rot');
  var titulo = rot ? rot.textContent : 'Escolha';
  var f = $('folhaSel'), h = '<h2>' + esc(titulo) + '</h2><div class="opcoes">';
  var itens = [];
  Array.prototype.forEach.call(sel.children, function (c) {
    if (c.tagName === 'OPTGROUP') {
      // nome da categoria na cor dela (paleta viva da planilha); nos temas escuros, um pouco mais clara
      var cc = CORES_CAT[c.label];
      if (cc && MODO !== 'claro') cc = mistura(cc, '#ffffff', cc === '#1A2A80' ? .55 : .8);
      h += '<div class="grp"' + (cc ? ' style="color:' + cc + '"' : '') + '>' + esc(c.label) + '</div>';
      Array.prototype.forEach.call(c.children, function (o) { h += botaoOpcao(o, itens); });
    } else h += botaoOpcao(c, itens);
  });
  f.innerHTML = h + '</div>';
  Array.prototype.forEach.call(f.querySelectorAll('.opcoes button'), function (b, i) {
    b.onclick = function () {
      sel.value = itens[i].value;
      sel.dispatchEvent(new Event('change', { bubbles: true }));
      $('veuSel').classList.remove('aberto');
    };
  });
  $('veuSel').classList.add('aberto');
  var marcado = f.querySelector('.opcoes button.sel');
  f.scrollTop = marcado ? Math.max(0, marcado.offsetTop - f.clientHeight / 2) : 0;
}
function botaoOpcao(o, itens) {
  if (o.value === '' && /…$/.test(o.textContent)) return ''; // "Escolha…" não vira opção
  itens.push(o);
  return '<button class="' + (o.selected && o.value !== '' ? 'sel' : '') + '">' + esc(o.textContent) + '</button>';
}
$('veuSel').onclick = function (e) { if (e.target === $('veuSel')) $('veuSel').classList.remove('aberto'); };
// Tocar na área escura fora da folha fecha (depois de salvar, também limpa o formulário).
$('veu').onclick = function (e) {
  if (e.target !== $('veu')) return;
  var depoisDeSalvar = !!folhaAtual;
  fechar(); if (depoisDeSalvar) limpar();
};

new MutationObserver(function () { enfeitarSelects(); }).observe(document.body, { childList: true, subtree: true });
enfeitarSelects();

// ---------- atualização automática ----------
// Se a página e o app.js vierem de versões diferentes, apaga as cópias e recarrega (uma vez só).
if (window.VERSAO_PAGINA !== VERSAO_APP && !sessionStorage.getItem('recarregou')) {
  sessionStorage.setItem('recarregou', '1');
  (window.caches ? caches.keys().then(function (ks) { return Promise.all(ks.map(function (k) { return caches.delete(k); })); }) : Promise.resolve())
    .then(function () { location.reload(); });
}
if ('serviceWorker' in navigator) {
  var tinhaControle = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(function (reg) {
    // procura versão nova ao abrir e sempre que o app volta para a tela
    document.addEventListener('visibilitychange', function () { if (!document.hidden) reg.update(); });
  });
  // versão nova instalada: recarrega na hora, se não houver nada sendo digitado
  navigator.serviceWorker.addEventListener('controllerchange', function () {
    if (!tinhaControle) { tinhaControle = true; return; }
    var ocupado = $('veu').classList.contains('aberto') || $('valor').value || $('nome').value;
    if (!ocupado) location.reload(); else window._recarregarDepois = true;
  });
}
