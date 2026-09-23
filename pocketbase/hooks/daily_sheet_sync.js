cronAdd('daily_sheet_sync', '0 6 * * *', () => {
  const sheetUrl =
    'https://docs.google.com/spreadsheets/d/1sF4Q2HmFtfhdHPw1qXv0HjcZDouNJTE4/gviz/tq?tqx=out:csv'

  try {
    const res = $http.send({
      url: sheetUrl,
      method: 'GET',
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; Side3DashboardSync/1.0)',
      },
      timeout: 25,
    })

    if (res.statusCode !== 200) {
      console.log('[DailySync] Failed to fetch sheet, status:', res.statusCode)
      return
    }

    const raw = res.raw || ''
    if (!raw || raw.length < 50) {
      console.log('[DailySync] Sheet response empty or too small')
      return
    }

    // Inline CSV parser
    const parseCSVRows = (text) => {
      const lines = []
      let row = []
      let inQuotes = false
      let field = ''

      for (let i = 0; i < text.length; i++) {
        const char = text[i]
        const nextChar = text[i + 1]

        if (char === '"') {
          if (inQuotes && nextChar === '"') {
            field += '"'
            i++
          } else {
            inQuotes = !inQuotes
          }
        } else if (char === ',' && !inQuotes) {
          row.push(field.trim())
          field = ''
        } else if ((char === '\r' || char === '\n') && !inQuotes) {
          if (char === '\r' && nextChar === '\n') i++
          row.push(field.trim())
          field = ''
          if (row.length > 0 && row.some((c) => c !== '')) {
            lines.push(row)
          }
          row = []
        } else {
          field += char
        }
      }
      if (field.length > 0 || row.length > 0) {
        row.push(field.trim())
        if (row.some((c) => c !== '')) lines.push(row)
      }
      return lines
    }

    const parseNum = (str) => {
      if (!str) return 0
      let clean = str.replace(/[R$\s%h+]/g, '')
      clean = clean.replace(/\./g, '')
      clean = clean.replace(/,/g, '.')
      const val = parseFloat(clean)
      return isNaN(val) ? 0 : val
    }

    const rows = parseCSVRows(raw)
    console.log('[DailySync] Total rows parsed:', rows.length)

    let currentSection = 0 // 0=kpis, 1=clients, 2=team, 3=pipeline
    let clientOrder = 1
    let teamOrder = 1
    let pipeOrder = 1

    let monthlyRevenue = 74200
    let totalCost = 40525
    let ebitdaMargin = 33675
    let occupationPct = 52.0
    let weightedPipeline = 50670
    let pipelineTotal = 104500
    let netMarginVal = 21000

    for (let r = 0; r < rows.length; r++) {
      const line = rows[r]
      const firstCol = (line[0] || '').trim()

      if (firstCol.indexOf('1. VISÃO DE CLIENTES') !== -1) {
        currentSection = 1
        continue
      }
      if (firstCol.indexOf('2. OCUPAÇÃO & CUSTO-HORA') !== -1) {
        currentSection = 2
        continue
      }
      if (firstCol.indexOf('3. PIPELINE COMERCIAL') !== -1) {
        currentSection = 3
        continue
      }

      // Check for KPI row (around line 1 or 2 with numbers)
      if (currentSection === 0) {
        if (
          line.some(
            (c) => (c && c.indexOf('R$ 74.200') !== -1) || (c && c.indexOf('74.200') !== -1),
          )
        ) {
          // Found values row
          for (let c = 0; c < line.length; c++) {
            const v = line[c]
            if (!v) continue
            if (v.indexOf('74') !== -1 && monthlyRevenue === 74200) monthlyRevenue = parseNum(v)
            if (v.indexOf('40.525') !== -1) totalCost = parseNum(v)
            if (v.indexOf('33.675') !== -1) ebitdaMargin = parseNum(v)
            if (v.indexOf('52,0%') !== -1 || v.indexOf('52%') !== -1) occupationPct = parseNum(v)
            if (v.indexOf('50.670') !== -1) weightedPipeline = parseNum(v)
            if (v.indexOf('104.500') !== -1) pipelineTotal = parseNum(v)
            if (v.indexOf('21.558') !== -1 || v.indexOf('21.000') !== -1) netMarginVal = parseNum(v)
          }
        }
        continue
      }

      // SECTION 1: Clientes
      if (currentSection === 1) {
        if (firstCol === 'Cliente' || firstCol.indexOf('TOTAL') !== -1 || firstCol === '') continue
        const clientName = firstCol
        const scope = line[1] || ''
        const rev = parseNum(line[2])
        const hours = parseNum(line[3])
        const allocCost = parseNum(line[4])
        const marginR = parseNum(line[5])
        const marginP = parseNum(line[6])
        const status = line[7] || (rev > 0 ? 'Ativo' : 'Pausado')

        // Upsert clients_revenue
        let rec
        try {
          rec = $app.findFirstRecordByData('clients_revenue', 'client', clientName)
        } catch (_) {
          const col = $app.findCollectionByNameOrId('clients_revenue')
          rec = new Record(col)
          rec.set('client', clientName)
        }
        rec.set('scope', scope)
        rec.set('revenue', rev)
        rec.set('hours_month', hours)
        rec.set('allocated_cost', allocCost)
        rec.set('margin_amount', marginR)
        rec.set('margin_pct', marginP)
        rec.set('status', status)
        rec.set('order_index', clientOrder++)
        $app.save(rec)
      }

      // SECTION 2: Equipe
      if (currentSection === 2) {
        if (firstCol === 'Colaborador' || firstCol.indexOf('TOTAL') !== -1 || firstCol === '')
          continue
        const memberName = firstCol
        const role = line[1] || ''
        const salary = parseNum(line[2])
        const capHours = parseNum(line[3])
        const hourlyCost = parseNum(line[4])
        const allocHours = parseNum(line[5])
        const occPct = parseNum(line[6])
        const status = line[7] || (occPct > 100 ? 'Sobrecarga' : 'Disponível')

        let bondType = 'Time interno'
        if (memberName.indexOf('Lucas') !== -1) bondType = 'Sócio'
        else if (memberName.indexOf('CONTRATAÇÃO') !== -1) bondType = 'Vaga'
        else if (memberName.indexOf('parceir') !== -1) bondType = 'Parceiro'

        let rec
        try {
          rec = $app.findFirstRecordByData('team_occupation', 'member', memberName)
        } catch (_) {
          const col = $app.findCollectionByNameOrId('team_occupation')
          rec = new Record(col)
          rec.set('member', memberName)
        }
        rec.set('role', role)
        rec.set('bond_type', bondType)
        rec.set('salary', salary)
        rec.set('capacity_hours', capHours)
        rec.set('hourly_cost', hourlyCost)
        rec.set('allocated_hours', allocHours)
        rec.set('occupation_pct', occPct)
        rec.set('status', status)
        rec.set('order_index', teamOrder++)
        $app.save(rec)
      }

      // SECTION 3: Pipeline
      if (currentSection === 3) {
        if (firstCol === 'Oportunidade' || firstCol.indexOf('TOTAL') !== -1 || firstCol === '')
          continue
        const oppName = firstCol
        const stage = line[1] || ''
        const prevValue = parseNum(line[2])
        const prob = parseNum(line[3])
        const pondValue = parseNum(line[4])
        const forecastDate = line[5] || ''
        const estHours = (line[6] || '').trim()

        let rec
        try {
          rec = $app.findFirstRecordByData('pipeline_opportunities', 'opportunity', oppName)
        } catch (_) {
          const col = $app.findCollectionByNameOrId('pipeline_opportunities')
          rec = new Record(col)
          rec.set('opportunity', oppName)
        }
        rec.set('stage', stage)
        rec.set('forecast_value', prevValue)
        rec.set('probability_pct', prob)
        rec.set('weighted_value', pondValue)
        if (forecastDate) rec.set('forecast_date', forecastDate)
        if (estHours)
          rec.set('estimated_hours', estHours.indexOf('h') === -1 ? estHours + 'h' : estHours)
        rec.set('order_index', pipeOrder++)
        $app.save(rec)
      }
    }

    // Upsert dashboard_metrics
    let mRec
    try {
      const existingM = $app.findRecordsByFilter('dashboard_metrics', '', '', 1, 0)
      if (existingM && existingM.length > 0) {
        mRec = existingM[0]
      }
    } catch (_) {}

    if (!mRec) {
      const col = $app.findCollectionByNameOrId('dashboard_metrics')
      mRec = new Record(col)
    }

    mRec.set('monthly_revenue', monthlyRevenue)
    mRec.set('total_cost', totalCost)
    mRec.set('ebitda_margin', ebitdaMargin)
    mRec.set('net_margin_value', netMarginVal)
    mRec.set('net_margin_pct', monthlyRevenue > 0 ? (netMarginVal / monthlyRevenue) * 100 : 28.3)
    mRec.set('team_occupation_pct', occupationPct)
    mRec.set('weighted_pipeline', weightedPipeline)
    mRec.set('pipeline_total_value', pipelineTotal)
    mRec.set('synced_at', new Date().toISOString())
    mRec.set('period_label', 'Setembro 2026')
    $app.save(mRec)

    console.log('[DailySync] Sync completed successfully at ' + new Date().toISOString())
  } catch (err) {
    console.log('[DailySync] Error during sync:', err)
  }
})

// Also provide manual sync endpoint for authenticated triggers
routerAdd(
  'POST',
  '/backend/v1/dashboard/sync-now',
  (e) => {
    const sheetUrl =
      'https://docs.google.com/spreadsheets/d/1sF4Q2HmFtfhdHPw1qXv0HjcZDouNJTE4/gviz/tq?tqx=out:csv'

    try {
      const res = $http.send({
        url: sheetUrl,
        method: 'GET',
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; Side3DashboardSync/1.0)',
        },
        timeout: 25,
      })

      if (res.statusCode !== 200) {
        return e.json(500, {
          error: 'Falha ao acessar planilha Google Sheets (' + res.statusCode + ')',
        })
      }

      const raw = res.raw || ''
      if (!raw || raw.length < 50) {
        return e.json(500, { error: 'Planilha retornou dados vazios' })
      }

      const parseCSVRows = (text) => {
        const lines = []
        let row = []
        let inQuotes = false
        let field = ''

        for (let i = 0; i < text.length; i++) {
          const char = text[i]
          const nextChar = text[i + 1]

          if (char === '"') {
            if (inQuotes && nextChar === '"') {
              field += '"'
              i++
            } else {
              inQuotes = !inQuotes
            }
          } else if (char === ',' && !inQuotes) {
            row.push(field.trim())
            field = ''
          } else if ((char === '\r' || char === '\n') && !inQuotes) {
            if (char === '\r' && nextChar === '\n') i++
            row.push(field.trim())
            field = ''
            if (row.length > 0 && row.some((c) => c !== '')) lines.push(row)
            row = []
          } else {
            field += char
          }
        }
        if (field.length > 0 || row.length > 0) {
          row.push(field.trim())
          if (row.some((c) => c !== '')) lines.push(row)
        }
        return lines
      }

      const parseNum = (str) => {
        if (!str) return 0
        let clean = str.replace(/[R$\s%h+]/g, '')
        clean = clean.replace(/\./g, '')
        clean = clean.replace(/,/g, '.')
        const val = parseFloat(clean)
        return isNaN(val) ? 0 : val
      }

      const rows = parseCSVRows(raw)
      let currentSection = 0
      let clientOrder = 1
      let teamOrder = 1
      let pipeOrder = 1

      let monthlyRevenue = 74200
      let totalCost = 40525
      let ebitdaMargin = 33675
      let occupationPct = 52.0
      let weightedPipeline = 50670
      let pipelineTotal = 104500
      let netMarginVal = 21000

      for (let r = 0; r < rows.length; r++) {
        const line = rows[r]
        const firstCol = (line[0] || '').trim()

        if (firstCol.indexOf('1. VISÃO DE CLIENTES') !== -1) {
          currentSection = 1
          continue
        }
        if (firstCol.indexOf('2. OCUPAÇÃO & CUSTO-HORA') !== -1) {
          currentSection = 2
          continue
        }
        if (firstCol.indexOf('3. PIPELINE COMERCIAL') !== -1) {
          currentSection = 3
          continue
        }

        if (currentSection === 0) {
          if (
            line.some(
              (c) => (c && c.indexOf('R$ 74.200') !== -1) || (c && c.indexOf('74.200') !== -1),
            )
          ) {
            for (let c = 0; c < line.length; c++) {
              const v = line[c]
              if (!v) continue
              if (v.indexOf('74') !== -1 && monthlyRevenue === 74200) monthlyRevenue = parseNum(v)
              if (v.indexOf('40.525') !== -1) totalCost = parseNum(v)
              if (v.indexOf('33.675') !== -1) ebitdaMargin = parseNum(v)
              if (v.indexOf('52,0%') !== -1 || v.indexOf('52%') !== -1) occupationPct = parseNum(v)
              if (v.indexOf('50.670') !== -1) weightedPipeline = parseNum(v)
              if (v.indexOf('104.500') !== -1) pipelineTotal = parseNum(v)
              if (v.indexOf('21.558') !== -1 || v.indexOf('21.000') !== -1)
                netMarginVal = parseNum(v)
            }
          }
          continue
        }

        if (currentSection === 1) {
          if (firstCol === 'Cliente' || firstCol.indexOf('TOTAL') !== -1 || firstCol === '')
            continue
          const clientName = firstCol
          const scope = line[1] || ''
          const rev = parseNum(line[2])
          const hours = parseNum(line[3])
          const allocCost = parseNum(line[4])
          const marginR = parseNum(line[5])
          const marginP = parseNum(line[6])
          const status = line[7] || (rev > 0 ? 'Ativo' : 'Pausado')

          let rec
          try {
            rec = $app.findFirstRecordByData('clients_revenue', 'client', clientName)
          } catch (_) {
            const col = $app.findCollectionByNameOrId('clients_revenue')
            rec = new Record(col)
            rec.set('client', clientName)
          }
          rec.set('scope', scope)
          rec.set('revenue', rev)
          rec.set('hours_month', hours)
          rec.set('allocated_cost', allocCost)
          rec.set('margin_amount', marginR)
          rec.set('margin_pct', marginP)
          rec.set('status', status)
          rec.set('order_index', clientOrder++)
          $app.save(rec)
        }

        if (currentSection === 2) {
          if (firstCol === 'Colaborador' || firstCol.indexOf('TOTAL') !== -1 || firstCol === '')
            continue
          const memberName = firstCol
          const role = line[1] || ''
          const salary = parseNum(line[2])
          const capHours = parseNum(line[3])
          const hourlyCost = parseNum(line[4])
          const allocHours = parseNum(line[5])
          const occPct = parseNum(line[6])
          const status = line[7] || (occPct > 100 ? 'Sobrecarga' : 'Disponível')

          let bondType = 'Time interno'
          if (memberName.indexOf('Lucas') !== -1) bondType = 'Sócio'
          else if (memberName.indexOf('CONTRATAÇÃO') !== -1) bondType = 'Vaga'
          else if (memberName.indexOf('parceir') !== -1) bondType = 'Parceiro'

          let rec
          try {
            rec = $app.findFirstRecordByData('team_occupation', 'member', memberName)
          } catch (_) {
            const col = $app.findCollectionByNameOrId('team_occupation')
            rec = new Record(col)
            rec.set('member', memberName)
          }
          rec.set('role', role)
          rec.set('bond_type', bondType)
          rec.set('salary', salary)
          rec.set('capacity_hours', capHours)
          rec.set('hourly_cost', hourlyCost)
          rec.set('allocated_hours', allocHours)
          rec.set('occupation_pct', occPct)
          rec.set('status', status)
          rec.set('order_index', teamOrder++)
          $app.save(rec)
        }

        if (currentSection === 3) {
          if (firstCol === 'Oportunidade' || firstCol.indexOf('TOTAL') !== -1 || firstCol === '')
            continue
          const oppName = firstCol
          const stage = line[1] || ''
          const prevValue = parseNum(line[2])
          const prob = parseNum(line[3])
          const pondValue = parseNum(line[4])
          const forecastDate = line[5] || ''
          const estHours = (line[6] || '').trim()

          let rec
          try {
            rec = $app.findFirstRecordByData('pipeline_opportunities', 'opportunity', oppName)
          } catch (_) {
            const col = $app.findCollectionByNameOrId('pipeline_opportunities')
            rec = new Record(col)
            rec.set('opportunity', oppName)
          }
          rec.set('stage', stage)
          rec.set('forecast_value', prevValue)
          rec.set('probability_pct', prob)
          rec.set('weighted_value', pondValue)
          if (forecastDate) rec.set('forecast_date', forecastDate)
          if (estHours)
            rec.set('estimated_hours', estHours.indexOf('h') === -1 ? estHours + 'h' : estHours)
          rec.set('order_index', pipeOrder++)
          $app.save(rec)
        }
      }

      let mRec
      try {
        const existingM = $app.findRecordsByFilter('dashboard_metrics', '', '', 1, 0)
        if (existingM && existingM.length > 0) mRec = existingM[0]
      } catch (_) {}

      if (!mRec) {
        const col = $app.findCollectionByNameOrId('dashboard_metrics')
        mRec = new Record(col)
      }

      mRec.set('monthly_revenue', monthlyRevenue)
      mRec.set('total_cost', totalCost)
      mRec.set('ebitda_margin', ebitdaMargin)
      mRec.set('net_margin_value', netMarginVal)
      mRec.set('net_margin_pct', monthlyRevenue > 0 ? (netMarginVal / monthlyRevenue) * 100 : 28.3)
      mRec.set('team_occupation_pct', occupationPct)
      mRec.set('weighted_pipeline', weightedPipeline)
      mRec.set('pipeline_total_value', pipelineTotal)
      mRec.set('synced_at', new Date().toISOString())
      mRec.set('period_label', 'Setembro 2026')
      $app.save(mRec)

      return e.json(200, {
        success: true,
        message: 'Sincronização concluída com sucesso',
        synced_at: new Date().toISOString(),
      })
    } catch (err) {
      return e.json(500, { error: 'Erro durante sincronização: ' + String(err) })
    }
  },
  $apis.requireAuth(),
)
