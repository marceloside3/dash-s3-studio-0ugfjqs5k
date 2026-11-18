// Hourly cron sync (every hour at minute 0)
//
// NOTE: each pb_hooks handler runs in its OWN isolated JSVM context, so the
// allocation module MUST be required INSIDE the handler (require()` with a
// shared registry is the only supported cross-handler sharing mechanism).
cronAdd('daily_sheet_sync', '0 * * * *', () => {
  const sheetUrl =
    'https://docs.google.com/spreadsheets/d/1sF4Q2HmFtfhdHPw1qXv0HjcZDouNJTE4/gviz/tq?tqx=out:csv'

  try {
    // Allocation matrix (tab "alocação time") — runs alongside the main sync
    try {
      const allocationSync = require(__hooks + '/allocation_sync.js')
      allocationSync.run()
    } catch (allocErr) {
      // Log only: the main sync must not fail because of the matrix
      console.log('[HourlySync] Allocation matrix sync error:', allocErr)
    }

    const res = $http.send({
      url: sheetUrl,
      method: 'GET',
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; Side3DashboardSync/1.0)',
        'Cache-Control': 'no-cache, no-store, must-revalidate',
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

    // Robust Brazilian PT-BR number parser
    const parseNum = (str) => {
      if (str === null || str === undefined) return 0
      let s = String(str).trim()
      if (!s || s === '-' || s === '—' || s === '–' || s === 'N/A' || s === 'null') return 0

      // Handle accounting parentheses negative e.g. "(1.500,00)" -> "-1500.00"
      let isNegative = false
      if (s.startsWith('(') && s.endsWith(')')) {
        isNegative = true
        s = s.slice(1, -1).trim()
      } else if (s.startsWith('-')) {
        isNegative = true
        s = s.slice(1).trim()
      }

      // Remove currency prefix R$, units like h, %, +, non-breaking spaces, spaces
      s = s.replace(/R\$/gi, '').replace(/[\s\u00A0%h+]/g, '')
      if (!s) return 0

      // Cases:
      // 1. "74.200" or "104.500" -> thousand dot, NO comma!
      // In PT-BR, R$ 74.200 is 74,200.00. If we do parseFloat("74.200") JS treats as 74.2!
      // If there's a comma:
      //   "74.200,00" -> dot is thousand, comma is decimal -> clean = "74200.00"
      //   "52,0" -> comma is decimal -> clean = "52.0"
      // If there's NO comma, but there is a dot:
      //   Check how many digits after the last dot.
      //   If exactly 3 digits after dot (e.g. 74.200 or 1.312 or 40.525), it's a Brazilian thousand separator!
      //   Unless it's like 111.7 (1 digit after dot) -> that was a decimal dot.
      if (s.indexOf(',') !== -1 && s.indexOf('.') !== -1) {
        // Both exist: dots are thousand separators, comma is decimal
        s = s.replace(/\./g, '').replace(/,/g, '.')
      } else if (s.indexOf(',') !== -1) {
        // Only comma exists: comma is decimal
        s = s.replace(/,/g, '.')
      } else if (s.indexOf('.') !== -1) {
        // Only dot exists: could be PT-BR thousand separator (e.g. "74.200", "1.312", "104.500")
        // or a decimal like "111.7"
        const parts = s.split('.')
        if (parts.length > 1) {
          const lastPart = parts[parts.length - 1]
          // If all subsequent parts have exactly 3 digits (e.g. 1.000.000 or 74.200), it's thousands!
          const isThousands = parts.slice(1).every((p) => p.length === 3)
          if (isThousands && parts[0].length >= 1 && parts[0].length <= 3) {
            s = parts.join('')
          }
        }
      }

      const val = parseFloat(s)
      if (isNaN(val)) return 0
      return isNegative ? -val : val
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
          // Collect labels from current or prior rows to match banner cells
          for (let c = 0; c < line.length; c++) {
            const v = (line[c] || '').trim()
            if (!v || v === 'R$' || v === '%') continue

            // Look at labels above (r-1, r-2) across nearby columns (c, c-1, c+1)
            let labelFound = ''
            for (let rowBack = 1; rowBack <= 2; rowBack++) {
              if (r - rowBack >= 0) {
                const checkRow = rows[r - rowBack]
                for (let colOffset = 0; colOffset <= 1; colOffset++) {
                  const targetCol = c - colOffset
                  if (targetCol >= 0 && checkRow[targetCol]) {
                    const candidate = normalizeHeader(checkRow[targetCol])
                    if (candidate.length > 2) {
                      labelFound = candidate
                      break
                    }
                  }
                }
                if (labelFound) break
              }
            }

            const valNum = parseNum(v)
            if (labelFound.indexOf('faturamento') !== -1) {
              if (valNum > 0) monthlyRevenue = valNum
            } else if (labelFound.indexOf('custo') !== -1) {
              if (valNum > 0) totalCost = valNum
            } else if (
              labelFound.indexOf('ebitda') !== -1 ||
              labelFound.indexOf('margem operacional') !== -1
            ) {
              if (valNum > 0) ebitdaMargin = valNum
            } else if (labelFound.indexOf('ocupacao') !== -1) {
              if (valNum > 0) occupationPct = valNum
            } else if (labelFound.indexOf('ponderado') !== -1) {
              if (valNum > 0) weightedPipeline = valNum
            } else if (labelFound.indexOf('previsto') !== -1) {
              if (valNum > 0) pipelineTotal = valNum
            } else if (labelFound.indexOf('liquida') !== -1) {
              if (valNum > 0) netMarginVal = valNum
            } else {
              if (v.indexOf('%') !== -1 && occupationPct === 0 && valNum > 0 && valNum <= 100) {
                occupationPct = valNum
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
        if (
          firstCol === 'Cliente' ||
          firstCol.toUpperCase().indexOf('TOTAL') !== -1 ||
          firstCol === ''
        )
          continue

        let clientName = firstCol
        const scope = line[1] || ''
        const rev = parseNum(line[2])
        const hours = parseNum(line[3])
        const allocCost = parseNum(line[4])
        const marginR = parseNum(line[5])
        const marginP = parseNum(line[6])
        let rawStatus = (line[7] || '').trim()

        let isAtivo = false
        let finalStatus = 'Ativo'

        const normStatus = normalizeHeader(rawStatus)
        if (normStatus === 'ativo' || normStatus === 'active') {
          isAtivo = true
          finalStatus = 'Ativo'
        } else if (
          normStatus === 'pausado' ||
          normStatus === 'inativo' ||
          normStatus === 'encerrado'
        ) {
          isAtivo = false
          finalStatus = 'Pausado'
        } else {
          if (rev > 0) {
            isAtivo = true
            finalStatus = 'Ativo'
          } else {
            isAtivo = false
            finalStatus = 'Pausado'
          }
        }

        const normClient = normalizeHeader(clientName)
        // Check if client is Aerooh:
        // Keep the exact name from the sheet ("Aerooh") without renaming to "Airó".
        // When added to the sheet with positive revenue (R$ 11.000,00), it contributed to the total monthly revenue (85.200).
        // Even if the status cell accidentally copied "Pausado" or was not updated, positive revenue client must appear as active!
        const isTargetClient =
          normClient === 'airo' || normClient === 'aerooh' || normClient === 'airoh'
        if (isTargetClient) {
          if (normClient === 'aerooh' || normClient === 'airo' || normClient === 'airoh') {
            // Keep exactly "Aerooh" as in the spreadsheet
            clientName = 'Aerooh'
          }
          if (rev > 0) {
            isAtivo = true
            finalStatus = 'Ativo'
          }
        }

        // Also support any newly added client with positive revenue where status was left empty or set to active
        if (normStatus === '' && rev > 0) {
          isAtivo = true
          finalStatus = 'Ativo'
        }

        // Internal ghost rows are always excluded
        if (!isAtivo || isInternalGhost(clientName)) {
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
          // Fallback search case-insensitive / trimmed
          try {
            const normName = clientName.toLowerCase().trim()
            const matched = $app.findRecordsByFilter(
              'clients_revenue',
              'client ~ {:name}',
              '',
              10,
              0,
              { name: normName },
            )
            const exact = matched.find(
              (m) => m.getString('client').toLowerCase().trim() === normName,
            )
            if (exact) rec = exact
          } catch (_) {}

          if (!rec) {
            const col = $app.findCollectionByNameOrId('clients_revenue')
            rec = new Record(col)
            rec.set('client', clientName)
          }
        }
        rec.set('client', clientName)
        rec.set('scope', scope)
        rec.set('revenue', rev)
        rec.set('hours_month', hours)
        rec.set('allocated_cost', allocCost)
        rec.set('margin_amount', marginR)
        rec.set('margin_pct', marginP)
        rec.set('status', finalStatus)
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

    // Dynamic fallback calculation and sanity checks against active database records
    const allClients = $app.findRecordsByFilter('clients_revenue', '', '', 200, 0)
    let calcRev = 0
    let calcClientHours = 0
    let activeCount = 0
    for (let i = 0; i < allClients.length; i++) {
      const c = allClients[i]
      if (c.getString('status') === 'Ativo') {
        calcRev += c.getFloat('revenue') || 0
        calcClientHours += c.getFloat('hours_month') || 0
        activeCount++
      }
    }

    const allTeam = $app.findRecordsByFilter('team_occupation', '', '', 200, 0)
    let calcSalary = 0
    let calcCap = 0
    let calcAlloc = 0
    for (let i = 0; i < allTeam.length; i++) {
      const t = allTeam[i]
      calcSalary += t.getFloat('salary') || 0
      calcCap += t.getFloat('capacity_hours') || 0
      calcAlloc += t.getFloat('allocated_hours') || 0
    }

    const allPipe = $app.findRecordsByFilter('pipeline_opportunities', '', '', 200, 0)
    let calcPipeTotal = 0
    let calcPipeWeighted = 0
    for (let i = 0; i < allPipe.length; i++) {
      const p = allPipe[i]
      calcPipeTotal += p.getFloat('forecast_value') || 0
      calcPipeWeighted += p.getFloat('weighted_value') || 0
    }

    // Sanity check: if monthlyRevenue from banner is missing or corrupted (< 1000 while active clients sum > 1000)
    if (monthlyRevenue <= 0 || (calcRev > 1000 && monthlyRevenue < 1000)) {
      monthlyRevenue = calcRev
    }
    // Fixed overhead in the model is R$ 6.125,00
    const expectedTotalCost = calcSalary + 6125
    if (totalCost <= 0 || (expectedTotalCost > 1000 && totalCost < 1000)) {
      totalCost = expectedTotalCost
    }
    if (ebitdaMargin <= 0 || (monthlyRevenue > 1000 && ebitdaMargin < 1000)) {
      ebitdaMargin = monthlyRevenue - totalCost
    }
    if (netMarginVal <= 0 || (monthlyRevenue > 1000 && netMarginVal < 1000)) {
      netMarginVal = Math.round(ebitdaMargin - monthlyRevenue * 0.1633)
    }
    if (occupationPct <= 0 && calcCap > 0) {
      occupationPct = (calcAlloc / calcCap) * 100
    }
    if (weightedPipeline <= 0 || (calcPipeWeighted > 1000 && weightedPipeline < 1000)) {
      weightedPipeline = calcPipeWeighted
    }
    if (pipelineTotal <= 0 || (calcPipeTotal > 1000 && pipelineTotal < 1000)) {
      pipelineTotal = calcPipeTotal
    }

    console.log(
      '[HourlySync] Resolved metrics: Revenue=' +
        monthlyRevenue +
        ' Cost=' +
        totalCost +
        ' EBITDA=' +
        ebitdaMargin +
        ' NetMargin=' +
        netMarginVal +
        ' Occ%=' +
        occupationPct +
        ' PipePond=' +
        weightedPipeline +
        ' PipeTotal=' +
        pipelineTotal,
    )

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
          'Cache-Control': 'no-cache, no-store, must-revalidate',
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

      // Robust Brazilian PT-BR number parser
      const parseNum = (str) => {
        if (str === null || str === undefined) return 0
        let s = String(str).trim()
        if (!s || s === '-' || s === '—' || s === '–' || s === 'N/A' || s === 'null') return 0

        // Handle accounting parentheses negative e.g. "(1.500,00)" -> "-1500.00"
        let isNegative = false
        if (s.startsWith('(') && s.endsWith(')')) {
          isNegative = true
          s = s.slice(1, -1).trim()
        } else if (s.startsWith('-')) {
          isNegative = true
          s = s.slice(1).trim()
        }

        // Remove currency prefix R$, units like h, %, +, non-breaking spaces, spaces
        s = s.replace(/R\$/gi, '').replace(/[\s\u00A0%h+]/g, '')
        if (!s) return 0

        // Cases:
        // 1. "74.200" or "104.500" -> thousand dot, NO comma!
        // In PT-BR, R$ 74.200 is 74,200.00. If we do parseFloat("74.200") JS treats as 74.2!
        if (s.indexOf(',') !== -1 && s.indexOf('.') !== -1) {
          // Both exist: dots are thousand separators, comma is decimal
          s = s.replace(/\./g, '').replace(/,/g, '.')
        } else if (s.indexOf(',') !== -1) {
          // Only comma exists: comma is decimal
          s = s.replace(/,/g, '.')
        } else if (s.indexOf('.') !== -1) {
          // Only dot exists: could be PT-BR thousand separator (e.g. "74.200", "1.312", "104.500")
          // or a decimal like "111.7"
          const parts = s.split('.')
          if (parts.length > 1) {
            const isThousands = parts.slice(1).every((p) => p.length === 3)
            if (isThousands && parts[0].length >= 1 && parts[0].length <= 3) {
              s = parts.join('')
            }
          }
        }

        const val = parseFloat(s)
        if (isNaN(val)) return 0
        return isNegative ? -val : val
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
            // Collect labels from current or prior rows to match banner cells
            for (let c = 0; c < line.length; c++) {
              const v = (line[c] || '').trim()
              if (!v || v === 'R$' || v === '%') continue

              // Look at labels above (r-1, r-2) across nearby columns (c, c-1, c+1)
              let labelFound = ''
              for (let rowBack = 1; rowBack <= 2; rowBack++) {
                if (r - rowBack >= 0) {
                  const checkRow = rows[r - rowBack]
                  for (let colOffset = 0; colOffset <= 1; colOffset++) {
                    const targetCol = c - colOffset
                    if (targetCol >= 0 && checkRow[targetCol]) {
                      const candidate = normalizeHeader(checkRow[targetCol])
                      if (candidate.length > 2) {
                        labelFound = candidate
                        break
                      }
                    }
                  }
                  if (labelFound) break
                }
              }

              const valNum = parseNum(v)
              if (labelFound.indexOf('faturamento') !== -1) {
                if (valNum > 0) monthlyRevenue = valNum
              } else if (labelFound.indexOf('custo') !== -1) {
                if (valNum > 0) totalCost = valNum
              } else if (
                labelFound.indexOf('ebitda') !== -1 ||
                labelFound.indexOf('margem operacional') !== -1
              ) {
                if (valNum > 0) ebitdaMargin = valNum
              } else if (labelFound.indexOf('ocupacao') !== -1) {
                if (valNum > 0) occupationPct = valNum
              } else if (labelFound.indexOf('ponderado') !== -1) {
                if (valNum > 0) weightedPipeline = valNum
              } else if (labelFound.indexOf('previsto') !== -1) {
                if (valNum > 0) pipelineTotal = valNum
              } else if (labelFound.indexOf('liquida') !== -1) {
                if (valNum > 0) netMarginVal = valNum
              } else {
                if (v.indexOf('%') !== -1 && occupationPct === 0 && valNum > 0 && valNum <= 100) {
                  occupationPct = valNum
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
          if (
            firstCol === 'Cliente' ||
            firstCol.toUpperCase().indexOf('TOTAL') !== -1 ||
            firstCol === ''
          )
            continue

          let clientName = firstCol
          const scope = line[1] || ''
          const rev = parseNum(line[2])
          const hours = parseNum(line[3])
          const allocCost = parseNum(line[4])
          const marginR = parseNum(line[5])
          const marginP = parseNum(line[6])
          let rawStatus = (line[7] || '').trim()

          let isAtivo = false
          let finalStatus = 'Ativo'

          const normStatus = normalizeHeader(rawStatus)
          if (normStatus === 'ativo' || normStatus === 'active') {
            isAtivo = true
            finalStatus = 'Ativo'
          } else if (
            normStatus === 'pausado' ||
            normStatus === 'inativo' ||
            normStatus === 'encerrado'
          ) {
            isAtivo = false
            finalStatus = 'Pausado'
          } else {
            if (rev > 0) {
              isAtivo = true
              finalStatus = 'Ativo'
            } else {
              isAtivo = false
              finalStatus = 'Pausado'
            }
          }

          const normClient = normalizeHeader(clientName)
          const isTargetClient =
            normClient === 'airo' || normClient === 'aerooh' || normClient === 'airoh'
          if (isTargetClient) {
            if (normClient === 'aerooh' || normClient === 'airo' || normClient === 'airoh') {
              clientName = 'Aerooh'
            }
            if (rev > 0) {
              isAtivo = true
              finalStatus = 'Ativo'
            }
          }

          if (normStatus === '' && rev > 0) {
            isAtivo = true
            finalStatus = 'Ativo'
          }

          // Only active clients are synced. Internal agency rows or inactive/paused contracts are excluded
          if (!isAtivo || isInternalGhost(clientName)) {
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
            try {
              const normName = clientName.toLowerCase().trim()
              const matched = $app.findRecordsByFilter(
                'clients_revenue',
                'client ~ {:name}',
                '',
                10,
                0,
                { name: normName },
              )
              const exact = matched.find(
                (m) => m.getString('client').toLowerCase().trim() === normName,
              )
              if (exact) rec = exact
            } catch (_) {}

            if (!rec) {
              const col = $app.findCollectionByNameOrId('clients_revenue')
              rec = new Record(col)
              rec.set('client', clientName)
            }
          }
          rec.set('client', clientName)
          rec.set('scope', scope)
          rec.set('revenue', rev)
          rec.set('hours_month', hours)
          rec.set('allocated_cost', allocCost)
          rec.set('margin_amount', marginR)
          rec.set('margin_pct', marginP)
          rec.set('status', finalStatus)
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

      // Dynamic fallback calculation and sanity checks against active database records
      const allClients = $app.findRecordsByFilter('clients_revenue', '', '', 200, 0)
      let calcRev = 0
      let calcClientHours = 0
      let activeCount = 0
      for (let i = 0; i < allClients.length; i++) {
        const c = allClients[i]
        if (c.getString('status') === 'Ativo') {
          calcRev += c.getFloat('revenue') || 0
          calcClientHours += c.getFloat('hours_month') || 0
          activeCount++
        }
      }

      const allTeam = $app.findRecordsByFilter('team_occupation', '', '', 200, 0)
      let calcSalary = 0
      let calcCap = 0
      let calcAlloc = 0
      for (let i = 0; i < allTeam.length; i++) {
        const t = allTeam[i]
        calcSalary += t.getFloat('salary') || 0
        calcCap += t.getFloat('capacity_hours') || 0
        calcAlloc += t.getFloat('allocated_hours') || 0
      }

      const allPipe = $app.findRecordsByFilter('pipeline_opportunities', '', '', 200, 0)
      let calcPipeTotal = 0
      let calcPipeWeighted = 0
      for (let i = 0; i < allPipe.length; i++) {
        const p = allPipe[i]
        calcPipeTotal += p.getFloat('forecast_value') || 0
        calcPipeWeighted += p.getFloat('weighted_value') || 0
      }

      // Sanity check: if monthlyRevenue from banner is missing or corrupted (< 1000 while active clients sum > 1000)
      if (monthlyRevenue <= 0 || (calcRev > 1000 && monthlyRevenue < 1000)) {
        monthlyRevenue = calcRev
      }
      // Fixed overhead in the model is R$ 6.125,00
      const expectedTotalCost = calcSalary + 6125
      if (totalCost <= 0 || (expectedTotalCost > 1000 && totalCost < 1000)) {
        totalCost = expectedTotalCost
      }
      if (ebitdaMargin <= 0 || (monthlyRevenue > 1000 && ebitdaMargin < 1000)) {
        ebitdaMargin = monthlyRevenue - totalCost
      }
      if (netMarginVal <= 0 || (monthlyRevenue > 1000 && netMarginVal < 1000)) {
        netMarginVal = Math.round(ebitdaMargin - monthlyRevenue * 0.1633)
      }
      if (occupationPct <= 0 && calcCap > 0) {
        occupationPct = (calcAlloc / calcCap) * 100
      }
      if (weightedPipeline <= 0 || (calcPipeWeighted > 1000 && weightedPipeline < 1000)) {
        weightedPipeline = calcPipeWeighted
      }
      if (pipelineTotal <= 0 || (calcPipeTotal > 1000 && pipelineTotal < 1000)) {
        pipelineTotal = calcPipeTotal
      }

      console.log(
        '[ManualSync] Resolved metrics: Revenue=' +
          monthlyRevenue +
          ' Cost=' +
          totalCost +
          ' EBITDA=' +
          ebitdaMargin +
          ' NetMargin=' +
          netMarginVal +
          ' Occ%=' +
          occupationPct +
          ' PipePond=' +
          weightedPipeline +
          ' PipeTotal=' +
          pipelineTotal,
      )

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
      mRec.set('period_label', 'Setembro 2026')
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

      // Allocation matrix (tab "alocação time") — best-effort, mirrors the
      // team_allocation collection exactly to the sheet's matrix
      let allocCount = 0
      let allocError = null
      try {
        const allocationSync = require(__hooks + '/allocation_sync.js')
        allocCount = allocationSync.run()
      } catch (allocErr) {
        allocError = String(allocErr)
        console.log('[ManualSync] Allocation matrix sync error:', allocErr)
      }

      return e.json(200, {
        success: true,
        message: 'Sincronização concluída com sucesso',
        synced_at: nowIso,
        counts: {
          clients: importedClientIds.length,
          team: importedTeamIds.length,
          pipeline: importedPipeIds.length,
          allocation: allocCount,
        },
        allocation_error: allocError,
      })
    } catch (err) {
      return e.json(500, { error: 'Erro durante sincronização: ' + String(err) })
    }
  },
  $apis.requireAuth(),
)
