@file:OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)

package com.caudadegato.financas

import android.Manifest
import android.content.pm.PackageManager
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowLeft
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.automirrored.filled.List
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CenterAlignedTopAppBar
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import java.time.LocalDate
import java.time.YearMonth

@Composable
fun TelaPrincipal() {
    var aba by rememberSaveable { mutableIntStateOf(0) }
    var mes by remember { mutableStateOf(YearMonth.now()) }
    var editando by remember { mutableStateOf<Lanc?>(null) }
    var subtela by remember { mutableStateOf<String?>(null) }
    PedirNotificacao()
    BackHandler(enabled = editando != null || subtela != null) {
        editando = null
        subtela = null
    }
    BackHandler(enabled = editando == null && subtela == null && aba != 0) { aba = 0 }

    Scaffold(
        topBar = {
            when {
                editando != null -> BarraSimples("Editar lançamento") { editando = null }
                subtela != null -> BarraSimples(tituloCadastro(subtela!!)) { subtela = null }
                aba == 0 || aba == 2 -> BarraMes(mes) { mes = it }
                aba == 1 -> BarraSimples("Novo lançamento", null)
                else -> BarraSimples("Ajustes", null)
            }
        },
        bottomBar = {
            if (editando == null && subtela == null) {
                NavigationBar {
                    val itens = listOf(
                        Triple("Início", Icons.Filled.Home, 0),
                        Triple("Lançar", Icons.Filled.Add, 1),
                        Triple("Lista", Icons.AutoMirrored.Filled.List, 2),
                        Triple("Ajustes", Icons.Filled.Settings, 3)
                    )
                    itens.forEach { (nome, icone, i) ->
                        NavigationBarItem(
                            selected = aba == i,
                            onClick = { aba = i },
                            icon = { Icon(icone, contentDescription = nome) },
                            label = { Text(nome) }
                        )
                    }
                }
            }
        }
    ) { pad ->
        Box(
            Modifier
                .padding(pad)
                .fillMaxSize()
                .background(MaterialTheme.colorScheme.background)
        ) {
            val e = editando
            val s = subtela
            when {
                e != null -> TelaLancar(e, mes) { editando = null }
                s != null -> TelaCadastro(s)
                aba == 0 -> TelaInicio(mes) { aba = 3 }
                aba == 1 -> TelaLancar(null, mes) {}
                aba == 2 -> TelaLista(mes) { editando = it }
                else -> TelaAjustes { subtela = it }
            }
        }
    }
}

@Composable
private fun PedirNotificacao() {
    val ctx = LocalContext.current
    val pedir = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) {}
    LaunchedEffect(Unit) {
        val p = App.prefs(ctx)
        if (!p.getBoolean("pediuNotificacao", false) &&
            ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            p.edit().putBoolean("pediuNotificacao", true).apply()
            pedir.launch(Manifest.permission.POST_NOTIFICATIONS)
        }
    }
}

@Composable
fun BarraSimples(titulo: String, voltar: (() -> Unit)?) {
    TopAppBar(
        title = { Text(titulo) },
        navigationIcon = {
            if (voltar != null) IconButton(onClick = voltar) {
                Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Voltar")
            }
        },
        colors = TopAppBarDefaults.topAppBarColors(
            containerColor = VerdeEscuro, titleContentColor = Color.White, navigationIconContentColor = Color.White
        )
    )
}

@Composable
fun BarraMes(mes: YearMonth, aoMudar: (YearMonth) -> Unit) {
    CenterAlignedTopAppBar(
        title = { Text("${MESES[mes.monthValue - 1]} ${mes.year}") },
        navigationIcon = {
            IconButton(onClick = { aoMudar(mes.minusMonths(1)) }) {
                Icon(Icons.AutoMirrored.Filled.KeyboardArrowLeft, contentDescription = "Mês anterior")
            }
        },
        actions = {
            IconButton(onClick = { aoMudar(mes.plusMonths(1)) }) {
                Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight, contentDescription = "Próximo mês")
            }
        },
        colors = TopAppBarDefaults.centerAlignedTopAppBarColors(
            containerColor = cor(TEMA_MES[mes.monthValue - 1]),
            titleContentColor = Color.White,
            navigationIconContentColor = Color.White,
            actionIconContentColor = Color.White
        )
    )
}

// ---------------- Início ----------------

@Composable
fun TelaInicio(mes: YearMonth, irAjustes: () -> Unit) {
    val banco = App.banco ?: return
    val v = App.versao
    val r = remember(mes, v) { banco.resumo(mes) }
    val fatias = remember(mes, v) { banco.gastoPorCategoria(mes) }
    Column(
        Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        AvisoBackup(irAjustes)
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Indicador("Recebido", Dinheiro.txt(r.recebido), CorGanho, Modifier.weight(1f))
            Indicador("Gasto", Dinheiro.txt(r.gasto), CorGasto, Modifier.weight(1f))
        }
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Indicador("Sobra", Dinheiro.txt(r.sobra), if (r.sobra < 0) CorGasto else Verde, Modifier.weight(1f))
            Indicador("Taxa de poupança", r.taxa?.let { pct(it) } ?: "—", CorInvest, Modifier.weight(1f))
        }
        Text(
            "Investido no mês: ${Dinheiro.txt(r.depositado)} depositado, ${Dinheiro.txt(r.resgatado)} resgatado. " +
                "Sobra = recebido − gasto − investido. Taxa = investido ÷ recebido.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
        Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text("Gastos por categoria", style = MaterialTheme.typography.titleMedium)
                if (fatias.isEmpty()) {
                    Text("Nenhum gasto neste mês.", color = MaterialTheme.colorScheme.onSurfaceVariant)
                } else {
                    Rosca(fatias, r.gasto)
                    val total = fatias.sumOf { it.valor }.coerceAtLeast(1)
                    fatias.forEach { f ->
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Box(
                                Modifier
                                    .size(12.dp)
                                    .background(cor(f.cor), CircleShape)
                            )
                            Spacer(Modifier.width(8.dp))
                            Text(f.nome, Modifier.weight(1f), maxLines = 1, overflow = TextOverflow.Ellipsis)
                            Text(pct(f.valor.toDouble() / total), color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 13.sp)
                            Spacer(Modifier.width(10.dp))
                            Text(Dinheiro.txt(f.valor), fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun Indicador(titulo: String, valor: String, c: Color, modifier: Modifier) {
    Card(modifier, colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)) {
        Column(Modifier.padding(14.dp)) {
            Text(titulo.uppercase(), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Text(valor, style = EstiloValor, color = legivel(c), maxLines = 1, fontSize = if (valor.length > 12) 18.sp else 22.sp)
        }
    }
}

@Composable
private fun Rosca(fatias: List<Fatia>, totalGasto: Long) {
    val total = fatias.sumOf { it.valor }.toFloat().coerceAtLeast(1f)
    Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
        Canvas(Modifier.size(200.dp)) {
            val grossura = 34.dp.toPx()
            val lado = size.minDimension - grossura
            var inicio = -90f
            fatias.forEach { f ->
                val arco = 360f * f.valor / total
                drawArc(
                    color = cor(f.cor), startAngle = inicio, sweepAngle = arco, useCenter = false,
                    topLeft = Offset(grossura / 2, grossura / 2), size = Size(lado, lado), style = Stroke(grossura)
                )
                inicio += arco
            }
        }
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Text("Total", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Text(Dinheiro.txt(totalGasto), fontWeight = FontWeight.Bold, fontSize = 16.sp)
        }
    }
}

@Composable
private fun AvisoBackup(irAjustes: () -> Unit) {
    val ctx = LocalContext.current
    val v = App.versao
    val dias = remember(v) { Backup.diasSem(ctx) }
    val nunca = remember(v) { Backup.ultimo(ctx) == 0L }
    val temDados = remember(v) { (App.banco?.contarLancamentos() ?: 0) > 0 }
    if (dias < 7 || !temDados) return
    Card(colors = CardDefaults.cardColors(containerColor = CorAviso.copy(alpha = 0.15f))) {
        Row(Modifier.padding(start = 14.dp, end = 6.dp, top = 6.dp, bottom = 6.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(
                if (nunca) "Você ainda não fez backup." else "Último backup há $dias dias.",
                Modifier.weight(1f), color = legivel(CorAviso), fontWeight = FontWeight.Bold
            )
            TextButton(onClick = {
                try {
                    val f = Backup.fazer(ctx)
                    App.mudou()
                    aviso(ctx, "Backup salvo em Downloads/Finanças backups/${f.name}")
                } catch (e: Exception) {
                    aviso(ctx, "Backup falhou: ${e.message}")
                    irAjustes()
                }
            }) { Text("Fazer agora") }
        }
    }
}

// ---------------- Lista ----------------

@Composable
fun TelaLista(mes: YearMonth, aoEditar: (Lanc) -> Unit) {
    val banco = App.banco ?: return
    val v = App.versao
    var filtro by rememberSaveable { mutableStateOf("todos") }
    val todos = remember(mes, v) { banco.lancamentos(mes) }
    val lista = if (filtro == "todos") todos else todos.filter { it.tipo == filtro }
    Column(Modifier.fillMaxSize()) {
        FlowRow(Modifier.padding(12.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Etiqueta("Todos", Verde, filtro == "todos") { filtro = "todos" }
            Etiqueta("Gastos", CorGasto, filtro == "gasto") { filtro = "gasto" }
            Etiqueta("Ganhos", CorGanho, filtro == "ganho") { filtro = "ganho" }
            Etiqueta("Investimentos", CorInvest, filtro == "investimento") { filtro = "investimento" }
        }
        if (lista.isEmpty()) {
            Text(
                "Nada lançado aqui neste mês.",
                Modifier.padding(24.dp), color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
        LazyColumn(Modifier.fillMaxSize()) {
            items(lista, key = { it.id }) { l ->
                LinhaLanc(l) { aoEditar(l) }
                HorizontalDivider(color = MaterialTheme.colorScheme.surfaceVariant)
            }
        }
    }
}

@Composable
private fun LinhaLanc(l: Lanc, aoTocar: () -> Unit) {
    Row(
        Modifier
            .fillMaxWidth()
            .clickable(onClick = aoTocar)
            .background(MaterialTheme.colorScheme.surface)
            .padding(horizontal = 16.dp, vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Box(
            Modifier
                .size(12.dp)
                .background(cor(l.cor), CircleShape)
        )
        Spacer(Modifier.width(12.dp))
        Column(Modifier.weight(1f)) {
            Text(l.descricao, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
            val parcela = if (l.parcela != null && l.de != null) " · ${l.parcela}/${l.de}" else ""
            Text(
                l.data.format(FmtDiaMes) + " · " + l.detalhe + parcela,
                fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant,
                maxLines = 1, overflow = TextOverflow.Ellipsis
            )
        }
        Spacer(Modifier.width(8.dp))
        val sinal = when {
            l.tipo == "gasto" -> "− "
            l.tipo == "ganho" -> "+ "
            else -> ""
        }
        Text(sinal + Dinheiro.txt(l.valor), color = legivel(corTipo(l.tipo)), fontWeight = FontWeight.Bold)
    }
}

/** Data sugerida para um lançamento novo: hoje, ou o dia 1 se a tela estiver noutro mês. */
fun dataSugerida(mes: YearMonth): LocalDate =
    if (YearMonth.now() == mes) LocalDate.now() else mes.atDay(1)
