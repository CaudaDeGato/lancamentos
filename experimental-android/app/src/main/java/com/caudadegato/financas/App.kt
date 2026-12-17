package com.caudadegato.financas

import android.content.Context
import android.content.SharedPreferences
import android.net.Uri
import android.os.Environment
import android.provider.DocumentsContract
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import java.io.File

/** Estado global: o banco aberto e um contador que sobe a cada mudança (as telas releem). */
object App {
    var banco by mutableStateOf<Banco?>(null)
    var versao by mutableIntStateOf(0)

    fun mudou() {
        versao++
    }

    fun prefs(ctx: Context): SharedPreferences = ctx.getSharedPreferences("app", Context.MODE_PRIVATE)

    fun pastaSalva(ctx: Context): String? = prefs(ctx).getString("pasta", null)

    val pastaPadrao: File
        get() = File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOCUMENTS), "Finanças")

    /** Abre (ou cria) o financas.db dentro da pasta e lembra a pasta. Devolve uma frase para o usuário. */
    fun abrir(ctx: Context, pasta: File): String {
        pasta.mkdirs()
        if (!pasta.isDirectory) throw IllegalStateException("Não consegui criar a pasta ${pasta.path}")
        val arquivo = File(pasta, Banco.NOME_ARQUIVO)
        val existia = arquivo.exists()
        val novo = Banco(arquivo)
        banco?.fechar()
        banco = novo
        prefs(ctx).edit().putString("pasta", pasta.path).apply()
        mudou()
        return if (existia) "Banco aberto em ${pasta.path}" else "Banco novo criado em ${pasta.path}"
    }

    /** Troca de pasta: se já houver banco lá, abre; senão copia o atual para lá. */
    fun trocarPasta(ctx: Context, pasta: File): String {
        val atual = banco
        val destino = File(pasta, Banco.NOME_ARQUIVO)
        if (atual != null && atual.arquivo.parentFile?.canonicalPath == pasta.canonicalPath) return "Essa já é a pasta do banco."
        if (destino.exists()) return abrir(ctx, pasta).let { "Abri o banco que já estava nessa pasta. $it" }
        pasta.mkdirs()
        atual?.db?.execSQL("VACUUM INTO '" + destino.path.replace("'", "''") + "'")
        abrir(ctx, pasta)
        return "Banco copiado para ${pasta.path}. O arquivo antigo continua na pasta anterior."
    }

    /** Converte a pasta escolhida no seletor do Android em caminho de arquivo. */
    fun caminhoDaArvore(uri: Uri): File? {
        val id = try {
            DocumentsContract.getTreeDocumentId(uri)
        } catch (e: Exception) {
            return null
        }
        if (id.startsWith("raw:")) return File(id.removePrefix("raw:"))
        val partes = id.split(":", limit = 2)
        val volume = partes[0]
        val relativo = partes.getOrElse(1) { "" }
        val raiz = if (volume.equals("primary", ignoreCase = true)) Environment.getExternalStorageDirectory().path
        else if (volume.equals("home", ignoreCase = true)) Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOCUMENTS).path
        else "/storage/$volume"
        return if (relativo.isEmpty()) File(raiz) else File(raiz, relativo)
    }
}
