/// <reference path="../pb_data/types.d.ts" />
// 0017_import_side3_internal.js
//
// Importa (uma vez) o cliente INTERNO "Side3 Studio" na coleção
// clients_revenue, a partir dos valores oficiais da planilha (linha 16,
// antes de "TOTAL CONTRATOS"): faturamento R$0, 33h, custo R$1.464,16,
// margem -R$1.464,16 (0%).
//
// Idempotente: cria o registro só se ele ainda não existir; a sincronização
// horária (daily_sheet_sync.js), que agora lê os clientes dinamicamente até
// a linha "TOTAL CONTRATOS", passa a mantê-lo atualizado a cada ciclo.
migrate(
  (app) => {
    const existing = app.findRecordsByFilter('clients_revenue', 'client = "Side3 Studio"', '', 1, 0)
    if (existing && existing.length > 0) {
      console.log('[0017_import_side3] Side3 Studio já existe, nada a fazer')
      return
    }

    const col = app.findCollectionByNameOrId('clients_revenue')
    const rec = new Record(col)
    rec.set('client', 'Side3 Studio')
    rec.set('scope', 'Operação interna (sem contrato) – custo das horas do time alocadas na Side3')
    rec.set('revenue', 0)
    rec.set('hours_month', 33)
    rec.set('allocated_cost', 1464.16)
    rec.set('margin_amount', -1464.16)
    rec.set('margin_pct', 0)
    rec.set('status', 'Interno')
    rec.set('order_index', 11)
    rec.set('extra_fields', {})
    app.save(rec)
    console.log('[0017_import_side3] Side3 Studio importado como cliente interno')
  },
  (app) => {
    // Down: remove o registro interno (a planilha é a fonte da verdade)
    try {
      const recs = app.findRecordsByFilter('clients_revenue', 'client = "Side3 Studio"', '', 1, 0)
      for (const r of recs) app.delete(r)
    } catch (_) {}
  },
)
