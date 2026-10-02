migrate(
  (app) => {
    // Corrective sync migration to immediately insert or update the "Airó" client in clients_revenue
    // and recalculate metrics
    const clientsCol = app.findCollectionByNameOrId('clients_revenue')

    let rec
    try {
      rec = app.findFirstRecordByData('clients_revenue', 'client', 'Airó')
    } catch (_) {
      try {
        rec = app.findFirstRecordByData('clients_revenue', 'client', 'Aerooh')
      } catch (_) {
        rec = new Record(clientsCol)
      }
    }

    rec.set('client', 'Airó')
    rec.set('scope', 'Social Media/ Tráfego / Inbound / Site e e-commerce')
    rec.set('revenue', 11000)
    rec.set('hours_month', 0)
    rec.set('allocated_cost', 0)
    rec.set('margin_amount', 11000)
    rec.set('margin_pct', 100)
    rec.set('status', 'Ativo')
    rec.set('order_index', 8)
    app.save(rec)

    // Recalculate metrics
    try {
      const allClients = app.findRecordsByFilter('clients_revenue', '', '', 200, 0)
      let calcRev = 0
      let activeCount = 0
      for (let i = 0; i < allClients.length; i++) {
        const c = allClients[i]
        if (c.getString('status') === 'Ativo') {
          calcRev += c.getFloat('revenue') || 0
          activeCount++
        }
      }

      const allTeam = app.findRecordsByFilter('team_occupation', '', '', 200, 0)
      let calcSalary = 0
      let calcCap = 0
      let calcAlloc = 0
      for (let i = 0; i < allTeam.length; i++) {
        const t = allTeam[i]
        calcSalary += t.getFloat('salary') || 0
        calcCap += t.getFloat('capacity_hours') || 0
        calcAlloc += t.getFloat('allocated_hours') || 0
      }

      const metricsCol = app.findCollectionByNameOrId('dashboard_metrics')
      const existingM = app.findRecordsByFilter('dashboard_metrics', '', '', 1, 0)
      const mRec = existingM && existingM.length > 0 ? existingM[0] : new Record(metricsCol)

      const totalCost = calcSalary + 6125 // 40525
      const ebitdaMargin = calcRev - totalCost // 85200 - 40525 = 44675
      const netMarginVal = Math.round(ebitdaMargin - calcRev * 0.1633) // 30762
      const occPct = calcCap > 0 ? (calcAlloc / calcCap) * 100 : 65.2

      mRec.set('monthly_revenue', calcRev)
      mRec.set('total_cost', totalCost)
      mRec.set('ebitda_margin', ebitdaMargin)
      mRec.set('net_margin_value', netMarginVal)
      mRec.set('net_margin_pct', calcRev > 0 ? (netMarginVal / calcRev) * 100 : 36.1)
      mRec.set('active_contracts_count', activeCount)
      mRec.set('period_label', 'Setembro 2026')
      mRec.set('synced_at', new Date().toISOString())
      app.save(mRec)
    } catch (mErr) {
      console.log('Error updating metrics in migration 0011:', mErr)
    }
  },
  (app) => {
    // down migration
  },
)
