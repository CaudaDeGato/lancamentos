package com.caudadegato.financas

import android.content.ContentValues
import android.database.Cursor
import android.database.sqlite.SQLiteDatabase
import java.io.File
import java.time.LocalDate
import java.time.YearMonth

data class Categoria(val id: Long, val tipo: String, val nome: String, val cor: String, val ativa: Boolean)
data class Sub(val id: Long, val categoriaId: Long, val nome: String, val ativa: Boolean)
data class Item(val id: Long, val nome: String, val cor: String, val ativa: Boolean)

data class Lanc(
    val id: Long = 0,
    val tipo: String,
    val data: LocalDate,
    val descricao: String,
    val valor: Long,
    val categoriaId: Long? = null,
    val subId: Long? = null,
    val formaId: Long? = null,
    val parcela: Int? = null,
    val de: Int? = null,
    val caixinhaId: Long? = null,
    val movimento: String? = null,
    val obs: String? = null,
    // Só para mostrar na lista
    val detalhe: String = "",
    val cor: String = "#78909C"
)

data class Resumo(val recebido: Long, val gasto: Long, val depositado: Long, val resgatado: Long) {
    val investidoLiquido get() = depositado - resgatado
    val sobra get() = recebido - gasto - investidoLiquido
    val taxa: Double? get() = if (recebido > 0) investidoLiquido.toDouble() / recebido else null
}

data class Fatia(val nome: String, val cor: String, val valor: Long)

/**
 * O banco é um arquivo SQLite comum (financas.db) numa pasta do celular escolhida pelo usuário.
 * Sem WAL: tudo fica num arquivo só, fácil de copiar.
 */
class Banco(val arquivo: File) {
    val db: SQLiteDatabase = SQLiteDatabase.openDatabase(
        arquivo,
        SQLiteDatabase.OpenParams.Builder()
            .addOpenFlags(SQLiteDatabase.CREATE_IF_NECESSARY)
            .setJournalMode("DELETE")
            .setSynchronousMode("FULL")
            .build()
    )

    init {
        db.execSQL("PRAGMA foreign_keys=ON")
        migrar()
    }

    fun fechar() = db.close()

    private fun migrar() {
        if (db.version >= VERSAO) return
        db.beginTransaction()
        try {
            if (db.version < 1) criar()
            db.version = VERSAO
            db.setTransactionSuccessful()
        } finally {
            db.endTransaction()
        }
    }

    private fun criar() {
        db.execSQL(
            """CREATE TABLE categorias(id INTEGER PRIMARY KEY, tipo TEXT NOT NULL CHECK(tipo IN('gasto','ganho')),
               nome TEXT NOT NULL, cor TEXT NOT NULL, ordem INTEGER NOT NULL DEFAULT 0, ativa INTEGER NOT NULL DEFAULT 1)"""
        )
        db.execSQL(
            """CREATE TABLE subcategorias(id INTEGER PRIMARY KEY, categoria_id INTEGER NOT NULL REFERENCES categorias(id),
               nome TEXT NOT NULL, ordem INTEGER NOT NULL DEFAULT 0, ativa INTEGER NOT NULL DEFAULT 1)"""
        )
        db.execSQL(
            """CREATE TABLE formas(id INTEGER PRIMARY KEY, nome TEXT NOT NULL, cor TEXT NOT NULL,
               ordem INTEGER NOT NULL DEFAULT 0, ativa INTEGER NOT NULL DEFAULT 1)"""
        )
        db.execSQL(
            """CREATE TABLE caixinhas(id INTEGER PRIMARY KEY, nome TEXT NOT NULL, cor TEXT NOT NULL,
               ordem INTEGER NOT NULL DEFAULT 0, ativa INTEGER NOT NULL DEFAULT 1)"""
        )
        db.execSQL(
            """CREATE TABLE lancamentos(id INTEGER PRIMARY KEY,
               tipo TEXT NOT NULL CHECK(tipo IN('gasto','ganho','investimento')),
               data TEXT NOT NULL, descricao TEXT NOT NULL, valor_centavos INTEGER NOT NULL,
               categoria_id INTEGER REFERENCES categorias(id), subcategoria_id INTEGER REFERENCES subcategorias(id),
               forma_id INTEGER REFERENCES formas(id), parcela INTEGER, de INTEGER,
               caixinha_id INTEGER REFERENCES caixinhas(id), movimento TEXT CHECK(movimento IN('Depósito','Resgate')),
               observacao TEXT, criado_em TEXT NOT NULL DEFAULT (datetime('now','localtime')))"""
        )
        db.execSQL("CREATE INDEX lancamentos_data ON lancamentos(data)")

        // Cadastros iniciais, iguais aos da planilha (podem ser editados no app).
        var ordem = 0
        GASTOS.forEach { (nome, cor, subs) ->
            val id = inserirCategoria("gasto", nome, cor, ordem++)
            subs.forEachIndexed { i, s -> inserirSub(id, s, i) }
        }
        ordem = 0
        GANHOS.forEach { (nome, cor) -> inserirCategoria("ganho", nome, cor, ordem++) }
        FORMAS.forEachIndexed { i, (nome, cor) -> inserirItem("formas", nome, cor, i) }
        CAIXINHAS.forEachIndexed { i, (nome, cor) -> inserirItem("caixinhas", nome, cor, i) }
    }

    // ---------- Cadastros ----------

    fun inserirCategoria(tipo: String, nome: String, cor: String, ordem: Int = proximaOrdem("categorias")): Long =
        db.insertOrThrow("categorias", null, ContentValues().apply {
            put("tipo", tipo); put("nome", nome); put("cor", cor); put("ordem", ordem)
        })

    fun inserirSub(categoriaId: Long, nome: String, ordem: Int = proximaOrdem("subcategorias")): Long =
        db.insertOrThrow("subcategorias", null, ContentValues().apply {
            put("categoria_id", categoriaId); put("nome", nome); put("ordem", ordem)
        })

    fun inserirItem(tabela: String, nome: String, cor: String, ordem: Int = proximaOrdem(tabela)): Long =
        db.insertOrThrow(tabela, null, ContentValues().apply {
            put("nome", nome); put("cor", cor); put("ordem", ordem)
        })

    private fun proximaOrdem(tabela: String): Int =
        db.rawQuery("SELECT COALESCE(MAX(ordem),0)+1 FROM $tabela", null).use { it.moveToFirst(); it.getInt(0) }

    /** Atualiza nome, cor (se houver) e se está ativa, em categorias, formas, caixinhas ou subcategorias. */
    fun atualizar(tabela: String, id: Long, nome: String, cor: String?, ativa: Boolean) {
        db.update(tabela, ContentValues().apply {
            put("nome", nome); if (cor != null) put("cor", cor); put("ativa", if (ativa) 1 else 0)
        }, "id=?", arrayOf(id.toString()))
    }

    /** Quantos lançamentos usam este cadastro (se for 0 pode apagar). */
    fun usos(tabela: String, id: Long): Int {
        val coluna = when (tabela) {
            "categorias" -> "categoria_id"
            "subcategorias" -> "subcategoria_id"
            "formas" -> "forma_id"
            else -> "caixinha_id"
        }
        return db.rawQuery("SELECT COUNT(*) FROM lancamentos WHERE $coluna=?", arrayOf(id.toString()))
            .use { it.moveToFirst(); it.getInt(0) }
    }

    fun apagarCadastro(tabela: String, id: Long) {
        db.beginTransaction()
        try {
            if (tabela == "categorias") db.delete("subcategorias", "categoria_id=?", arrayOf(id.toString()))
            db.delete(tabela, "id=?", arrayOf(id.toString()))
            db.setTransactionSuccessful()
        } finally {
            db.endTransaction()
        }
    }

    fun categorias(tipo: String, todas: Boolean = false): List<Categoria> =
        db.rawQuery(
            "SELECT id,tipo,nome,cor,ativa FROM categorias WHERE tipo=? ${if (todas) "" else "AND ativa=1"} ORDER BY ordem,id",
            arrayOf(tipo)
        ).use { c -> lista(c) { Categoria(it.getLong(0), it.getString(1), it.getString(2), it.getString(3), it.getInt(4) == 1) } }

    fun subcategorias(todas: Boolean = false): List<Sub> =
        db.rawQuery(
            "SELECT id,categoria_id,nome,ativa FROM subcategorias ${if (todas) "" else "WHERE ativa=1"} ORDER BY ordem,id",
            null
        ).use { c -> lista(c) { Sub(it.getLong(0), it.getLong(1), it.getString(2), it.getInt(3) == 1) } }

    fun itens(tabela: String, todas: Boolean = false): List<Item> =
        db.rawQuery(
            "SELECT id,nome,cor,ativa FROM $tabela ${if (todas) "" else "WHERE ativa=1"} ORDER BY ordem,id",
            null
        ).use { c -> lista(c) { Item(it.getLong(0), it.getString(1), it.getString(2), it.getInt(3) == 1) } }

    // ---------- Lançamentos ----------

    fun salvar(l: Lanc): Long {
        val v = ContentValues().apply {
            put("tipo", l.tipo)
            put("data", l.data.toString())
            put("descricao", l.descricao)
            put("valor_centavos", l.valor)
            put("categoria_id", l.categoriaId)
            put("subcategoria_id", l.subId)
            put("forma_id", l.formaId)
            put("parcela", l.parcela)
            put("de", l.de)
            put("caixinha_id", l.caixinhaId)
            put("movimento", l.movimento)
            put("observacao", l.obs)
        }
        return if (l.id == 0L) db.insertOrThrow("lancamentos", null, v)
        else {
            db.update("lancamentos", v, "id=?", arrayOf(l.id.toString())); l.id
        }
    }

    fun apagar(id: Long) {
        db.delete("lancamentos", "id=?", arrayOf(id.toString()))
    }

    private fun faixa(mes: YearMonth) = arrayOf(mes.atDay(1).toString(), mes.plusMonths(1).atDay(1).toString())

    fun lancamentos(mes: YearMonth): List<Lanc> =
        db.rawQuery(
            """SELECT l.id,l.tipo,l.data,l.descricao,l.valor_centavos,l.categoria_id,l.subcategoria_id,l.forma_id,
                      l.parcela,l.de,l.caixinha_id,l.movimento,l.observacao,
                      c.nome,c.cor,s.nome,f.nome,x.nome,x.cor
               FROM lancamentos l
               LEFT JOIN categorias c ON c.id=l.categoria_id
               LEFT JOIN subcategorias s ON s.id=l.subcategoria_id
               LEFT JOIN formas f ON f.id=l.forma_id
               LEFT JOIN caixinhas x ON x.id=l.caixinha_id
               WHERE l.data>=? AND l.data<? ORDER BY l.data DESC, l.id DESC""",
            faixa(mes)
        ).use { c ->
            lista(c) {
                val tipo = it.getString(1)
                val partes = when (tipo) {
                    "gasto" -> listOfNotNull(texto(it, 15), texto(it, 16))
                    "ganho" -> listOfNotNull(texto(it, 13))
                    else -> listOfNotNull(texto(it, 11), texto(it, 17))
                }
                Lanc(
                    id = it.getLong(0), tipo = tipo, data = LocalDate.parse(it.getString(2)),
                    descricao = it.getString(3), valor = it.getLong(4),
                    categoriaId = longo(it, 5), subId = longo(it, 6), formaId = longo(it, 7),
                    parcela = longo(it, 8)?.toInt(), de = longo(it, 9)?.toInt(), caixinhaId = longo(it, 10),
                    movimento = texto(it, 11), obs = texto(it, 12),
                    detalhe = partes.joinToString(" · "),
                    cor = (if (tipo == "investimento") texto(it, 18) else texto(it, 14)) ?: "#78909C"
                )
            }
        }

    fun resumo(mes: YearMonth): Resumo =
        db.rawQuery(
            """SELECT COALESCE(SUM(CASE WHEN tipo='ganho' THEN valor_centavos END),0),
                      COALESCE(SUM(CASE WHEN tipo='gasto' THEN valor_centavos END),0),
                      COALESCE(SUM(CASE WHEN tipo='investimento' AND movimento='Depósito' THEN valor_centavos END),0),
                      COALESCE(SUM(CASE WHEN tipo='investimento' AND movimento='Resgate' THEN valor_centavos END),0)
               FROM lancamentos WHERE data>=? AND data<?""",
            faixa(mes)
        ).use { it.moveToFirst(); Resumo(it.getLong(0), it.getLong(1), it.getLong(2), it.getLong(3)) }

    fun gastoPorCategoria(mes: YearMonth): List<Fatia> =
        db.rawQuery(
            """SELECT c.nome,c.cor,SUM(l.valor_centavos) FROM lancamentos l JOIN categorias c ON c.id=l.categoria_id
               WHERE l.tipo='gasto' AND l.data>=? AND l.data<? GROUP BY c.id ORDER BY 3 DESC""",
            faixa(mes)
        ).use { c -> lista(c) { Fatia(it.getString(0), it.getString(1), it.getLong(2)) } }

    fun contarLancamentos(): Int =
        db.rawQuery("SELECT COUNT(*) FROM lancamentos", null).use { it.moveToFirst(); it.getInt(0) }

    private fun <T> lista(c: Cursor, f: (Cursor) -> T): List<T> {
        val out = ArrayList<T>()
        while (c.moveToNext()) out.add(f(c))
        return out
    }

    private fun texto(c: Cursor, i: Int): String? = if (c.isNull(i)) null else c.getString(i)
    private fun longo(c: Cursor, i: Int): Long? = if (c.isNull(i)) null else c.getLong(i)

    companion object {
        const val VERSAO = 1
        const val NOME_ARQUIVO = "financas.db"

        val GASTOS = listOf(
            Triple("Alimentação", "#FF6B1A", listOf("Supermercado", "Restaurante", "Delivery", "Outros (alimentação)")),
            Triple("Transporte", "#1E88E5", listOf("App de corrida", "Ônibus", "Outros (transporte)")),
            Triple("Casa e contas", "#8E44EC", listOf("Água", "Energia", "Internet", "Telefonia", "Móvel", "Eletrodoméstico", "Outros (casa)")),
            Triple("Entretenimento", "#E91E63", listOf("Streaming", "Clube de membros", "Jogo", "Outros (entretenimento)")),
            Triple("Moda e beleza", "#F5B400", listOf("Roupa", "Acessório", "Perfumaria", "Outros (moda e beleza)")),
            Triple("Saúde", "#00BFA5", listOf("Farmácia", "Consultas", "Exames", "Plano de saúde", "Academia", "Outros (saúde)")),
            Triple("Educação", "#1A2A80", listOf("Mensalidades", "Cursos", "Livros", "Material escolar", "Outros (educação)")),
            Triple("Presentes/doações", "#A0522D", listOf("Presentes", "Doações", "Outros (presentes/doações)")),
            Triple("Viagem", "#8DC21F", listOf("Passagens", "Hospedagem", "Passeios", "Outros (viagem)")),
            Triple("Outros tipos de gastos", "#78909C", listOf("Empréstimos a 3º", "Não categorizado"))
        )
        val GANHOS = listOf(
            "Salário" to "#00897B", "Benefícios" to "#B58500", "Renda extra" to "#1E88E5", "Rendimentos" to "#7B1E57",
            "Reembolso" to "#3F51B5", "Presentes recebidos" to "#A0522D", "Outros" to "#78909C"
        )
        val FORMAS = listOf(
            "Pix" to "#0B4F3C", "Crédito" to "#1E8A69", "Débito" to "#6CC2A1",
            "Transf Bancária" to "#B9E3D2", "Dinheiro" to "#45A685"
        )
        val CAIXINHAS = listOf("Reserva de emergência" to "#156B54", "Turbo" to "#7B1E57")

        /** Confere se um arquivo é um banco deste app (para restaurar). */
        fun valido(f: File): Boolean = try {
            SQLiteDatabase.openDatabase(f.path, null, SQLiteDatabase.OPEN_READONLY).use { d ->
                d.rawQuery("SELECT COUNT(*) FROM lancamentos", null).use { it.moveToFirst() }
            }
        } catch (e: Exception) {
            false
        }
    }
}
