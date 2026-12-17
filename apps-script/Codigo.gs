// App de lançamentos — script versão 4 (17/12/2026): nomes Gastos/Ganhos. Antes: versão 2, etapa 2 (17/12/2026): lista do mês, editar e apagar,
// e funções genéricas (ler e gravar qualquer intervalo) para o app crescer sem trocar o script.
// "Carteiro" da planilha: o app instalável (GitHub Pages) abre na hora e manda
// os lançamentos para cá em segundo plano. Protegido por uma chave secreta.
// Grava despesas, entradas e investimentos no bloco do mês na aba Dados.
// Nada de listas fixas: tudo é lido das validações da própria planilha.

var ANO = 2027;
var MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho',
             'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

// Cada bloco: título na coluna D, cabeçalho 3 linhas abaixo, depois as linhas de dados.
// largura = quantas colunas (a partir de D) o app lê e grava naquele bloco.
// Versão 4 (17/12/2026): Despesas viraram Gastos e Entradas viraram Ganhos. O script aceita
// os nomes novos e os antigos, e acha o título mesmo com um ícone antes (ex.: "💸 Lançamento de Gastos — ...").
var BLOCOS = {
  despesa:      { titulos: ['Lançamento de Gastos', 'Lançamento de Despesas'], cabecalhos: ['Nome do gasto', 'Nome da despesa'], vagas: 30, largura: 10 },
  entrada:      { titulos: ['Lançamento de Ganhos', 'Lançamento de Entradas'], cabecalhos: ['Nome do ganho', 'Nome da entrada'], vagas: 15, largura: 6 },
  investimento: { titulos: ['Lançamento de Investimentos'],                    cabecalhos: ['Descrição'],                         vagas: 15, largura: 6 }
};
var VERSAO_SCRIPT = 4;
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
    var p = e.parameter;
    if (p.acao === 'lista') return json_(listar(p.tipo, Number(p.mes)));
    if (p.acao === 'ler') return json_(ler(JSON.parse(p.faixas), p.formato === '1'));
    if (p.acao === 'abas') return json_(abas());
    if (p.acao === 'versao') return json_({ versao: VERSAO_SCRIPT });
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
    if (l.acao === 'editar' || l.acao === 'apagar') return json_(alterar(l));
    if (l.acao === 'ler') return json_(ler(l.faixas, !!l.formato));
    if (l.acao === 'gravar') return json_(gravarFaixas(l));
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
      var b = BLOCOS[tipo], resto = null;
      for (var k = 0; k < b.titulos.length && resto === null; k++) {
        var pos = t.indexOf(b.titulos[k] + ' — ');
        if (pos >= 0 && pos <= 4) resto = t.substring(pos + b.titulos[k].length + 3);
      }
      if (resto === null) continue;
      var mes = MESES.indexOf(resto.split(' de ')[0]);
      if (mes < 0) continue;
      var linhaCab = i + 1 + 3; // 1-based
      var cab = String((col[linhaCab - 1] || [''])[0]);
      if (b.cabecalhos.indexOf(cab) < 0) {
        throw new Error('Não achei o cabeçalho "' + b.cabecalhos[0] + '" na linha ' + linhaCab + ' da Dados.');
      }
      mapa[tipo + mes] = linhaCab + 1;
    }
  }
  return mapa;
}

function primeiraLinha_(mapa, tipo, mes) {
  var l = mapa[tipo + mes];
  if (!l) throw new Error('Não achei o bloco de ' + ({ despesa: 'gastos', entrada: 'ganhos', investimento: 'investimentos' })[tipo] + ' de ' + MESES[mes] + ' na Dados.');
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
    versaoScript: VERSAO_SCRIPT,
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
            !!l.assinatura, !!l.fixo, !!l.superfluo];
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

// ---------- etapa 2: lista do mês, editar e apagar ----------

function iso_(d) {
  return d instanceof Date ? Utilities.formatDate(d, 'America/Sao_Paulo', 'yyyy-MM-dd') : '';
}

function tipoValido_(tipo) {
  if (!BLOCOS[tipo]) throw new Error('Tipo desconhecido.');
}

// Linha vazia de cada bloco: caixas de seleção ficam FALSE, nunca vazias.
function linhaVazia_(tipo) {
  if (tipo === 'despesa') return ['', '', '', '', '', '', '', false, false, false];
  return ['', '', '', '', '', ''];
}

// Converte uma linha da planilha no formato que o app usa.
function paraApp_(tipo, r, pos) {
  var o = { pos: pos, nome: String(r[0]), valor: Number(r[1]) || 0, data: iso_(r[2]) };
  if (tipo === 'despesa') {
    o.forma = r[3]; o.subcategoria = r[4]; o.parcela = r[5] === '' ? '' : String(r[5]); o.de = r[6] === '' ? '' : String(r[6]);
    o.assinatura = r[7] === true; o.fixo = r[8] === true; o.superfluo = r[9] === true;
  } else if (tipo === 'entrada') {
    o.categoria = r[3]; o.obs = String(r[5]);
  } else {
    o.movimento = r[3]; o.caixinha = r[4]; o.obs = String(r[5]);
  }
  return o;
}

// GET acao=lista: todos os lançamentos de um bloco do mês, com a posição de cada um.
function listar(tipo, mes) {
  tipoValido_(tipo);
  var sh = dados_();
  var mapa = mapaBlocos_(sh);
  var bloco = sh.getRange(primeiraLinha_(mapa, tipo, mes), 4, BLOCOS[tipo].vagas, BLOCOS[tipo].largura).getValues();
  var linhas = [];
  bloco.forEach(function (r, i) { if (ocupada_(r)) linhas.push(paraApp_(tipo, r, i)); });
  return { tipo: tipo, mes: mes, vagas: BLOCOS[tipo].vagas, linhas: linhas };
}

// Lê o bloco guardando as fórmulas (quem digitou =10+5 na planilha não perde a conta ao subir a linha).
function lerComFormulas_(faixa) {
  var v = faixa.getValues(), f = faixa.getFormulas();
  return v.map(function (r, i) { return r.map(function (c, j) { return f[i][j] || c; }); });
}

// Apaga a linha pos do bloco: as de baixo sobem e a última fica vazia. Nenhuma linha da aba é apagada.
function apagarDoBloco_(sh, mapa, tipo, mes, pos) {
  var b = BLOCOS[tipo];
  var faixa = sh.getRange(primeiraLinha_(mapa, tipo, mes), 4, b.vagas, b.largura);
  var linhas = lerComFormulas_(faixa);
  linhas.splice(pos, 1);
  linhas.push(linhaVazia_(tipo));
  faixa.setValues(linhas);
}

// POST acao=editar ou acao=apagar. Confere se a linha ainda é a mesma que o app mostrou.
function alterar(l) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var cache = CacheService.getScriptCache();
    if (l.id && cache.get('id_' + l.id)) return JSON.parse(cache.get('id_' + l.id));
    tipoValido_(l.tipo);
    var sh = dados_();
    var mapa = mapaBlocos_(sh);
    var mes = Number(l.mes), pos = Number(l.pos), b = BLOCOS[l.tipo];
    if (!(pos >= 0 && pos < b.vagas)) throw new Error('Linha fora do bloco.');
    var linhaPlanilha = primeiraLinha_(mapa, l.tipo, mes) + pos;
    var atual = paraApp_(l.tipo, sh.getRange(linhaPlanilha, 4, 1, b.largura).getValues()[0], pos);
    var o = l.original || {};
    if (atual.nome !== String(o.nome) || atual.valor !== Number(o.valor) || atual.data !== o.data) {
      return { erro: 'Esse lançamento mudou na planilha. Atualize a lista e tente de novo.', mudou: true };
    }

    var res;
    if (l.acao === 'apagar') {
      apagarDoBloco_(sh, mapa, l.tipo, mes, pos);
      res = { ok: true, acao: 'apagar', tipo: l.tipo, mes: mes };
    } else {
      var novo = l.novo;
      novo.tipo = l.tipo;
      var linha = montarLinha_(novo);
      var mesNovo = Number(novo.mes);
      if (mesNovo === mes) {
        sh.getRange(linhaPlanilha, 4, 1, linha.length).setValues([linha]);
      } else {
        // Mudou de mês: grava no bloco do outro mês e tira deste.
        var destino = lerBloco_(sh, mapa, l.tipo, mesNovo);
        var livre = -1;
        for (var j = 0; j < destino.length; j++) { if (!ocupada_(destino[j])) { livre = j; break; } }
        if (livre < 0) return { lotado: true, erro: 'O bloco de ' + MESES[mesNovo] + ' está lotado.', mesNome: MESES[mesNovo] };
        sh.getRange(primeiraLinha_(mapa, l.tipo, mesNovo) + livre, 4, 1, linha.length).setValues([linha]);
        apagarDoBloco_(sh, mapa, l.tipo, mes, pos);
      }
      res = { ok: true, acao: 'editar', tipo: l.tipo, mes: mesNovo, mesAntigo: mes };
    }
    SpreadsheetApp.flush();
    if (l.id) cache.put('id_' + l.id, JSON.stringify(res), 21600);
    return res;
  } finally {
    lock.releaseLock();
  }
}

// ---------- funções genéricas: o app lê e grava qualquer intervalo ----------
// Assim, indicadores, metas e configurações no app não precisam de script novo.

function faixa_(a1) {
  var ss = SpreadsheetApp.getActive();
  var r = ss.getRange(a1);
  if (!r) throw new Error('Intervalo não encontrado: ' + a1);
  return r;
}

function celulaParaApp_(c) {
  if (c instanceof Date) return Utilities.formatDate(c, 'America/Sao_Paulo', "yyyy-MM-dd'T'HH:mm:ss");
  return c;
}

// Lê várias faixas numa chamada só. Com formato, traz também cores, negrito e mesclagens
// (para o app desenhar um pedaço do painel do jeito que está na planilha).
function ler(faixas, formato) {
  if (!Array.isArray(faixas) || !faixas.length) throw new Error('Faltam as faixas.');
  if (faixas.length > 40) throw new Error('No máximo 40 faixas por chamada.');
  return {
    faixas: faixas.map(function (a1) {
      var r = faixa_(a1);
      var o = {
        faixa: a1,
        linha: r.getRow(), coluna: r.getColumn(),
        valores: r.getValues().map(function (l) { return l.map(celulaParaApp_); }),
        textos: r.getDisplayValues()
      };
      if (formato) {
        o.fundos = r.getBackgrounds();
        o.cores = r.getFontColors();
        o.negrito = r.getFontWeights();
        o.tamanhos = r.getFontSizes();
        o.alinhamentos = r.getHorizontalAlignments();
        o.larguras = [];
        o.alturas = [];
        var sh = r.getSheet();
        for (var c = 0; c < r.getNumColumns(); c++) o.larguras.push(sh.getColumnWidth(r.getColumn() + c));
        for (var l = 0; l < r.getNumRows(); l++) o.alturas.push(sh.getRowHeight(r.getRow() + l));
        o.mescladas = r.getMergedRanges().map(function (m) {
          return { linha: m.getRow(), coluna: m.getColumn(), linhas: m.getNumRows(), colunas: m.getNumColumns() };
        });
      }
      return o;
    })
  };
}

// Nomes e tamanhos das abas.
function abas() {
  return {
    abas: SpreadsheetApp.getActive().getSheets().map(function (sh) {
      return { nome: sh.getName(), id: sh.getSheetId(), linhas: sh.getMaxRows(), colunas: sh.getMaxColumns(),
               oculta: sh.isSheetHidden() };
    })
  };
}

// Converte o que veio do app: texto "2027-01-05" vira data; "=..." é recusado (o app não grava fórmulas).
function valorDoApp_(v) {
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) return data_(v);
  if (typeof v === 'string' && v.charAt(0) === '=') throw new Error('O app não grava fórmulas.');
  if (v === null || v === undefined) return '';
  return v;
}

// Grava valores em uma ou mais faixas: {gravacoes: [{faixa, valores}]}.
// Trava de segurança: confere TUDO antes de gravar e recusa se alguma célula de destino tiver fórmula,
// para o app nunca apagar uma conta da planilha.
function gravarFaixas(l) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var cache = CacheService.getScriptCache();
    if (l.id && cache.get('id_' + l.id)) return JSON.parse(cache.get('id_' + l.id));
    var lista = l.gravacoes || [{ faixa: l.faixa, valores: l.valores }];
    var prontos = lista.map(function (g) {
      var r = faixa_(g.faixa);
      var v = g.valores;
      if (!Array.isArray(v) || v.length !== r.getNumRows() || v.some(function (x) { return !Array.isArray(x) || x.length !== r.getNumColumns(); })) {
        throw new Error('Tamanho dos valores não bate com ' + g.faixa + '.');
      }
      var f = r.getFormulas();
      for (var i = 0; i < f.length; i++) for (var j = 0; j < f[i].length; j++) {
        if (f[i][j]) throw new Error('A célula ' + r.getCell(i + 1, j + 1).getA1Notation() + ' de ' + g.faixa + ' tem fórmula; não gravei nada.');
      }
      return { r: r, v: v.map(function (x) { return x.map(valorDoApp_); }) };
    });
    prontos.forEach(function (p) { p.r.setValues(p.v); });
    SpreadsheetApp.flush();
    var res = { ok: true, gravadas: prontos.length };
    if (l.id) cache.put('id_' + l.id, JSON.stringify(res), 21600);
    return res;
  } finally {
    lock.releaseLock();
  }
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
