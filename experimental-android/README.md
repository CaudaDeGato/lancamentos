# Finanças: versão alternativa e experimental

App Android nativo (Kotlin + Jetpack Compose) com banco **SQLite** guardado numa pasta comum do celular
(padrão `Documentos/Finanças/financas.db`). Totalmente separado da planilha e do app de lançamentos (PWA)
deste repositório: nada é lido nem gravado neles.

- **Baixar o APK:** https://github.com/CaudaDeGato/lancamentos/releases/latest/download/financas-experimental.apk
- O GitHub Actions (`.github/workflows/app-experimental.yml`) compila e publica um APK novo a cada mudança nesta pasta.
- Backups: `Downloads/Finanças backups/financas-AAAA-MM-DD-HHMMSS.db` (cópia via `VACUUM INTO`).

## Banco (`financas.db`)
| Tabela | Colunas principais |
|---|---|
| `lancamentos` | tipo (gasto, ganho, investimento), data, descricao, valor_centavos, categoria_id, subcategoria_id, forma_id, parcela, de, caixinha_id, movimento (Depósito/Resgate), observacao |
| `categorias` | tipo (gasto/ganho), nome, cor, ordem, ativa |
| `subcategorias` | categoria_id, nome, ordem, ativa |
| `formas`, `caixinhas` | nome, cor, ordem, ativa |

Indicadores do mês: recebido, gasto, sobra (recebido − gasto − investido líquido), taxa de poupança
(investido líquido ÷ recebido) e gráfico de gastos por categoria.
