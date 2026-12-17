package com.caudadegato.financas

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Environment
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import java.io.File
import java.time.LocalDateTime
import java.time.format.DateTimeFormatter
import java.util.concurrent.TimeUnit

object Backup {
    private const val SEMANA = 7L * 24 * 60 * 60 * 1000

    val pasta: File
        get() = File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "Finanças backups")

    /** Cópia datada e consistente do banco (VACUUM INTO), em Downloads/Finanças backups. */
    fun fazer(ctx: Context, prefixo: String = "financas", contaComoBackup: Boolean = true): File {
        val b = App.banco ?: throw IllegalStateException("Banco fechado")
        pasta.mkdirs()
        val nome = prefixo + "-" + LocalDateTime.now().format(DateTimeFormatter.ofPattern("yyyy-MM-dd-HHmmss")) + ".db"
        val f = File(pasta, nome)
        b.db.execSQL("VACUUM INTO '" + f.path.replace("'", "''") + "'")
        if (contaComoBackup) App.prefs(ctx).edit().putLong("ultimoBackup", System.currentTimeMillis()).apply()
        return f
    }

    fun compartilhar(ctx: Context, f: File) {
        val uri = FileProvider.getUriForFile(ctx, ctx.packageName + ".arquivos", f)
        val envio = Intent(Intent.ACTION_SEND)
            .setType("application/octet-stream")
            .putExtra(Intent.EXTRA_STREAM, uri)
            .putExtra(Intent.EXTRA_SUBJECT, f.name)
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        ctx.startActivity(Intent.createChooser(envio, "Enviar backup"))
    }

    /** Troca o banco atual pelo arquivo escolhido. Antes guarda uma cópia de segurança do atual. */
    fun restaurar(ctx: Context, uri: Uri): String {
        val atual = App.banco ?: throw IllegalStateException("Banco fechado")
        val temp = File(ctx.cacheDir, "restaurar.db")
        temp.delete()
        ctx.contentResolver.openInputStream(uri).use { entrada ->
            if (entrada == null) throw IllegalStateException("Não consegui ler o arquivo")
            temp.outputStream().use { entrada.copyTo(it) }
        }
        if (!Banco.valido(temp)) {
            temp.delete()
            throw IllegalStateException("Esse arquivo não é um backup deste app.")
        }
        val seguranca = fazer(ctx, "antes-de-restaurar", contaComoBackup = false)
        val arquivo = atual.arquivo
        val pasta = arquivo.parentFile ?: throw IllegalStateException("Pasta do banco sumiu")
        atual.fechar()
        App.banco = null
        File(arquivo.path + "-journal").delete()
        temp.inputStream().use { e -> arquivo.outputStream().use { e.copyTo(it) } }
        temp.delete()
        App.abrir(ctx, pasta)
        return "Backup restaurado. O banco anterior ficou salvo em ${seguranca.name}."
    }

    fun ultimo(ctx: Context): Long = App.prefs(ctx).getLong("ultimoBackup", 0)

    /** Dias desde o último backup (ou desde o primeiro uso, se nunca fez). */
    fun diasSem(ctx: Context): Long {
        val p = App.prefs(ctx)
        val ref = maxOf(p.getLong("ultimoBackup", 0), p.getLong("primeiroUso", System.currentTimeMillis()))
        return (System.currentTimeMillis() - ref) / (24L * 60 * 60 * 1000)
    }

    fun agendarLembrete(ctx: Context) {
        val p = App.prefs(ctx)
        if (!p.contains("primeiroUso")) p.edit().putLong("primeiroUso", System.currentTimeMillis()).apply()
        val pedido = PeriodicWorkRequestBuilder<LembreteWorker>(1, TimeUnit.DAYS).build()
        WorkManager.getInstance(ctx).enqueueUniquePeriodicWork("lembrete-backup", ExistingPeriodicWorkPolicy.KEEP, pedido)
    }

    fun avisarSePreciso(ctx: Context) {
        val p = App.prefs(ctx)
        if (!p.getBoolean("lembrete", true)) return
        val agora = System.currentTimeMillis()
        if (diasSem(ctx) < 7 || agora - p.getLong("ultimoAviso", 0) < SEMANA) return
        if (ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return
        val gerente = ctx.getSystemService(NotificationManager::class.java)
        gerente.createNotificationChannel(
            NotificationChannel("backup", "Lembrete de backup", NotificationManager.IMPORTANCE_DEFAULT)
        )
        val abrir = PendingIntent.getActivity(
            ctx, 0, Intent(ctx, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )
        val n = NotificationCompat.Builder(ctx, "backup")
            .setSmallIcon(R.drawable.ic_notificacao)
            .setContentTitle("Hora do backup semanal")
            .setContentText("Abra o app e toque em Fazer backup agora.")
            .setContentIntent(abrir)
            .setAutoCancel(true)
            .build()
        NotificationManagerCompat.from(ctx).notify(1, n)
        p.edit().putLong("ultimoAviso", agora).apply()
    }
}

class LembreteWorker(ctx: Context, params: WorkerParameters) : Worker(ctx, params) {
    override fun doWork(): Result {
        Backup.avisarSePreciso(applicationContext)
        return Result.success()
    }
}
