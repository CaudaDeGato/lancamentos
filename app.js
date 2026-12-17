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
var SCRIPT_MINIMO = 3; // versão do Codigo.gs que este app espera
var TITULO = { despesa:'Despesa salva', entrada:'Entrada salva', investimento:'Investimento salvo' };

var $ = function (id) { return document.getElementById(id); };
var brl = function (v) { return 'R$ ' + Number(v).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.'); };
var esc = function (s) { var d = document.createElement('div'); d.textContent = s; return d.innerHTML; };
var ler = function (k, padrao) { try { return JSON.parse(localStorage.getItem(k)) || padrao; } catch (e) { return padrao; } };
var gravar = function (k, v) { localStorage.setItem(k, JSON.stringify(v)); };

var CONF = ler('conf', null);           // { url, chave }
var C = ler('listas', null);            // última cópia das listas da planilha
var FILA = ler('fila', []);             // lançamentos ainda não confirmados pela planilha
var tipo = 'despesa', escolha = { forma:'', categoria:'', movimento:'', caixinha:'' }, mesTocado = false;
var folhaAtual = null, enviando = false;
var HIST = ler('historico', []);        // últimos lançamentos feitos neste celular (atalhos)
var MODELOS = ler('modelos', []);       // modelos salvos (preenchem tudo menos a data)
var CACHE_LISTA = ler('listaMes', {});  // última cópia de cada lista do mês, para abrir na hora
var vista = 'form', editando = null, ultimo = null;
var tipoLista = 'despesa', mesLista = new Date().getMonth();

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
  sinc('Atualizando listas…');
  fetch(CONF.url + '?chave=' + encodeURIComponent(CONF.chave))
    .then(function (r) { return r.json(); })
    .then(function (c) {
      if (c.erro) return sinc('Planilha: ' + c.erro);
      C = c; gravar('listas', C); gravar('listasEm', Date.now());
      if ((c.versaoScript || 0) < SCRIPT_MINIMO) sinc('Script desatualizado: cole o Codigo.gs novo e faça Nova versão');
      montar(true); if ((c.versaoScript || 0) >= SCRIPT_MINIMO) sinc('Listas atualizadas');
      enviarFila();
    })
    .catch(function () {
      sinc('Sem conexão com a planilha');
      if (!C) {
        var dev = /\/dev(\?|$)/.test(CONF.url);
        $('carregando').innerHTML = 'Não consegui falar com a planilha.<br><br>' +
          (dev ? '<b>O link configurado termina em /dev.</b> Ele só funciona dentro do editor.<br>' : '') +
          'Cole aqui o "URL do app da Web" (termina em <b>/exec</b>), que aparece em Implantar › Gerenciar implantações:<br>' +
          '<input id="novaUrl" type="url" style="background:#fff;border-radius:8px;padding:10px;margin:8px 0;font-size:14px" placeholder="https://script.google.com/macros/s/…/exec">' +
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
  enviando = true; sinc('Enviando para a planilha…');
  var corpo = Object.assign({}, item, { chave: CONF.chave, confirmar: true });
  fetch(CONF.url, { method:'POST', body: JSON.stringify(corpo) })
    .then(function (r) { return r.json(); })
    .then(function (r) {
      enviando = false;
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
      enviando = false; pintarFila();
      sinc('Sem internet: ' + FILA.length + ' na fila, envio quando voltar');
      if (folhaAtual === item.id) $('statusEnvio').textContent = 'Guardado no celular. Envio quando a internet voltar.';
    });
}

function trocarUrl() {
  var u = $('novaUrl').value.trim();
  if (!/^https:\/\/script\.google\.com\/.+\/exec$/.test(u)) { alert('O link precisa começar com https://script.google.com e terminar em /exec'); return; }
  CONF.url = u; gravar('conf', CONF); $('carregando').textContent = 'Tentando de novo…'; buscarListas();
}

function sinc(t) { $('sinc').textContent = t; }

function pintarFila() {
  var el = $('fila'), erros = FILA.filter(function (f) { return f.erro; }), pend = FILA.length - erros.length;
  var h = '';
  if (pend) h += '<div class="fila">⏳ ' + pend + ' lançamento' + (pend > 1 ? 's' : '') + ' esperando para ir à planilha.</div>';
  erros.forEach(function (f) {
    h += '<div class="fila"><b>Não gravou:</b> ' + esc(f.nome) + ' · ' + brl(f.valor) + '<br>' + esc(f.erro) +
      '<div class="acoes"><button onclick="tentarDeNovo(\'' + f.id + '\')">Tentar de novo</button>' +
      '<button onclick="descartar(\'' + f.id + '\')">Descartar</button></div></div>';
  });
  el.innerHTML = h;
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
    b.style.background = sel ? cor : '#fff';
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
  if (!atualizacao) trocarTipo('despesa'); else { avisoBloco(); validar(); }
}

function catDe(sub) { var c = ''; C.subcategorias.forEach(function (s) { if (s.sub === sub) c = s.cat; }); return c; }

function mesPelaData() {
  if (mesTocado || !$('data').value) return;
  $('mes').value = Number($('data').value.slice(5, 7)) - 1; avisoBloco();
}

function trocarTipo(t) {
  tipo = t;
  Array.prototype.forEach.call($('seletor').children, function (b) { b.classList.toggle('ativo', b.dataset.t === t); });
  ['despesa', 'entrada', 'investimento'].forEach(function (x) {
    document.querySelectorAll('.so-' + x).forEach(function (el) { el.classList.add('oculto'); });
  });
  document.querySelectorAll('.so-' + t).forEach(function (el) { el.classList.remove('oculto'); });
  $('rotNome').textContent = t === 'investimento' ? 'Descrição' : 'Nome';
  $('btnSalvar').textContent = editando ? 'Salvar alterações' : 'Salvar ' + t;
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
  if (u >= vagas) el.innerHTML = '<div class="aviso vermelho">O bloco de ' + tipo + 's de ' + C.meses[m] + ' está lotado (' + vagas + ' de ' + vagas + '). Não dá para gravar mais neste mês.</div>';
  else if (u >= Math.ceil(vagas * C.alerta)) el.innerHTML = '<div class="aviso amarelo">Atenção: ' + u + ' de ' + vagas + ' linhas de ' + tipo + 's de ' + C.meses[m] + ' já usadas.</div>';
  else el.innerHTML = '';
  validar();
}

function valorNum() { var v = $('valor').value.replace(/[^\d,.-]/g, ''); if (v.indexOf(',') >= 0) v = v.replace(/\./g, '').replace(',', '.'); return Math.round(Number(v) * 100) / 100; }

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
}

function subChip() {
  var s = $('subcategoria').value, c = catDe(s), el = $('subChip');
  if (!s) { el.classList.add('oculto'); return; }
  el.classList.remove('oculto'); el.textContent = c;
  var cor = CORES_CAT[c] || '#78909C'; el.style.color = cor; el.style.background = cor + '22';
}

function abrir(html) { $('folha').innerHTML = html; $('veu').classList.add('aberto'); }
function fechar() { $('veu').classList.remove('aberto'); folhaAtual = null; }

$('seletor').onclick = function (e) { if (e.target.dataset.t) trocarTipo(e.target.dataset.t); };
$('data').onchange = function () { mesPelaData(); validar(); };
$('mes').onchange = function () { mesTocado = true; avisoBloco(); };
$('subcategoria').onchange = function () { subChip(); validar(); };
['nome', 'valor', 'parcela', 'de'].forEach(function (id) { $(id).oninput = validar; });
$('btnSalvar').onclick = function () { salvar(false); };
$('btnTopo').onclick = function () { history.pushState({ v:'lista' }, ''); mostrarLista(); };
$('btnApagar').onclick = pedirApagar;
$('seletorLista').onclick = function (e) { if (e.target.dataset.t) { tipoLista = e.target.dataset.t; mostrarLista(); } };
$('mesLista').onchange = function () { mesLista = Number($('mesLista').value); mostrarLista(); };
window.addEventListener('popstate', voltar);
window.addEventListener('online', function () { enviarFila(); buscarListas(); });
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
  montar(false);
  pintarFila();
  // atualiza as listas em segundo plano no máximo a cada 10 minutos
  if (Date.now() - ler('listasEm', 0) > 600000) buscarListas(); else enviarFila();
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
function mostrarVista(v) {
  vista = v;
  $('app').classList.toggle('oculto', v === 'lista');
  $('lista').classList.toggle('oculto', v !== 'lista');
  document.querySelector('.salvar').classList.toggle('oculto', v === 'lista');
  $('btnTopo').classList.toggle('oculto', v !== 'form');
  $('titulo').textContent = v === 'lista' ? 'Lançamentos do mês' : editando ? 'Editar ' + editando.tipo : 'Novo lançamento';
  $('acoesEdicao').classList.toggle('oculto', v !== 'editar');
  $('seletor').classList.toggle('oculto', v === 'editar');
  window.scrollTo(0, 0);
}

function voltar() {
  if ($('veu').classList.contains('aberto')) fechar();
  if (vista === 'editar') { sairEdicao(); mostrarVista('lista'); mostrarLista(); }
  else if (vista === 'lista') { mostrarVista('form'); }
}

function mostrarLista() {
  if (vista !== 'lista') mostrarVista('lista');
  Array.prototype.forEach.call($('seletorLista').children, function (b) { b.classList.toggle('ativo', b.dataset.t === tipoLista); });
  $('mesLista').value = mesLista;
  var k = tipoLista + mesLista;
  pintarLista(CACHE_LISTA[k], !CACHE_LISTA[k]);
  if (!CONF || !navigator.onLine) { if (!CACHE_LISTA[k]) $('itens').innerHTML = '<div class="vazio">Sem internet. A lista precisa da planilha.</div>'; return; }
  sinc('Lendo a lista da planilha…');
  var pedido = k;
  fetch(CONF.url + '?chave=' + encodeURIComponent(CONF.chave) + '&acao=lista&tipo=' + tipoLista + '&mes=' + mesLista)
    .then(function (r) { return r.json(); })
    .then(function (r) {
      if (r.erro) return sinc('Planilha: ' + r.erro);
      CACHE_LISTA[pedido] = r.linhas; gravar('listaMes', CACHE_LISTA);
      if (C) { C.uso[tipoLista][mesLista] = r.linhas.length; gravar('listas', C); }
      if (pedido === tipoLista + mesLista && vista === 'lista') pintarLista(r.linhas, false);
      sinc('Lista atualizada');
    })
    .catch(function () { sinc('Sem conexão com a planilha'); });
}

function ddmm(iso) { return iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) : ''; }

function detalhe(t, l) {
  if (t === 'despesa') return [ddmm(l.data), l.forma, l.subcategoria, l.parcela ? l.parcela + '/' + l.de : ''].filter(String).join(' · ');
  if (t === 'entrada') return [ddmm(l.data), l.categoria, l.obs].filter(String).join(' · ');
  return [ddmm(l.data), l.movimento, l.caixinha, l.obs].filter(String).join(' · ');
}

function pintarLista(linhas, carregando) {
  var t = tipoLista, m = mesLista, h = '';
  var pend = FILA.filter(function (f) { return f.tipo === t && f.mes === m; });
  pend.forEach(function (f) {
    h += '<div class="item pendente"><div class="esq"><div class="nm">⏳ ' + esc(f.nome) + '</div><div class="det">' +
      (f.erro ? 'Não gravou: ' + esc(f.erro) : 'Ainda indo para a planilha') + '</div></div><div class="vl">' + brl(f.valor) + '</div></div>';
  });
  (linhas || []).forEach(function (l, i) {
    h += '<button class="item" onclick="editar(' + i + ')"><div class="esq"><div class="nm">' + esc(l.nome) + '</div><div class="det">' +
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

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
