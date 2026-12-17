@file:OptIn(ExperimentalTextApi::class)

package com.caudadegato.financas

import android.content.Context
import android.widget.Toast
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.text.ExperimentalTextApi
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import java.math.BigDecimal
import java.math.RoundingMode
import java.text.NumberFormat
import java.time.format.DateTimeFormatter
import java.util.Locale

// Cores do manual de design da planilha (identidade verde e cores dos tipos).
val Verde = Color(0xFF156B54)
val VerdeEscuro = Color(0xFF084228)
val CorGasto = Color(0xFFE5484D)
val CorGanho = Color(0xFF12B76A)
val CorInvest = Color(0xFF7B1E57)
val CorAviso = Color(0xFFB54708)

// Cor de cada mês (a mesma das abas da planilha).
val TEMA_MES = listOf(
    "#084228", "#7E3AB5", "#926900", "#2A52A0", "#D32F2F", "#0F766E",
    "#A3268A", "#587E18", "#4338A0", "#C55408", "#0369A1", "#C2185B"
)
val MESES = listOf(
    "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
    "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"
)

// Cores que podem ser escolhidas nos cadastros.
val PALETA = listOf(
    "#FF6B1A", "#1E88E5", "#8E44EC", "#E91E63", "#F5B400", "#00BFA5", "#1A2A80", "#A0522D",
    "#8DC21F", "#78909C", "#00897B", "#B58500", "#3F51B5", "#7B1E57", "#0B4F3C", "#1E8A69",
    "#6CC2A1", "#45A685", "#156B54", "#D32F2F", "#C55408", "#0369A1", "#5C6B62", "#C2185B"
)

val LOCAL = Locale("pt", "BR")
val FmtData: DateTimeFormatter = DateTimeFormatter.ofPattern("dd/MM/yyyy")
val FmtDiaMes: DateTimeFormatter = DateTimeFormatter.ofPattern("dd/MM")

fun cor(hex: String?): Color = try {
    Color(android.graphics.Color.parseColor(hex ?: "#78909C"))
} catch (e: Exception) {
    Color(0xFF78909C)
}

fun corTipo(tipo: String): Color = when (tipo) {
    "gasto" -> CorGasto
    "ganho" -> CorGanho
    else -> CorInvest
}

fun nomeTipo(tipo: String): String = when (tipo) {
    "gasto" -> "Gasto"
    "ganho" -> "Ganho"
    else -> "Investimento"
}

/** Cor de texto legível: no escuro, cores muito fechadas clareiam. */
@Composable
fun legivel(c: Color): Color =
    if (isSystemInDarkTheme() && c.luminance() < 0.25f) lerp(c, Color.White, 0.5f) else c

object Dinheiro {
    private val fmt: NumberFormat = NumberFormat.getCurrencyInstance(LOCAL)

    fun txt(centavos: Long): String = fmt.format(centavos / 100.0).replace('\u00A0', ' ')

    fun editavel(centavos: Long): String = String.format(LOCAL, "%.2f", centavos / 100.0)

    /** Lê "12,50", "12.50", "1.234,56" ou "R$ 12" e devolve centavos. */
    fun ler(texto: String): Long? {
        var s = texto.replace("R$", "").replace(" ", "").trim()
        if (s.isEmpty()) return null
        s = if (s.contains(',')) s.replace(".", "").replace(',', '.') else s
        return try {
            BigDecimal(s).setScale(2, RoundingMode.HALF_UP).movePointRight(2).longValueExact()
        } catch (e: Exception) {
            null
        }
    }
}

fun pct(d: Double): String = String.format(LOCAL, "%.1f%%", d * 100)

fun aviso(ctx: Context, msg: String) = Toast.makeText(ctx, msg, Toast.LENGTH_LONG).show()

private fun montserrat(peso: Int) = Font(
    R.font.montserrat,
    weight = FontWeight(peso),
    variationSettings = FontVariation.Settings(FontVariation.weight(peso))
)

val Montserrat = FontFamily(montserrat(600), montserrat(700))

private val tipografia = Typography().let { t ->
    t.copy(
        headlineSmall = t.headlineSmall.copy(fontFamily = Montserrat, fontWeight = FontWeight.Bold),
        titleLarge = t.titleLarge.copy(fontFamily = Montserrat, fontWeight = FontWeight.Bold, fontSize = 20.sp),
        titleMedium = t.titleMedium.copy(fontFamily = Montserrat, fontWeight = FontWeight.Bold),
        titleSmall = t.titleSmall.copy(fontFamily = Montserrat, fontWeight = FontWeight.SemiBold),
        labelLarge = t.labelLarge.copy(fontWeight = FontWeight.Bold)
    )
}

@Composable
fun Tema(conteudo: @Composable () -> Unit) {
    val esquema = if (isSystemInDarkTheme()) darkColorScheme(
        primary = Color(0xFF6CC2A1),
        onPrimary = Color(0xFF062E1C),
        secondary = Color(0xFF9CC5B5),
        background = Color(0xFF0F1412),
        surface = Color(0xFF161C19),
        surfaceVariant = Color(0xFF222A26),
        surfaceContainer = Color(0xFF1B221F),
        surfaceContainerHigh = Color(0xFF222A26)
    ) else lightColorScheme(
        primary = Verde,
        onPrimary = Color.White,
        secondary = VerdeEscuro,
        background = Color(0xFFF3F6F4),
        surface = Color.White,
        surfaceVariant = Color(0xFFE6ECEA),
        surfaceContainer = Color(0xFFEAEFEA),
        surfaceContainerHigh = Color(0xFFE6ECEA)
    )
    MaterialTheme(colorScheme = esquema, typography = tipografia, content = conteudo)
}

/** Etiqueta colorida tocável (fundo claro da cor; cheia quando escolhida). */
@Composable
fun Etiqueta(texto: String, c: Color, escolhida: Boolean, aoTocar: () -> Unit) {
    val tinta = legivel(c)
    Surface(
        onClick = aoTocar,
        shape = RoundedCornerShape(16.dp),
        color = if (escolhida) c else c.copy(alpha = 0.14f)
    ) {
        Text(
            texto,
            color = if (escolhida) Color.White else tinta,
            fontWeight = FontWeight.Bold,
            fontSize = 14.sp,
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 7.dp)
        )
    }
}

val EstiloValor = TextStyle(fontWeight = FontWeight.Bold, fontSize = 22.sp)
