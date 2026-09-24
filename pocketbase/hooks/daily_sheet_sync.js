// Hourly cron sync (every hour at minute 0)
cronAdd('daily_sheet_sync', '0 * * * *', () => {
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
      console.log('[HourlySync] Failed to fetch sheet, status:', res.statusCode)
      return
    }

    const raw = res.raw || ''
    if (!raw || raw.length < 50) {
      console.log('[HourlySync] Sheet response empty or too small')
      return
    }

    // Inline CSV parser handling quotes, linebreaks and escaped quotes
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
      let clean = String(str).replace(/[R$\s%h+]/g, '')
      if (clean.indexOf(',') !== -1 && clean.indexOf('.') !== -1) {
        clean = clean.replace(/\./g, '').replace(/,/g, '.')
      } else if (clean.indexOf(',') !== -1) {
        clean = clean.replace(/,/g, '.')
      }
      const val = parseFloat(clean)
      return isNaN(val) ? 0 : val
    }

    const normalizeHeader = (h) => {
      if (!h) return ''
      return String(h)
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim()
    }

    const isInternalGhost = (name) => {
      const lower = String(name || '')
        .toLowerCase()
        .trim()
      return (
        lower === 'site3 studio' ||
        lower === 'side3 studio' ||
        lower === 'site três studio' ||
        lower === 'site tres studio'
      )
    }

    const rows = parseCSVRows(raw)
    console.log('[HourlySync] Total rows parsed:', rows.length)

    let currentSection = 0 // 0=kpi, 1=clients, 2=team, 3=pipeline
    let clientOrder = 1
    let teamOrder = 1
    let pipeOrder = 1

    let sectionHeaders = []
    const importedClientIds = []
    const importedTeamIds = []
    const importedPipeIds = []

    let monthlyRevenue = 0
    let totalCost = 0
    let ebitdaMargin = 0
    let occupationPct = 0
    let weightedPipeline = 0
    let pipelineTotal = 0
    let netMarginVal = 0

    for (let r = 0; r < rows.length; r++) {
      const line = rows[r]
      const firstCol = (line[0] || '').trim()

      if (firstCol.indexOf('1. VISÃO DE CLIENTES') !== -1) {
        currentSection = 1
        sectionHeaders = []
        continue
      }
      if (firstCol.indexOf('2. OCUPAÇÃO & CUSTO-HORA') !== -1) {
        currentSection = 2
        sectionHeaders = []
        continue
      }
      if (firstCol.indexOf('3. PIPELINE COMERCIAL') !== -1) {
        currentSection = 3
        sectionHeaders = []
        continue
      }

      // SECTION 0: KPI BANNER
      if (currentSection === 0) {
        const lineText = line.join(' ')
        if (lineText.indexOf('R$') !== -1 || lineText.indexOf('%') !== -1) {
          for (let c = 0; c < line.length; c++) {
            const v = (line[c] || '').trim()
            if (!v) continue

            let prevLabel = ''
            if (r > 0 && rows[r - 1] && rows[r - 1][c]) {
              prevLabel = normalizeHeader(rows[r - 1][c])
            }

            if (prevLabel.indexOf('faturamento') !== -1) {
              monthlyRevenue = parseNum(v)
            } else if (prevLabel.indexOf('custo') !== -1) {
              totalCost = parseNum(v)
            } else if (
              prevLabel.indexOf('ebitda') !== -1 ||
              prevLabel.indexOf('margem operacional') !== -1
            ) {
              ebitdaMargin = parseNum(v)
            } else if (prevLabel.indexOf('ocupacao') !== -1) {
              occupationPct = parseNum(v)
            } else if (prevLabel.indexOf('ponderado') !== -1) {
              weightedPipeline = parseNum(v)
            } else if (prevLabel.indexOf('previsto') !== -1) {
              pipelineTotal = parseNum(v)
            } else if (prevLabel.indexOf('liquida') !== -1) {
              netMarginVal = parseNum(v)
            } else {
              if (v.indexOf('%') !== -1 && occupationPct === 0) {
                occupationPct = parseNum(v)
              }
            }
          }
        }
        continue
      }

      // SECTION 1: CLIENTES
      if (currentSection === 1) {
        if (sectionHeaders.length === 0) {
          if (firstCol.toLowerCase() === 'cliente') {
            sectionHeaders = line.map((h) => (h || '').trim())
            continue
          }
        }
        if (firstCol === 'Cliente' || firstCol.indexOf('TOTAL') !== -1 || firstCol === '') continue

        const clientName = firstCol
        const scope = line[1] || ''
        const rev = parseNum(line[2])
        const hours = parseNum(line[3])
        const allocCost = parseNum(line[4])
        const marginR = parseNum(line[5])
        const marginP = parseNum(line[6])
        let status = (line[7] || '').trim()
        if (!status) {
          status = rev > 0 ? 'Ativo' : 'Pausado'
        }

        // Only active clients are synced. Internal agency rows or inactive/paused contracts are excluded
        if (status.toLowerCase() !== 'ativo' || isInternalGhost(clientName)) {
          continue
        }

        const extraFields = {}
        for (let c = 8; c < line.length; c++) {
          const val = (line[c] || '').trim()
          if (val) {
            const headerName = sectionHeaders[c] || 'Coluna ' + (c + 1)
            extraFields[headerName] = val
          }
        }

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
        rec.set('extra_fields', extraFields)
        $app.save(rec)
        importedClientIds.push(rec.id)
        continue
      }

      // SECTION 2: EQUIPE
      if (currentSection === 2) {
        if (sectionHeaders.length === 0) {
          if (firstCol.toLowerCase() === 'colaborador') {
            sectionHeaders = line.map((h) => (h || '').trim())
            continue
          }
        }
        if (firstCol === 'Colaborador' || firstCol.indexOf('TOTAL') !== -1 || firstCol === '')
          continue

        const memberName = firstCol
        const role = line[1] || ''
        const salary = parseNum(line[2])
        const capHours = parseNum(line[3])
        const hourlyCost = parseNum(line[4])
        const allocHours = parseNum(line[5])
        const occPct = parseNum(line[6])
        let status = (line[7] || '').trim()
        if (!status) {
          status = occPct > 100 ? 'Sobrecarga' : 'Disponível'
        }

        let bondType = 'Time interno'
        if (memberName.indexOf('Lucas') !== -1) bondType = 'Sócio'
        else if (
          memberName.toUpperCase().indexOf('CONTRATAÇÃO') !== -1 ||
          memberName.toUpperCase().indexOf('CONTRATACAO') !== -1
        )
          bondType = 'Vaga'
        else if (memberName.toLowerCase().indexOf('parceir') !== -1) bondType = 'Parceiro'

        const extraFields = {}
        for (let c = 8; c < line.length; c++) {
          const val = (line[c] || '').trim()
          if (val) {
            const headerName = sectionHeaders[c] || 'Coluna ' + (c + 1)
            extraFields[headerName] = val
          }
        }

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
        rec.set('extra_fields', extraFields)
        $app.save(rec)
        importedTeamIds.push(rec.id)
        continue
      }

      // SECTION 3: PIPELINE
      if (currentSection === 3) {
        if (sectionHeaders.length === 0) {
          if (firstCol.toLowerCase() === 'oportunidade') {
            sectionHeaders = line.map((h) => (h || '').trim())
            continue
          }
        }
        if (firstCol === 'Oportunidade' || firstCol.indexOf('TOTAL') !== -1 || firstCol === '')
          continue

        const oppName = firstCol
        const stage = line[1] || ''
        const prevValue = parseNum(line[2])
        const prob = parseNum(line[3])
        const pondValue = parseNum(line[4])
        const forecastDate = (line[5] || '').trim()
        const estHours = (line[6] || '').trim()

        const extraFields = {}
        for (let c = 7; c < line.length; c++) {
          const val = (line[c] || '').trim()
          if (val) {
            const headerName = sectionHeaders[c] || 'Coluna ' + (c + 1)
            extraFields[headerName] = val
          }
        }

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
        if (estHours) {
          rec.set('estimated_hours', estHours.indexOf('h') === -1 ? estHours + 'h' : estHours)
        }
        rec.set('order_index', pipeOrder++)
        rec.set('extra_fields', extraFields)
        $app.save(rec)
        importedPipeIds.push(rec.id)
        continue
      }
    }

    // Mirroring: remove any records from clients_revenue that were not imported (orphaned/removed from sheet)
    if (importedClientIds.length > 0) {
      try {
        const existingClients = $app.findRecordsByFilter('clients_revenue', '', '', 500, 0)
        for (let i = 0; i < existingClients.length; i++) {
          const ec = existingClients[i]
          if (importedClientIds.indexOf(ec.id) === -1 || isInternalGhost(ec.getString('client'))) {
            $app.delete(ec)
          }
        }
      } catch (cleanErr) {
        console.log('[HourlySync] Error pruning orphan clients:', cleanErr)
      }
    }

    // Prune orphan team members
    if (importedTeamIds.length > 0) {
      try {
        const existingTeam = $app.findRecordsByFilter('team_occupation', '', '', 500, 0)
        for (let i = 0; i < existingTeam.length; i++) {
          const et = existingTeam[i]
          if (importedTeamIds.indexOf(et.id) === -1) {
            $app.delete(et)
          }
        }
      } catch (cleanErr) {
        console.log('[HourlySync] Error pruning orphan team:', cleanErr)
      }
    }

    // Prune orphan pipeline opportunities
    if (importedPipeIds.length > 0) {
      try {
        const existingPipe = $app.findRecordsByFilter('pipeline_opportunities', '', '', 500, 0)
        for (let i = 0; i < existingPipe.length; i++) {
          const ep = existingPipe[i]
          if (importedPipeIds.indexOf(ep.id) === -1) {
            $app.delete(ep)
          }
        }
      } catch (cleanErr) {
        console.log('[HourlySync] Error pruning orphan pipeline:', cleanErr)
      }
    }

    // Dynamic fallback calculation if KPI banner was incomplete
    const allClients = $app.findRecordsByFilter('clients_revenue', '', '', 100, 0)
    let calcRev = 0
    let calcClientHours = 0
    let activeCount = 0
    for (let i = 0; i < allClients.length; i++) {
      const c = allClients[i]
      if (c.getString('status') === 'Ativo') {
        calcRev += c.getInt('revenue') || 0
        calcClientHours += c.getFloat('hours_month') || 0
        activeCount++
      }
    }

    const allTeam = $app.findRecordsByFilter('team_occupation', '', '', 100, 0)
    let calcSalary = 0
    let calcCap = 0
    let calcAlloc = 0
    for (let i = 0; i < allTeam.length; i++) {
      const t = allTeam[i]
      calcSalary += t.getFloat('salary') || 0
      calcCap += t.getFloat('capacity_hours') || 0
      calcAlloc += t.getFloat('allocated_hours') || 0
    }

    const allPipe = $app.findRecordsByFilter('pipeline_opportunities', '', '', 100, 0)
    let calcPipeTotal = 0
    let calcPipeWeighted = 0
    for (let i = 0; i < allPipe.length; i++) {
      const p = allPipe[i]
      calcPipeTotal += p.getFloat('forecast_value') || 0
      calcPipeWeighted += p.getFloat('weighted_value') || 0
    }

    if (monthlyRevenue <= 0 && calcRev > 0) monthlyRevenue = calcRev
    if (totalCost <= 0) totalCost = calcSalary + 6125
    if (ebitdaMargin <= 0 && monthlyRevenue > 0) ebitdaMargin = monthlyRevenue - totalCost
    if (netMarginVal <= 0 && monthlyRevenue > 0)
      netMarginVal = Math.round(ebitdaMargin - monthlyRevenue * 0.1633)
    if (occupationPct <= 0 && calcCap > 0) occupationPct = (calcAlloc / calcCap) * 100
    if (weightedPipeline <= 0) weightedPipeline = calcPipeWeighted
    if (pipelineTotal <= 0) pipelineTotal = calcPipeTotal

    // Save dashboard_metrics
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
    mRec.set('team_hours_allocated', Math.round(calcAlloc))
    mRec.set('team_hours_capacity', Math.round(calcCap))
    mRec.set('team_occupation_pct', occupationPct)
    mRec.set('weighted_pipeline', weightedPipeline)
    mRec.set('pipeline_total_value', pipelineTotal)
    mRec.set('active_contracts_count', activeCount)
    mRec.set('synced_at', new Date().toISOString())
    mRec.set('period_label', 'Setembro 2026')
    $app.save(mRec)

    console.log('[HourlySync] Sync completed successfully at ' + new Date().toISOString())
  } catch (err) {
    console.log('[HourlySync] Error during sync:', err)
  }
})

// Manual sync endpoint for authenticated triggers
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
        let clean = String(str).replace(/[R$\s%h+]/g, '')
        if (clean.indexOf(',') !== -1 && clean.indexOf('.') !== -1) {
          clean = clean.replace(/\./g, '').replace(/,/g, '.')
        } else if (clean.indexOf(',') !== -1) {
          clean = clean.replace(/,/g, '.')
        }
        const val = parseFloat(clean)
        return isNaN(val) ? 0 : val
      }

      const normalizeHeader = (h) => {
        if (!h) return ''
        return String(h)
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .trim()
      }

      const isInternalGhost = (name) => {
        const lower = String(name || '')
          .toLowerCase()
          .trim()
        return (
          lower === 'site3 studio' ||
          lower === 'side3 studio' ||
          lower === 'site três studio' ||
          lower === 'site tres studio'
        )
      }

      const rows = parseCSVRows(raw)
      let currentSection = 0 // 0=kpi, 1=clients, 2=team, 3=pipeline
      let clientOrder = 1
      let teamOrder = 1
      let pipeOrder = 1

      let sectionHeaders = []
      const importedClientIds = []
      const importedTeamIds = []
      const importedPipeIds = []

      let monthlyRevenue = 0
      let totalCost = 0
      let ebitdaMargin = 0
      let occupationPct = 0
      let weightedPipeline = 0
      let pipelineTotal = 0
      let netMarginVal = 0

      for (let r = 0; r < rows.length; r++) {
        const line = rows[r]
        const firstCol = (line[0] || '').trim()

        if (firstCol.indexOf('1. VISÃO DE CLIENTES') !== -1) {
          currentSection = 1
          sectionHeaders = []
          continue
        }
        if (firstCol.indexOf('2. OCUPAÇÃO & CUSTO-HORA') !== -1) {
          currentSection = 2
          sectionHeaders = []
          continue
        }
        if (firstCol.indexOf('3. PIPELINE COMERCIAL') !== -1) {
          currentSection = 3
          sectionHeaders = []
          continue
        }

        // SECTION 0: KPI BANNER
        if (currentSection === 0) {
          const lineText = line.join(' ')
          if (lineText.indexOf('R$') !== -1 || lineText.indexOf('%') !== -1) {
            for (let c = 0; c < line.length; c++) {
              const v = (line[c] || '').trim()
              if (!v) continue

              let prevLabel = ''
              if (r > 0 && rows[r - 1] && rows[r - 1][c]) {
                prevLabel = normalizeHeader(rows[r - 1][c])
              }

              if (prevLabel.indexOf('faturamento') !== -1) {
                monthlyRevenue = parseNum(v)
              } else if (prevLabel.indexOf('custo') !== -1) {
                totalCost = parseNum(v)
              } else if (
                prevLabel.indexOf('ebitda') !== -1 ||
                prevLabel.indexOf('margem operacional') !== -1
              ) {
                ebitdaMargin = parseNum(v)
              } else if (prevLabel.indexOf('ocupacao') !== -1) {
                occupationPct = parseNum(v)
              } else if (prevLabel.indexOf('ponderado') !== -1) {
                weightedPipeline = parseNum(v)
              } else if (prevLabel.indexOf('previsto') !== -1) {
                pipelineTotal = parseNum(v)
              } else if (prevLabel.indexOf('liquida') !== -1) {
                netMarginVal = parseNum(v)
              } else {
                if (v.indexOf('%') !== -1 && occupationPct === 0) {
                  occupationPct = parseNum(v)
                }
              }
            }
          }
          continue
        }

        // SECTION 1: CLIENTES
        if (currentSection === 1) {
          if (sectionHeaders.length === 0) {
            if (firstCol.toLowerCase() === 'cliente') {
              sectionHeaders = line.map((h) => (h || '').trim())
              continue
            }
          }
          if (firstCol === 'Cliente' || firstCol.indexOf('TOTAL') !== -1 || firstCol === '')
            continue

          const clientName = firstCol
          const scope = line[1] || ''
          const rev = parseNum(line[2])
          const hours = parseNum(line[3])
          const allocCost = parseNum(line[4])
          const marginR = parseNum(line[5])
          const marginP = parseNum(line[6])
          let status = (line[7] || '').trim()
          if (!status) {
            status = rev > 0 ? 'Ativo' : 'Pausado'
          }

          // Only active clients are synced. Internal agency rows or inactive/paused contracts are excluded
          if (status.toLowerCase() !== 'ativo' || isInternalGhost(clientName)) {
            continue
          }

          const extraFields = {}
          for (let c = 8; c < line.length; c++) {
            const val = (line[c] || '').trim()
            if (val) {
              const headerName = sectionHeaders[c] || 'Coluna ' + (c + 1)
              extraFields[headerName] = val
            }
          }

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
          rec.set('extra_fields', extraFields)
          $app.save(rec)
          importedClientIds.push(rec.id)
          continue
        }

        // SECTION 2: EQUIPE
        if (currentSection === 2) {
          if (sectionHeaders.length === 0) {
            if (firstCol.toLowerCase() === 'colaborador') {
              sectionHeaders = line.map((h) => (h || '').trim())
              continue
            }
          }
          if (firstCol === 'Colaborador' || firstCol.indexOf('TOTAL') !== -1 || firstCol === '')
            continue

          const memberName = firstCol
          const role = line[1] || ''
          const salary = parseNum(line[2])
          const capHours = parseNum(line[3])
          const hourlyCost = parseNum(line[4])
          const allocHours = parseNum(line[5])
          const occPct = parseNum(line[6])
          let status = (line[7] || '').trim()
          if (!status) {
            status = occPct > 100 ? 'Sobrecarga' : 'Disponível'
          }

          let bondType = 'Time interno'
          if (memberName.indexOf('Lucas') !== -1) bondType = 'Sócio'
          else if (
            memberName.toUpperCase().indexOf('CONTRATAÇÃO') !== -1 ||
            memberName.toUpperCase().indexOf('CONTRATACAO') !== -1
          )
            bondType = 'Vaga'
          else if (memberName.toLowerCase().indexOf('parceir') !== -1) bondType = 'Parceiro'

          const extraFields = {}
          for (let c = 8; c < line.length; c++) {
            const val = (line[c] || '').trim()
            if (val) {
              const headerName = sectionHeaders[c] || 'Coluna ' + (c + 1)
              extraFields[headerName] = val
            }
          }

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
          rec.set('extra_fields', extraFields)
          $app.save(rec)
          importedTeamIds.push(rec.id)
          continue
        }

        // SECTION 3: PIPELINE
        if (currentSection === 3) {
          if (sectionHeaders.length === 0) {
            if (firstCol.toLowerCase() === 'oportunidade') {
              sectionHeaders = line.map((h) => (h || '').trim())
              continue
            }
          }
          if (firstCol === 'Oportunidade' || firstCol.indexOf('TOTAL') !== -1 || firstCol === '')
            continue

          const oppName = firstCol
          const stage = line[1] || ''
          const prevValue = parseNum(line[2])
          const prob = parseNum(line[3])
          const pondValue = parseNum(line[4])
          const forecastDate = (line[5] || '').trim()
          const estHours = (line[6] || '').trim()

          const extraFields = {}
          for (let c = 7; c < line.length; c++) {
            const val = (line[c] || '').trim()
            if (val) {
              const headerName = sectionHeaders[c] || 'Coluna ' + (c + 1)
              extraFields[headerName] = val
            }
          }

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
          if (estHours) {
            rec.set('estimated_hours', estHours.indexOf('h') === -1 ? estHours + 'h' : estHours)
          }
          rec.set('order_index', pipeOrder++)
          rec.set('extra_fields', extraFields)
          $app.save(rec)
          importedPipeIds.push(rec.id)
          continue
        }
      }

      // Mirroring: remove any records from clients_revenue that were not imported (orphaned/removed from sheet)
      if (importedClientIds.length > 0) {
        try {
          const existingClients = $app.findRecordsByFilter('clients_revenue', '', '', 500, 0)
          for (let i = 0; i < existingClients.length; i++) {
            const ec = existingClients[i]
            if (
              importedClientIds.indexOf(ec.id) === -1 ||
              isInternalGhost(ec.getString('client'))
            ) {
              $app.delete(ec)
            }
          }
        } catch (cleanErr) {
          console.log('[ManualSync] Error pruning orphan clients:', cleanErr)
        }
      }

      // Prune orphan team members
      if (importedTeamIds.length > 0) {
        try {
          const existingTeam = $app.findRecordsByFilter('team_occupation', '', '', 500, 0)
          for (let i = 0; i < existingTeam.length; i++) {
            const et = existingTeam[i]
            if (importedTeamIds.indexOf(et.id) === -1) {
              $app.delete(et)
            }
          }
        } catch (cleanErr) {
          console.log('[ManualSync] Error pruning orphan team:', cleanErr)
        }
      }

      // Prune orphan pipeline opportunities
      if (importedPipeIds.length > 0) {
        try {
          const existingPipe = $app.findRecordsByFilter('pipeline_opportunities', '', '', 500, 0)
          for (let i = 0; i < existingPipe.length; i++) {
            const ep = existingPipe[i]
            if (importedPipeIds.indexOf(ep.id) === -1) {
              $app.delete(ep)
            }
          }
        } catch (cleanErr) {
          console.log('[ManualSync] Error pruning orphan pipeline:', cleanErr)
        }
      }

      // Dynamic fallback calculation if KPI banner was incomplete
      const allClients = $app.findRecordsByFilter('clients_revenue', '', '', 100, 0)
      let calcRev = 0
      let calcClientHours = 0
      let activeCount = 0
      for (let i = 0; i < allClients.length; i++) {
        const c = allClients[i]
        if (c.getString('status') === 'Ativo') {
          calcRev += c.getInt('revenue') || 0
          calcClientHours += c.getFloat('hours_month') || 0
          activeCount++
        }
      }

      const allTeam = $app.findRecordsByFilter('team_occupation', '', '', 100, 0)
      let calcSalary = 0
      let calcCap = 0
      let calcAlloc = 0
      for (let i = 0; i < allTeam.length; i++) {
        const t = allTeam[i]
        calcSalary += t.getFloat('salary') || 0
        calcCap += t.getFloat('capacity_hours') || 0
        calcAlloc += t.getFloat('allocated_hours') || 0
      }

      const allPipe = $app.findRecordsByFilter('pipeline_opportunities', '', '', 100, 0)
      let calcPipeTotal = 0
      let calcPipeWeighted = 0
      for (let i = 0; i < allPipe.length; i++) {
        const p = allPipe[i]
        calcPipeTotal += p.getFloat('forecast_value') || 0
        calcPipeWeighted += p.getFloat('weighted_value') || 0
      }

      if (monthlyRevenue <= 0 && calcRev > 0) monthlyRevenue = calcRev
      if (totalCost <= 0) totalCost = calcSalary + 6125
      if (ebitdaMargin <= 0 && monthlyRevenue > 0) ebitdaMargin = monthlyRevenue - totalCost
      if (netMarginVal <= 0 && monthlyRevenue > 0)
        netMarginVal = Math.round(ebitdaMargin - monthlyRevenue * 0.1633)
      if (occupationPct <= 0 && calcCap > 0) occupationPct = (calcAlloc / calcCap) * 100
      if (weightedPipeline <= 0) weightedPipeline = calcPipeWeighted
      if (pipelineTotal <= 0) pipelineTotal = calcPipeTotal

      // Save dashboard_metrics
      let mRec
      try {
        const existingM = $app.findRecordsByFilter('dashboard_metrics', '', '', 1, 0)
        if (existingM && existingM.length > 0) mRec = existingM[0]
      } catch (_) {}

      if (!mRec) {
        const col = $app.findCollectionByNameOrId('dashboard_metrics')
        mRec = new Record(col)
      }

      const nowIso = new Date().toISOString()
      mRec.set('monthly_revenue', monthlyRevenue)
      mRec.set('total_cost', totalCost)
      mRec.set('ebitda_margin', ebitdaMargin)
      mRec.set('net_margin_value', netMarginVal)
      mRec.set('net_margin_pct', monthlyRevenue > 0 ? (netMarginVal / monthlyRevenue) * 100 : 28.3)
      mRec.set('team_hours_allocated', Math.round(calcAlloc))
      mRec.set('team_hours_capacity', Math.round(calcCap))
      mRec.set('team_occupation_pct', occupationPct)
      mRec.set('weighted_pipeline', weightedPipeline)
      mRec.set('pipeline_total_value', pipelineTotal)
      mRec.set('active_contracts_count', activeCount)
      mRec.set('synced_at', nowIso)
      mRec.set('period_label', 'Setembro 2026')
      $app.save(mRec)

      return e.json(200, {
        success: true,
        message: 'Sincronização concluída com sucesso',
        synced_at: nowIso,
        counts: {
          clients: importedClientIds.length,
          team: importedTeamIds.length,
          pipeline: importedPipeIds.length,
        },
      })
    } catch (err) {
      return e.json(500, { error: 'Erro durante sincronização: ' + String(err) })
    }
  },
  $apis.requireAuth(),
)
