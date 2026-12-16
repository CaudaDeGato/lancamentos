// App de lançamentos v2 — abre na hora; envia para a planilha em segundo plano.
var CORES_CAT = { 'Alimentação':'#FF6B1A', 'Transporte':'#1E88E5', 'Casa e contas':'#8E44EC', 'Entretenimento':'#E91E63',
  'Moda e beleza':'#F5B400', 'Saúde':'#00BFA5', 'Educação':'#1A2A80', 'Presentes/doações':'#A0522D', 'Viagem':'#8DC21F',
  'Outros tipos de gastos':'#78909C' };
var CORES_FORMA = { 'Pix':'#0B4F3C', 'Crédito':'#1E8A69', 'Débito':'#6CC2A1', 'Transf Bancária':'#B9E3D2', 'Dinheiro':'#45A685', 'Caixinha':'#7B1E57' };
var CORES_ENTRADA = { 'Salário':'#00897B', 'Benefícios':'#B58500', 'Renda extra':'#1E88E5', 'Rendimentos':'#7B1E57',
  'Reembolso':'#3F51B5', 'Presentes recebidos':'#A0522D', 'Outros':'#78909C' };
var CORES_MOV = { 'Depósito':'#156B54', 'Resgate':'#9CC5B5' };
var CLAROS = ['#B9E3D2', '#9CC5B5', '#6CC2A1', '#F5B400'];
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
      montar(true); sinc('Listas atualizadas');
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

function montar(atualizacao) {
  if (!C) return;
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
  $('carregando').classList.add('oculto'); $('app').classList.remove('oculto');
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
  $('btnSalvar').textContent = 'Salvar ' + t;
  avisoBloco(); validar();
}

// linhas usadas = planilha + o que está na fila para o mesmo bloco
function usadas(t, m) {
  return C.uso[t][m] + FILA.filter(function (f) { return f.tipo === t && f.mes === m && !f.erro; }).length;
}

function avisoBloco() {
  if (!C) return;
  var m = Number($('mes').value), u = usadas(tipo, m), vagas = C.vagas[tipo], el = $('aviso');
  if (u >= vagas) el.innerHTML = '<div class="aviso vermelho">O bloco de ' + tipo + 's de ' + C.meses[m] + ' está lotado (' + vagas + ' de ' + vagas + '). Não dá para gravar mais neste mês.</div>';
  else if (u >= Math.ceil(vagas * C.alerta)) el.innerHTML = '<div class="aviso amarelo">Atenção: ' + u + ' de ' + vagas + ' linhas de ' + tipo + 's de ' + C.meses[m] + ' já usadas.</div>';
  else el.innerHTML = '';
  validar();
}

function valorNum() { var v = $('valor').value.replace(/[^\d,.-]/g, ''); if (v.indexOf(',') >= 0) v = v.replace(/\./g, '').replace(',', '.'); return Math.round(Number(v) * 100) / 100; }

function validar() {
  if (!C) return;
  var ok = $('nome').value.trim() && valorNum() > 0 && $('data').value && usadas(tipo, Number($('mes').value)) < C.vagas[tipo];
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
  var l = lancamento();
  if (!forcar && repetido(l)) {
    return abrir('<h2>Parece repetido</h2><div class="sub">Já existe um lançamento de ' + brl(l.valor) +
      ' nessa data. Gravar mesmo assim?</div><button class="btn" onclick="fechar();salvar(true)">Gravar mesmo assim</button>' +
      '<button class="btn claro" onclick="fechar()">Cancelar</button>');
  }
  FILA.push(l); gravar('fila', FILA);
  folhaAtual = l.id;
  abrir('<h2>✓ ' + TITULO[l.tipo] + '</h2><div class="sub">' + esc(l.nome) + ' · ' + brl(l.valor) + ' · ' + C.meses[l.mes] + '</div>' +
    '<div id="retorno"></div><div class="status" id="statusEnvio">Enviando para a planilha…</div>' +
    '<button class="btn" onclick="fechar();limpar()">Novo lançamento</button>');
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
  validar(); window.scrollTo(0, 0);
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

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
