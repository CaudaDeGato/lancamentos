@file:OptIn(ExperimentalLayoutApi::class)

package com.caudadegato.financas

import android.app.DatePickerDialog
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import java.time.LocalDate
import java.time.YearMonth

@Composable
fun TelaLancar(editar: Lanc?, mes: YearMonth, aoTerminar: () -> Unit) {
    val ctx = LocalContext.current
    val banco = App.banco ?: return
    val v = App.versao
    val catsGasto = remember(v) { banco.categorias("gasto") }
    val catsGanho = remember(v) { banco.categorias("ganho") }
    val subs = remember(v) { banco.subcategorias() }
    val formas = remember(v) { banco.itens("formas") }
    val caixinhas = remember(v) { banco.itens("caixinhas") }

    var tipo by remember(editar) { mutableStateOf(editar?.tipo ?: "gasto") }
    var descricao by remember(editar) { mutableStateOf(editar?.descricao ?: "") }
    var valorTxt by remember(editar) { mutableStateOf(editar?.let { Dinheiro.editavel(it.valor) } ?: "") }
    var data by remember(editar, mes) { mutableStateOf(editar?.data ?: dataSugerida(mes)) }
    var catGasto by remember(editar) { mutableStateOf(if (editar?.tipo == "gasto") editar.categoriaId else null) }
    var subId by remember(editar) { mutableStateOf(editar?.subId) }
    var catGanho by remember(editar) { mutableStateOf(if (editar?.tipo == "ganho") editar.categoriaId else null) }
    var formaId by remember(editar) { mutableStateOf(editar?.formaId) }
    var parcela by remember(editar) { mutableStateOf(editar?.parcela?.toString() ?: "") }
    var de by remember(editar) { mutableStateOf(editar?.de?.toString() ?: "") }
    var caixinhaId by remember(editar) { mutableStateOf(editar?.caixinhaId) }
    var movimento by remember(editar) { mutableStateOf(editar?.movimento ?: "Depósito") }
    var obs by remember(editar) { mutableStateOf(editar?.obs ?: "") }
    var confirmarApagar by remember { mutableStateOf(false) }

    fun salvar() {
        val valor = Dinheiro.ler(valorTxt)
        if (valor == null || valor <= 0) return aviso(ctx, "Digite um valor maior que zero.")
        val p = parcela.toIntOrNull()
        val d = de.toIntOrNull()
        var nomePadrao = ""
        when (tipo) {
            "gasto" -> {
                val s = subs.firstOrNull { it.id == subId } ?: return aviso(ctx, "Escolha a subcategoria.")
                if (formaId == null) return aviso(ctx, "Escolha a forma de pagamento.")
                if ((p == null) != (d == null)) return aviso(ctx, "Preencha Parcela e De juntos (ou deixe os dois vazios).")
                if (p != null && d != null && (p < 1 || p > d)) return aviso(ctx, "A parcela precisa ficar entre 1 e o total.")
                nomePadrao = s.nome
            }
            "ganho" -> nomePadrao = catsGanho.firstOrNull { it.id == catGanho }?.nome
                ?: return aviso(ctx, "Escolha a categoria do ganho.")
            else -> nomePadrao = movimento + " " + (caixinhas.firstOrNull { it.id == caixinhaId }?.nome
                ?: return aviso(ctx, "Escolha a caixinha."))
        }
        val l = Lanc(
            id = editar?.id ?: 0,
            tipo = tipo,
            data = data,
            descricao = descricao.trim().ifEmpty { nomePadrao },
            valor = valor,
            categoriaId = when (tipo) {
                "gasto" -> subs.first { it.id == subId }.categoriaId
                "ganho" -> catGanho
                else -> null
            },
            subId = if (tipo == "gasto") subId else null,
            formaId = if (tipo == "gasto") formaId else null,
            parcela = if (tipo == "gasto") p else null,
            de = if (tipo == "gasto") d else null,
            caixinhaId = if (tipo == "investimento") caixinhaId else null,
            movimento = if (tipo == "investimento") movimento else null,
            obs = obs.trim().ifEmpty { null }
        )
        try {
            banco.salvar(l)
        } catch (e: Exception) {
            return aviso(ctx, "Não salvou: ${e.message}")
        }
        App.mudou()
        aviso(ctx, "${nomeTipo(tipo)} salvo" + if (editar == null) "" else " (alterado)")
        if (editar != null) aoTerminar() else {
            descricao = ""; valorTxt = ""; parcela = ""; de = ""; obs = ""
        }
    }

    Column(
        Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        if (editar == null) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf("gasto" to "💸 Gasto", "ganho" to "💰 Ganho", "investimento" to "🐷 Investimento").forEach { (t, nome) ->
                    Etiqueta(nome, corTipo(t), tipo == t) { tipo = t }
                }
            }
        } else {
            Text(nomeTipo(tipo), style = MaterialTheme.typography.titleMedium, color = legivel(corTipo(tipo)))
        }

        OutlinedTextField(
            value = valorTxt, onValueChange = { valorTxt = it },
            label = { Text("Valor (R$)") }, singleLine = true,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
            modifier = Modifier.fillMaxWidth()
        )
        OutlinedTextField(
            value = descricao, onValueChange = { descricao = it },
            label = { Text("Descrição (opcional)") }, singleLine = true,
            keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences),
            modifier = Modifier.fillMaxWidth()
        )
        OutlinedButton(
            onClick = {
                DatePickerDialog(ctx, { _, a, m, d -> data = LocalDate.of(a, m + 1, d) }, data.year, data.monthValue - 1, data.dayOfMonth).show()
            },
            modifier = Modifier.fillMaxWidth()
        ) { Text("Data: " + data.format(FmtData)) }

        when (tipo) {
            "gasto" -> {
                Rotulo("Categoria")
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    catsGasto.forEach { c ->
                        Etiqueta(c.nome, cor(c.cor), catGasto == c.id) {
                            catGasto = c.id
                            if (subs.none { it.id == subId && it.categoriaId == c.id }) subId = null
                        }
                    }
                }
                val cat = catsGasto.firstOrNull { it.id == catGasto }
                if (cat != null) {
                    Rotulo("Subcategoria")
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        subs.filter { it.categoriaId == cat.id }.forEach { s ->
                            Etiqueta(s.nome, cor(cat.cor), subId == s.id) { subId = s.id }
                        }
                    }
                }
                Rotulo("Forma de pagamento")
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    formas.forEach { f -> Etiqueta(f.nome, cor(f.cor), formaId == f.id) { formaId = f.id } }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    OutlinedTextField(
                        value = parcela, onValueChange = { parcela = it.filter(Char::isDigit).take(2) },
                        label = { Text("Parcela") }, singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        modifier = Modifier.weight(1f)
                    )
                    OutlinedTextField(
                        value = de, onValueChange = { de = it.filter(Char::isDigit).take(2) },
                        label = { Text("De") }, singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        modifier = Modifier.weight(1f)
                    )
                }
            }
            "ganho" -> {
                Rotulo("Categoria")
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    catsGanho.forEach { c -> Etiqueta(c.nome, cor(c.cor), catGanho == c.id) { catGanho = c.id } }
                }
            }
            else -> {
                Rotulo("Movimento")
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Etiqueta("Depósito", Verde, movimento == "Depósito") { movimento = "Depósito" }
                    Etiqueta("Resgate", cor("#5C8A7A"), movimento == "Resgate") { movimento = "Resgate" }
                }
                Rotulo("Caixinha")
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    caixinhas.forEach { c -> Etiqueta(c.nome, cor(c.cor), caixinhaId == c.id) { caixinhaId = c.id } }
                }
            }
        }

        OutlinedTextField(
            value = obs, onValueChange = { obs = it },
            label = { Text("Observação (opcional)") },
            keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences),
            modifier = Modifier.fillMaxWidth()
        )
        Button(
            onClick = { salvar() },
            colors = ButtonDefaults.buttonColors(containerColor = corTipo(tipo), contentColor = androidx.compose.ui.graphics.Color.White),
            modifier = Modifier.fillMaxWidth()
        ) { Text(if (editar == null) "Salvar" else "Salvar alterações") }
        if (editar != null) {
            TextButton(onClick = { confirmarApagar = true }, modifier = Modifier.fillMaxWidth()) {
                Text("Apagar lançamento", color = CorGasto)
            }
        }
    }

    if (confirmarApagar && editar != null) {
        AlertDialog(
            onDismissRequest = { confirmarApagar = false },
            title = { Text("Apagar lançamento?") },
            text = { Text("\"${editar.descricao}\" de ${Dinheiro.txt(editar.valor)} será apagado do banco.") },
            confirmButton = {
                TextButton(onClick = {
                    banco.apagar(editar.id)
                    App.mudou()
                    confirmarApagar = false
                    aviso(ctx, "Lançamento apagado")
                    aoTerminar()
                }) { Text("Apagar", color = CorGasto) }
            },
            dismissButton = { TextButton(onClick = { confirmarApagar = false }) { Text("Cancelar") } }
        )
    }
}

@Composable
fun Rotulo(texto: String) {
    Text(texto, style = MaterialTheme.typography.titleSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
}
