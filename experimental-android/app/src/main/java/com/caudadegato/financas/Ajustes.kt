@file:OptIn(ExperimentalLayoutApi::class)

package com.caudadegato.financas

import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import java.time.Instant
import java.time.ZoneId

fun tituloCadastro(chave: String): String = when (chave) {
    "catGasto" -> "Categorias de gasto"
    "catGanho" -> "Categorias de ganho"
    "formas" -> "Formas de pagamento"
    else -> "Caixinhas"
}

@Composable
private fun Secao(titulo: String, conteudo: @Composable () -> Unit) {
    Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text(titulo, style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.primary)
            conteudo()
        }
    }
}

@Composable
fun TelaAjustes(abrirCadastro: (String) -> Unit) {
    val ctx = LocalContext.current
    val banco = App.banco ?: return
    val v = App.versao
    var arquivoRestaurar by remember { mutableStateOf<Uri?>(null) }
    var lembrete by remember { mutableStateOf(App.prefs(ctx).getBoolean("lembrete", true)) }

    val trocar = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocumentTree()) { uri ->
        if (uri != null) {
            val pasta = App.caminhoDaArvore(uri)
            if (pasta == null) aviso(ctx, "Não reconheci essa pasta. Tente outra.")
            else try {
                aviso(ctx, App.trocarPasta(ctx, pasta))
            } catch (e: Exception) {
                aviso(ctx, "Não deu certo: ${e.message}")
            }
        }
    }
    val escolherBackup = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) arquivoRestaurar = uri
    }

    Column(
        Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Secao("Banco de dados") {
            Text("Arquivo: ${banco.arquivo.path}", fontSize = 14.sp)
            Text(
                "Você pode ver e copiar esse arquivo pelo app Arquivos do celular.",
                fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant
            )
            OutlinedButton(onClick = { trocar.launch(null) }, modifier = Modifier.fillMaxWidth()) { Text("Trocar de pasta") }
        }

        Secao("Backup") {
            val ultimo = remember(v) { Backup.ultimo(ctx) }
            Text(
                if (ultimo == 0L) "Último backup: nunca"
                else "Último backup: " + Instant.ofEpochMilli(ultimo).atZone(ZoneId.systemDefault()).toLocalDate().format(FmtData),
                fontSize = 14.sp
            )
            Text(
                "As cópias ficam em Downloads/Finanças backups, com a data no nome.",
                fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant
            )
            Button(onClick = {
                try {
                    val f = Backup.fazer(ctx)
                    App.mudou()
                    aviso(ctx, "Backup salvo: ${f.name}")
                } catch (e: Exception) {
                    aviso(ctx, "Backup falhou: ${e.message}")
                }
            }, modifier = Modifier.fillMaxWidth()) { Text("Fazer backup agora") }
            OutlinedButton(onClick = {
                try {
                    val f = Backup.fazer(ctx)
                    App.mudou()
                    Backup.compartilhar(ctx, f)
                } catch (e: Exception) {
                    aviso(ctx, "Não deu certo: ${e.message}")
                }
            }, modifier = Modifier.fillMaxWidth()) { Text("Fazer backup e enviar (Drive, WhatsApp…)") }
            OutlinedButton(onClick = { escolherBackup.launch(arrayOf("*/*")) }, modifier = Modifier.fillMaxWidth()) {
                Text("Restaurar um backup")
            }
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("Lembrete semanal de backup", Modifier.weight(1f))
                Switch(checked = lembrete, onCheckedChange = {
                    lembrete = it
                    App.prefs(ctx).edit().putBoolean("lembrete", it).apply()
                })
            }
        }

        Secao("Cadastros") {
            listOf("catGasto", "catGanho", "formas", "caixinhas").forEach { chave ->
                Text(
                    tituloCadastro(chave) + "  ›",
                    Modifier
                        .fillMaxWidth()
                        .clickable { abrirCadastro(chave) }
                        .padding(vertical = 10.dp),
                    fontWeight = FontWeight.Bold
                )
            }
        }

        val versaoApp = remember {
            try {
                @Suppress("DEPRECATION") ctx.packageManager.getPackageInfo(ctx.packageName, 0).versionName
            } catch (e: Exception) {
                "?"
            }
        }
        Text(
            "Versão alternativa e experimental · v$versaoApp\nSeparada da planilha e do app de lançamentos.",
            fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurfaceVariant
        )
    }

    val uri = arquivoRestaurar
    if (uri != null) {
        AlertDialog(
            onDismissRequest = { arquivoRestaurar = null },
            title = { Text("Restaurar este backup?") },
            text = {
                Text(
                    "Todos os dados atuais do app serão trocados pelos do arquivo escolhido. " +
                        "Antes disso, o app guarda uma cópia do banco atual em Downloads/Finanças backups."
                )
            },
            confirmButton = {
                TextButton(onClick = {
                    arquivoRestaurar = null
                    try {
                        aviso(ctx, Backup.restaurar(ctx, uri))
                    } catch (e: Exception) {
                        aviso(ctx, "Não restaurou: ${e.message}")
                        if (App.banco == null) App.pastaSalva(ctx)?.let { p -> runCatching { App.abrir(ctx, java.io.File(p)) } }
                    }
                }) { Text("Restaurar", color = CorGasto) }
            },
            dismissButton = { TextButton(onClick = { arquivoRestaurar = null }) { Text("Cancelar") } }
        )
    }
}

// ---------------- Cadastros ----------------

private data class Edicao(
    val tabela: String,
    val id: Long?,           // null = novo
    val nome: String,
    val cor: String?,        // null = sem cor (subcategoria)
    val ativa: Boolean,
    val categoriaId: Long? = null,
    val tipoCategoria: String? = null
)

@Composable
fun TelaCadastro(chave: String) {
    val ctx = LocalContext.current
    val banco = App.banco ?: return
    val v = App.versao
    var edicao by remember { mutableStateOf<Edicao?>(null) }

    Column(
        Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text(
            "Toque num item para renomear, trocar a cor ou ocultar. Só dá para apagar o que nunca foi usado; " +
                "o que já foi usado pode ser ocultado (some das opções, mas continua nos lançamentos antigos).",
            fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant
        )
        when (chave) {
            "catGasto" -> {
                val cats = remember(v) { banco.categorias("gasto", todas = true) }
                val subs = remember(v) { banco.subcategorias(todas = true) }
                cats.forEach { c ->
                    Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)) {
                        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            LinhaItem(c.nome, c.cor, c.ativa) {
                                edicao = Edicao("categorias", c.id, c.nome, c.cor, c.ativa, tipoCategoria = "gasto")
                            }
                            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                subs.filter { it.categoriaId == c.id }.forEach { s ->
                                    Etiqueta(if (s.ativa) s.nome else "${s.nome} (oculta)", cor(c.cor).copy(alpha = if (s.ativa) 1f else 0.5f), false) {
                                        edicao = Edicao("subcategorias", s.id, s.nome, null, s.ativa, categoriaId = c.id)
                                    }
                                }
                                Etiqueta("+ Nova", Verde, false) {
                                    edicao = Edicao("subcategorias", null, "", null, true, categoriaId = c.id)
                                }
                            }
                        }
                    }
                }
                Button(onClick = { edicao = Edicao("categorias", null, "", PALETA[0], true, tipoCategoria = "gasto") }, modifier = Modifier.fillMaxWidth()) {
                    Text("+ Nova categoria de gasto")
                }
            }
            else -> {
                val tabela = if (chave == "catGanho") "categorias" else chave
                val itens = remember(v, chave) {
                    if (chave == "catGanho") banco.categorias("ganho", todas = true).map { Item(it.id, it.nome, it.cor, it.ativa) }
                    else banco.itens(chave, todas = true)
                }
                Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)) {
                    Column(Modifier.padding(horizontal = 14.dp, vertical = 4.dp)) {
                        itens.forEachIndexed { i, item ->
                            if (i > 0) HorizontalDivider(color = MaterialTheme.colorScheme.surfaceVariant)
                            Box(Modifier.padding(vertical = 10.dp)) {
                                LinhaItem(item.nome, item.cor, item.ativa) {
                                    edicao = Edicao(tabela, item.id, item.nome, item.cor, item.ativa, tipoCategoria = if (chave == "catGanho") "ganho" else null)
                                }
                            }
                        }
                    }
                }
                Button(onClick = {
                    edicao = Edicao(tabela, null, "", PALETA[0], true, tipoCategoria = if (chave == "catGanho") "ganho" else null)
                }, modifier = Modifier.fillMaxWidth()) { Text("+ Novo") }
            }
        }
    }

    val e = edicao
    if (e != null) {
        val usos = remember(e) { if (e.id == null) 0 else banco.usos(e.tabela, e.id) }
        EditorItem(e, usos, aoFechar = { edicao = null }, aoSalvar = { nome, corNova, ativa ->
            try {
                if (e.id == null) {
                    when (e.tabela) {
                        "subcategorias" -> banco.inserirSub(e.categoriaId!!, nome)
                        "categorias" -> banco.inserirCategoria(e.tipoCategoria!!, nome, corNova!!)
                        else -> banco.inserirItem(e.tabela, nome, corNova!!)
                    }
                } else {
                    banco.atualizar(e.tabela, e.id, nome, corNova, ativa)
                }
                App.mudou()
                edicao = null
            } catch (x: Exception) {
                aviso(ctx, "Não salvou: ${x.message}")
            }
        }, aoApagar = {
            try {
                banco.apagarCadastro(e.tabela, e.id!!)
                App.mudou()
                edicao = null
            } catch (x: Exception) {
                aviso(ctx, "Não apagou: ${x.message}")
            }
        })
    }
}

@Composable
private fun LinhaItem(nome: String, corHex: String, ativa: Boolean, aoTocar: () -> Unit) {
    Row(
        Modifier
            .fillMaxWidth()
            .clickable(onClick = aoTocar),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Box(
            Modifier
                .size(16.dp)
                .background(cor(corHex).copy(alpha = if (ativa) 1f else 0.4f), CircleShape)
        )
        Spacer(Modifier.width(12.dp))
        Text(
            if (ativa) nome else "$nome (oculta)",
            Modifier.weight(1f),
            fontWeight = FontWeight.Bold,
            color = if (ativa) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant
        )
        Text("Editar", color = MaterialTheme.colorScheme.primary, fontSize = 13.sp)
    }
}

@Composable
private fun EditorItem(
    e: Edicao,
    usos: Int,
    aoFechar: () -> Unit,
    aoSalvar: (String, String?, Boolean) -> Unit,
    aoApagar: () -> Unit
) {
    var nome by remember { mutableStateOf(e.nome) }
    var corEsc by remember { mutableStateOf(e.cor) }
    var ativa by remember { mutableStateOf(e.ativa) }
    var confirmar by remember { mutableStateOf(false) }
    AlertDialog(
        onDismissRequest = aoFechar,
        title = { Text(if (e.id == null) "Novo" else "Editar") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                OutlinedTextField(
                    value = nome, onValueChange = { nome = it }, label = { Text("Nome") }, singleLine = true,
                    keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences)
                )
                if (corEsc != null) {
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        PALETA.forEach { h ->
                            Box(
                                Modifier
                                    .size(30.dp)
                                    .background(cor(h), CircleShape)
                                    .border(3.dp, if (h.equals(corEsc, true)) MaterialTheme.colorScheme.onSurface else Color.Transparent, CircleShape)
                                    .clickable { corEsc = h }
                            )
                        }
                    }
                }
                if (e.id != null) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Checkbox(checked = ativa, onCheckedChange = { ativa = it })
                        Text("Aparece nas opções")
                    }
                    if (usos > 0) Text("Usado em $usos lançamento(s).", fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    else if (confirmar) Text("Toque em Apagar de novo para confirmar.", color = CorGasto, fontSize = 13.sp)
                }
            }
        },
        confirmButton = {
            TextButton(onClick = { if (nome.isNotBlank()) aoSalvar(nome.trim(), corEsc, ativa) }) { Text("Salvar") }
        },
        dismissButton = {
            Row {
                if (e.id != null && usos == 0) {
                    TextButton(onClick = { if (confirmar) aoApagar() else confirmar = true }) { Text("Apagar", color = CorGasto) }
                }
                TextButton(onClick = aoFechar) { Text("Cancelar") }
            }
        }
    )
}
