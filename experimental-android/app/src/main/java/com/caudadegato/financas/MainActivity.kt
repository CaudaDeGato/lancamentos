package com.caudadegato.financas

import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.os.Environment
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import java.io.File

class MainActivity : ComponentActivity() {
    private val permitido = mutableStateOf(false)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        Backup.agendarLembrete(this)
        permitido.value = Environment.isExternalStorageManager()
        setContent {
            Tema {
                Raiz(permitido.value)
            }
        }
    }

    override fun onResume() {
        super.onResume()
        permitido.value = Environment.isExternalStorageManager()
    }
}

@Composable
fun Raiz(permitido: Boolean) {
    val ctx = LocalContext.current
    var faltando by remember { mutableStateOf<String?>(null) }
    var erro by remember { mutableStateOf<String?>(null) }

    if (!permitido) {
        TelaPermissao()
        return
    }
    LaunchedEffect(Unit) {
        if (App.banco == null) {
            val p = App.pastaSalva(ctx)
            if (p != null) {
                if (File(p, Banco.NOME_ARQUIVO).exists()) {
                    try {
                        App.abrir(ctx, File(p))
                    } catch (e: Exception) {
                        erro = "Não consegui abrir o banco: ${e.message}"
                    }
                } else faltando = p
            }
        }
    }
    if (App.banco != null) TelaPrincipal() else TelaPasta(faltando, erro)
}

@Composable
private fun Pagina(conteudo: @Composable () -> Unit) {
    Column(
        Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .safeDrawingPadding()
            .verticalScroll(rememberScrollState())
            .padding(24.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) { conteudo() }
}

@Composable
fun TelaPermissao() {
    val ctx = LocalContext.current
    Pagina {
        Spacer(Modifier.height(24.dp))
        Text("Finanças (versão experimental)", style = MaterialTheme.typography.headlineSmall, color = MaterialTheme.colorScheme.primary)
        Text(
            "Este app guarda tudo num arquivo de banco de dados (financas.db) numa pasta comum do celular, " +
                "que você pode ver, copiar e guardar. Para isso o Android pede a permissão \"Acesso a todos os arquivos\".",
            style = MaterialTheme.typography.bodyLarge
        )
        Text("Na tela que vai abrir, ligue a chave e depois volte para o app.", style = MaterialTheme.typography.bodyMedium)
        Button(
            onClick = {
                val i = Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION, Uri.parse("package:" + ctx.packageName))
                try {
                    ctx.startActivity(i)
                } catch (e: Exception) {
                    ctx.startActivity(Intent(Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION))
                }
            },
            modifier = Modifier.fillMaxWidth()
        ) { Text("Dar permissão") }
    }
}

@Composable
fun TelaPasta(faltando: String?, erro: String?) {
    val ctx = LocalContext.current
    val escolher = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocumentTree()) { uri ->
        if (uri != null) {
            val pasta = App.caminhoDaArvore(uri)
            if (pasta == null) aviso(ctx, "Não reconheci essa pasta. Tente outra.")
            else try {
                aviso(ctx, App.abrir(ctx, pasta))
            } catch (e: Exception) {
                aviso(ctx, "Não deu certo: ${e.message}")
            }
        }
    }
    Pagina {
        Spacer(Modifier.height(24.dp))
        Text("Onde guardar o banco?", style = MaterialTheme.typography.headlineSmall, color = MaterialTheme.colorScheme.primary)
        if (erro != null) Text(erro, color = CorGasto)
        if (faltando != null) {
            Text(
                "Não achei o arquivo financas.db em $faltando. Se você moveu o arquivo, escolha a pasta nova. " +
                    "Se ele foi apagado, crie um banco novo e depois use Ajustes › Restaurar um backup.",
                color = CorAviso
            )
        }
        Text(
            "O arquivo financas.db fica numa pasta comum do celular. Se a pasta escolhida já tiver um financas.db, ele é aberto; " +
                "se não tiver, um banco novo é criado com as categorias da planilha.",
            style = MaterialTheme.typography.bodyLarge
        )
        Button(
            onClick = {
                try {
                    aviso(ctx, App.abrir(ctx, App.pastaPadrao))
                } catch (e: Exception) {
                    aviso(ctx, "Não deu certo: ${e.message}")
                }
            },
            modifier = Modifier.fillMaxWidth()
        ) { Text("Usar Documentos/Finanças") }
        OutlinedButton(onClick = { escolher.launch(null) }, modifier = Modifier.fillMaxWidth()) {
            Text("Escolher outra pasta")
        }
    }
}
