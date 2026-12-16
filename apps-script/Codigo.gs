// App de lançamentos — versão 2 (16/12/2026)
// "Carteiro" da planilha: o app instalável (GitHub Pages) abre na hora e manda
// os lançamentos para cá em segundo plano. Protegido por uma chave secreta.
// Grava despesas, entradas e investimentos no bloco do mês na aba Dados.
// Nada de listas fixas: tudo é lido das validações da própria planilha.

var ANO = 2027;
var MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho',
             'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

// Cada bloco: título na coluna D, cabeçalho 3 linhas abaixo, depois as linhas de dados.
var BLOCOS = {
  despesa:      { titulo: 'Lançamento de Despesas',      cabecalho: 'Nome da despesa', vagas: 100 },
  entrada:      { titulo: 'Lançamento de Entradas',      cabecalho: 'Nome da entrada', vagas: 30 },
  investimento: { titulo: 'Lançamento de Investimentos', cabecalho: 'Descrição',       vagas: 30 }
};
var ALERTA = 0.9; // alerta amarelo a partir de 90% do bloco usado

var PAGINA_APP = 'https://caudadegato.github.io/lancamentos/';

function chave_() {
  var p = PropertiesService.getScriptProperties();
  var c = p.getProperty('CHAVE');
  if (!c) { c = Utilities.getUuid(); p.setProperty('CHAVE', c); }
  return c;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// GET ?chave=...  -> listas, ocupação e lançamentos do ano (para o aviso de repetido)
function doGet(e) {
  try {
    if (!e || !e.parameter || e.parameter.chave !== chave_()) return json_({ erro: 'Chave inválida.' });
    return json_(carregar());
  } catch (err) {
    return json_({ erro: err.message });
  }
}

// POST (corpo JSON) -> grava um lançamento
function doPost(e) {
  try {
    var l = JSON.parse(e.postData.contents);
    if (l.chave !== chave_()) return json_({ erro: 'Chave inválida.' });
    return json_(salvar(l));
  } catch (err) {
    return json_({ erro: err.message });
  }
}

function dados_() {
  return SpreadsheetApp.getActive().getSheetByName('Dados');
}

// Acha a primeira linha de dados de cada bloco de cada mês pela coluna D.
function mapaBlocos_(sh) {
  var col = sh.getRange(1, 4, sh.getLastRow(), 1).getValues();
  var mapa = {};
  for (var i = 0; i < col.length; i++) {
    var t = String(col[i][0]);
    for (var tipo in BLOCOS) {
      var b = BLOCOS[tipo];
      if (t.indexOf(b.titulo + ' — ') !== 0) continue;
      var mes = MESES.indexOf(t.substring(b.titulo.length + 3).split(' de ')[0]);
      if (mes < 0) continue;
      var linhaCab = i + 1 + 3; // 1-based
      if (String((col[linhaCab - 1] || [''])[0]) !== b.cabecalho) {
        throw new Error('Não achei o cabeçalho "' + b.cabecalho + '" na linha ' + linhaCab + ' da Dados.');
      }
      mapa[tipo + mes] = linhaCab + 1;
    }
  }
  return mapa;
}

function primeiraLinha_(mapa, tipo, mes) {
  var l = mapa[tipo + mes];
  if (!l) throw new Error('Não achei o bloco de ' + tipo + ' de ' + MESES[mes] + ' na Dados.');
  return l;
}

// Lê as linhas de um bloco (colunas D:M).
function lerBloco_(sh, mapa, tipo, mes) {
  return sh.getRange(primeiraLinha_(mapa, tipo, mes), 4, BLOCOS[tipo].vagas, 10).getValues();
}

function ocupada_(linha) {
  return linha[0] !== '' || linha[1] !== '';
}

// Itens de uma validação (lista ou intervalo), sem vazios.
function listaDaValidacao_(celula) {
  var v = celula.getDataValidation();
  if (!v) return [];
  var tipo = v.getCriteriaType();
  var crit = v.getCriteriaValues();
  if (tipo === SpreadsheetApp.DataValidationCriteria.VALUE_IN_LIST) {
    return crit[0].filter(String);
  }
  if (tipo === SpreadsheetApp.DataValidationCriteria.VALUE_IN_RANGE) {
    return crit[0].getValues().map(function (r) { return r[0]; }).filter(String);
  }
  return [];
}

// Subcategorias: o intervalo da validação traz a categoria na coluna ao lado.
function subcats_(sh, lDesp) {
  var out = [];
  var v = sh.getRange(lDesp, 8).getDataValidation();
  if (v && v.getCriteriaType() === SpreadsheetApp.DataValidationCriteria.VALUE_IN_RANGE) {
    var faixa = v.getCriteriaValues()[0];
    faixa.offset(0, 0, faixa.getNumRows(), 2).getValues().forEach(function (r) {
      if (r[0]) out.push({ sub: r[0], cat: r[1] });
    });
  }
  return out;
}

// Chamado ao abrir o app: listas, ocupação dos blocos e mês sugerido.
function carregar() {
  var sh = dados_();
  var mapa = mapaBlocos_(sh);
  var lDesp = primeiraLinha_(mapa, 'despesa', 0);
  var lEnt = primeiraLinha_(mapa, 'entrada', 0);
  var lInv = primeiraLinha_(mapa, 'investimento', 0);

  // Uma leitura só de D:F da aba toda (rápido), depois fatia por bloco.
  var tudo = sh.getRange(1, 4, sh.getLastRow(), 3).getValues();
  var uso = {}, recentes = {};
  ['despesa', 'entrada', 'investimento'].forEach(function (tipo) {
    uso[tipo] = []; recentes[tipo] = [];
    for (var m = 0; m < 12; m++) {
      var ini = primeiraLinha_(mapa, tipo, m) - 1;
      var linhas = tudo.slice(ini, ini + BLOCOS[tipo].vagas).filter(ocupada_);
      uso[tipo].push(linhas.length);
      recentes[tipo].push(linhas.map(function (r) {
        return [Number(r[1]) || 0, r[2] instanceof Date ? Utilities.formatDate(r[2], 'America/Sao_Paulo', 'yyyy-MM-dd') : ''];
      }));
    }
  });

  return {
    ano: ANO,
    meses: MESES,
    vagas: { despesa: BLOCOS.despesa.vagas, entrada: BLOCOS.entrada.vagas, investimento: BLOCOS.investimento.vagas },
    alerta: ALERTA,
    uso: uso,
    recentes: recentes,
    formas: listaDaValidacao_(sh.getRange(lDesp, 7)),
    subcategorias: subcats_(sh, lDesp),
    categoriasEntrada: listaDaValidacao_(sh.getRange(lEnt, 7)),
    movimentos: listaDaValidacao_(sh.getRange(lInv, 7)),
    caixinhas: listaDaValidacao_(sh.getRange(lInv, 8))
  };
}

function numero_(v) {
  var n = Number(v);
  if (!isFinite(n) || n <= 0) throw new Error('Valor inválido.');
  return Math.round(n * 100) / 100;
}

function data_(iso) {
  var p = String(iso).split('-');
  var d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
  if (isNaN(d.getTime())) throw new Error('Data inválida.');
  return d;
}

function mesmoDia_(a, b) {
  return a instanceof Date && a.getFullYear() === b.getFullYear() &&
         a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

// Monta a linha D:M de cada tipo, na ordem das colunas da Dados.
function montarLinha_(l) {
  var valor = numero_(l.valor), data = data_(l.data);
  if (!String(l.nome || '').trim()) throw new Error('Falta o nome.');
  var nome = String(l.nome).trim();
  if (l.tipo === 'despesa') {
    if (!l.forma) throw new Error('Falta o tipo (forma de pagamento).');
    if (!l.subcategoria) throw new Error('Falta a subcategoria.');
    var parc = l.parcela ? Number(l.parcela) : '', de = l.de ? Number(l.de) : '';
    if ((parc === '') !== (de === '')) throw new Error('Preencha Parcela e De juntos.');
    if (parc !== '' && (parc < 1 || de > 99 || parc > de)) throw new Error('Parcela fora do total.');
    return [nome, valor, data, l.forma, l.subcategoria, parc, de,
            l.assinatura ? true : '', l.fixo ? true : '', l.superfluo ? true : ''];
  }
  if (l.tipo === 'entrada') {
    if (!l.categoria) throw new Error('Falta a categoria.');
    return [nome, valor, data, l.categoria, '', l.obs || ''];
  }
  if (l.tipo === 'investimento') {
    if (!l.movimento) throw new Error('Falta o movimento.');
    if (!l.caixinha) throw new Error('Falta a caixinha.');
    return [nome, valor, data, l.movimento, l.caixinha, l.obs || ''];
  }
  throw new Error('Tipo desconhecido.');
}

// Grava um lançamento. Se parecer repetido (mesmo valor e data no bloco do mês)
// e confirmar não for true, devolve {repetido} sem gravar.
function salvar(l) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var cache = CacheService.getScriptCache();
    if (l.id && cache.get('id_' + l.id)) return JSON.parse(cache.get('id_' + l.id));
    var sh = dados_();
    var mapa = mapaBlocos_(sh);
    var mes = Number(l.mes);
    var linha = montarLinha_(l);
    var bloco = lerBloco_(sh, mapa, l.tipo, mes);
    var vagas = BLOCOS[l.tipo].vagas;

    if (!l.confirmar) {
      for (var i = 0; i < bloco.length; i++) {
        if (ocupada_(bloco[i]) && Number(bloco[i][1]) === linha[1] && mesmoDia_(bloco[i][2], linha[2])) {
          return { repetido: { nome: bloco[i][0], valor: bloco[i][1] } };
        }
      }
    }

    var livre = -1;
    for (var j = 0; j < bloco.length; j++) { if (!ocupada_(bloco[j])) { livre = j; break; } }
    if (livre < 0) {
      return { lotado: true, mesNome: MESES[mes] };
    }

    var linhaPlanilha = primeiraLinha_(mapa, l.tipo, mes) + livre;
    sh.getRange(linhaPlanilha, 4, 1, linha.length).setValues([linha]);
    SpreadsheetApp.flush();

    var usadas = bloco.filter(ocupada_).length + 1;
    var res = { ok: true, tipo: l.tipo, nome: linha[0], valor: linha[1], mes: mes,
                mesNome: MESES[mes], usadas: usadas, vagas: vagas };
    if (l.tipo === 'despesa') res.tetos = tetos_(mes, subcats_(sh, primeiraLinha_(mapa, 'despesa', 0)), l.subcategoria, l.forma);
    if (l.id) cache.put('id_' + l.id, JSON.stringify(res), 21600);
    return res;
  } finally {
    lock.releaseLock();
  }
}

// Lê o teto da categoria e o do mês na aba Metas {Mês} (linhas 8–17 e 18, colunas Y:AF).
function tetos_(mes, subs, subcategoria, forma) {
  var aba = SpreadsheetApp.getActive().getSheetByName('Metas ' + MESES[mes]);
  if (!aba) return null;
  var cat = '';
  subs.forEach(function (s) { if (s.sub === subcategoria) cat = s.cat; });
  var t = aba.getRange('Y8:AF18').getValues();
  function linha(r) {
    var teto = Number(t[r][1]) || 0, usado = Number(t[r][2]) || 0;
    return { nome: t[r][0], teto: teto, usado: usado, cor: t[r][7] || '#156B54' };
  }
  var res = { mes: linha(10), categoria: null, foraDoTeto: forma === 'Caixinha' };
  for (var r = 0; r < 10; r++) if (t[r][0] === cat) res.categoria = linha(r);
  return res;
}

// Teste rápido pelo editor: confere se acha os 36 blocos e lê as listas.
function testar() {
  var mapa = mapaBlocos_(dados_());
  Logger.log('Blocos achados: ' + Object.keys(mapa).length + ' (esperado 36)');
  var c = carregar();
  Logger.log('Formas: ' + c.formas.join(', '));
  Logger.log('Subcategorias: ' + c.subcategorias.length);
  Logger.log('Caixinhas: ' + c.caixinhas.join(', '));
}

// Rode DEPOIS de implantar: mostra no registro o link que configura o app no celular.
function linkDoApp() {
  var url = ScriptApp.getService().getUrl();
  if (!url) { Logger.log('Implante primeiro (Implantar › Nova implantação › App da Web).'); return; }
  Logger.log('Abra este link no celular:');
  Logger.log(PAGINA_APP + '#url=' + encodeURIComponent(url) + '&chave=' + chave_());
}
