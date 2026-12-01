// Custo operacional oficial (decisão do usuário, nov/2026):
//   - FOLHA: aba "Equipe & Custo-Hora", célula E19 (hoje R$ 53.800)
//   - CUSTO FIXO: aba "Equipe & Custo-Hora", célula E23 (hoje R$ 4.000) —
//     contado UMA vez só (não existe mais taxa de overhead)
//   - CUSTO OPERACIONAL TOTAL: aba "Dashboard Executivo", célula C5
//     (hoje R$ 57.800) = E19 + E23 já pronto na planilha
// O custo total da agência NUNCA é a soma dos custos dos clientes nem o
// "Alocação Time" K40 — esses valores são só o custo das horas alocadas.
// Este hook popula dashboard_metrics com esses três valores (e recalcula o
// EBITDA = faturamento − custo total oficial). Idempotente: no-op se os
// valores já estiverem corretos.
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('dashboard_metrics')
    const added = []
    for (const f of ['payroll_cost', 'fixed_cost']) {
      if (!col.fields.getByName(f)) {
        col.fields.add(new NumberField({ name: f }))
        added.push(f)
      }
    }
    if (added.length > 0) app.save(col)

    // Garante que o registro atual já reflita os valores oficiais da planilha
    // (o sync horário reconfirma; aqui é só para o painel não mostrar valor
    // velho até a primeira sync pós-deploy).
    try {
      const records = app.findRecordsByFilter('dashboard_metrics', '', '-created', 1, 0)
      if (records && records.length > 0) {
        const m = records[0]
        const revenue = m.getFloat('monthly_revenue') || 0
        if (
          Math.round(m.getFloat('total_cost')) !== 57800 ||
          Math.round(m.getFloat('payroll_cost')) !== 53800 ||
          Math.round(m.getFloat('fixed_cost')) !== 4000
        ) {
          m.set('total_cost', 57800)
          m.set('payroll_cost', 53800)
          m.set('fixed_cost', 4000)
          if (revenue > 0) {
            m.set('ebitda_margin', Math.round((revenue - 57800) * 100) / 100)
          }
          m.set('synced_at', new Date().toISOString())
          app.save(m)
        }
      }
    } catch (err) {
      console.log('[0018] Ajuste dos valores de custo:', err)
    }
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('dashboard_metrics')
      for (const f of ['payroll_cost', 'fixed_cost']) {
        if (col.fields.getByName(f)) col.fields.removeByName(f)
      }
      app.save(col)
    } catch (_) {}
  },
)
