// Sincronização da matriz de alocação pessoa × cliente (aba "alocação time"
// do Google Sheets -> coleção team_allocation) + sync principal do painel.
//
// RUNTIME CONSTRAINTS comprovadas (logs + erros de deploy deste backend):
//   1. Cada handler roda em uma VM JSVM isolada — NADA definido no top-level
//      do arquivo (const, function, let) é visível dentro do callback, nem
//      mesmo no MESMO arquivo ("allocSyncBlock is not defined" no boot).
//   2. require(__hooks + '/...') entre arquivos de hook falha ("Invalid module").
//   3. O gate de deploy é ESTÁTICO: rejeita referência a declaração top-level
//      dentro de callbacks e exige e.next() LITERAL como primeira declaração
//      do onBootstrap.
//
// SOLUÇÃO: toda a lógica vive INLINE dentro de cada handler (duplicada entre
// eles — é o único padrão comprovado neste backend; era assim que o sync
// principal já funcionava na 0.0.19).
//
// Handlers registrados neste arquivo:
//   1. cron 'daily_sheet_sync' — a cada hora no minuto 0 (sync completo)
//   2. POST /backend/v1/dashboard/sync-now (protegido por auth) — botão
//      "Atualizar planilha" do painel
//   3. onBootstrap — popula a matriz logo após o deploy

// ---------------------------------------------------------------------------
// HANDLER 1: CRON HORÁRIO — sync completo (matriz + KPIs/clientes/equipe/pipeline)
// ---------------------------------------------------------------------------

cronAdd('daily_sheet_sync', '0 * * * *', () => {
  try {
    // ============ MATRIZ DE ALOCAÇÃO (aba "alocação time") ============
    try {
      const SHEET_ID = '1sF4Q2HmFtfhdHPw1qXv0HjcZDouNJTE4'
      const ALLOCATION_TAB_NAME = 'alocação time'
      const allocationFetchUrl = (encodedTab) =>
        'https://docs.google.com/spreadsheets/d/' +
        SHEET_ID +
        '/gviz/tq?tqx=out:csv&sheet=' +
        encodeURIComponent(encodedTab)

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

      // Parser numérico pt-BR: "82,5" -> 82.5 ; "1.234,56" -> 1234.56
      const parseNum = (str) => {
        if (str === null || str === undefined) return 0
        let s = String(str).trim()
        if (!s || s === '-' || s === '—' || s === '–' || s === 'N/A' || s === 'null') return 0

        let isNegative = false
        if (s.startsWith('(') && s.endsWith(')')) {
          isNegative = true
          s = s.slice(1, -1).trim()
        } else if (s.startsWith('-')) {
          isNegative = true
          s = s.slice(1).trim()
        }

        s = s.replace(/R\$/gi, '').replace(/[\s\u00A0%h+]/g, '')
        if (!s) return 0

        if (s.indexOf(',') !== -1 && s.indexOf('.') !== -1) {
          s = s.replace(/\./g, '').replace(/,/g, '.')
        } else if (s.indexOf(',') !== -1) {
          s = s.replace(/,/g, '.')
        } else if (s.indexOf('.') !== -1) {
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

      // Clientes removidos da operação nunca entram na matriz (ghost filter).
      // ATENÇÃO: Side3 Studio (cliente interno) NÃO é ghost — tem coluna
      // própria na aba "alocação time" e DEVE aparecer na matriz.
      const isInternalGhost = (name) => {
        const lower = normalizeHeader(name)
        if (lower === 'side3 studio' || lower === 'site3 studio') return false
        return (
          (lower.indexOf('site tr') === 0 && lower.indexOf('studio') === -1) ||
          lower === 'site tres' ||
          lower === 'site tres studio'
        )
      }

      const fetchAllocationCsv = () => {
        const candidates = [ALLOCATION_TAB_NAME, 'Alocação Time', 'Alocação time', 'ALOCAÇÃO TIME']
        let lastStatus = 0
        for (let i = 0; i < candidates.length; i++) {
          const candidate = candidates[i]
          try {
            const res = $http.send({
              url: allocationFetchUrl(candidate),
              method: 'GET',
              headers: {
                'User-Agent': 'Mozilla/5.0 (compatible; Side3DashboardSync/1.0)',
                'Cache-Control': 'no-cache, no-store, must-revalidate',
              },
              timeout: 25,
            })
            lastStatus = res.statusCode
            if (res.statusCode === 200 && res.raw && String(res.raw).length > 20) {
              console.log('[AllocSync] Aba correspondente: "' + candidate + '"')
              return String(res.raw)
            }
            console.log('[AllocSync] Aba "' + candidate + '" retornou status ' + res.statusCode)
          } catch (err) {
            console.log('[AllocSync] Erro ao buscar aba "' + candidate + '":', err)
          }
        }
        console.log(
          '[AllocSync] Não foi possível ler a aba de alocação; último status:',
          lastStatus,
        )
        return null
      }

      const isNonClientHeader = (header) => {
        const norm = normalizeHeader(header)
        if (!norm) return true
        if (norm === 'colaborador' || norm === 'pessoa' || norm === 'membro' || norm === 'equipe')
          return true
        if (norm.indexOf('total') === 0) return true
        if (norm === 'ocupacao' || norm === 'capacidade') return true
        if (norm === 'funcao' || norm === 'cargo' || norm === 'papel' || norm === 'vinculo')
          return true
        return false
      }

      const isMemberRow = (firstCol) => {
        if (!firstCol) return false
        const norm = normalizeHeader(firstCol)
        if (norm === 'colaborador' || norm === 'pessoa' || norm === 'membro' || norm === 'equipe')
          return false
        if (norm.indexOf('total') === 0) return false
        if (norm.indexOf('alocacao') === 0) return false
        return true
      }

      const runAllocationSync = () => {
        const csv = fetchAllocationCsv()
        if (!csv) {
          throw new Error('Não foi possível ler a aba "' + ALLOCATION_TAB_NAME + '" da planilha')
        }

        const rows = parseCSVRows(csv)
        if (rows.length < 2) {
          throw new Error('Aba "alocação time" vazia ou sem dados suficientes')
        }

        // O cabeçalho pode ter "Colaborador" em qualquer coluna inicial — nesta
        // aba existe um ID numérico na coluna A e o NOME fica na coluna B.
        // Abaixo do bloco de HORAS existe um segundo bloco de CUSTO (R$) que
        // NUNCA deve ser lido como horas.
        let headerRowIdx = -1
        let memberCol = 0
        for (let r = 0; r < Math.min(rows.length, 10); r++) {
          for (let c = 0; c < Math.min(rows[r].length, 4); c++) {
            const normC = normalizeHeader(rows[r][c])
            if (
              ['colaborador', 'pessoa', 'membro', 'equipe', 'colaboradores'].indexOf(normC) !== -1
            ) {
              headerRowIdx = r
              memberCol = c
              break
            }
          }
          if (headerRowIdx !== -1) break
        }
        if (headerRowIdx === -1) {
          headerRowIdx = 0
          memberCol = 0
          console.log(
            '[AllocSync] Rótulo de pessoas não encontrado; assumindo primeira linha:',
            JSON.stringify(rows[0]),
          )
        }

        const headerRow = rows[headerRowIdx]
        console.log(
          '[AllocSync] Linha de cabeçalho (' + headerRowIdx + ', colMembro=' + memberCol + '):',
          JSON.stringify(headerRow),
        )

        // Colunas de cliente DINÂMICAS (podem estar em D–J, O, P, Z…), sempre
        // DEPOIS da coluna do nome da pessoa
        const clientCols = []
        for (let c = memberCol + 1; c < headerRow.length; c++) {
          const header = (headerRow[c] || '').trim()
          if (!isNonClientHeader(header) && !isInternalGhost(header)) {
            clientCols.push({ col: c, name: header })
          }
        }
        console.log(
          '[AllocSync] Colunas de cliente (' + clientCols.length + '):',
          JSON.stringify(clientCols.map((x) => x.name)),
        )
        if (clientCols.length === 0) {
          throw new Error('Nenhuma coluna de cliente encontrada na aba "alocação time"')
        }

        const pairs = []
        for (let r = headerRowIdx + 1; r < rows.length; r++) {
          const line = rows[r]
          const memberRaw = (line[memberCol] || '').trim()
          const memberNorm = normalizeHeader(memberRaw)
          // Fim do bloco de HORAS: linha de total ou início do bloco de CUSTO
          if (
            memberNorm.indexOf('total') !== -1 ||
            memberNorm.indexOf('custo') !== -1 ||
            memberNorm === 'colaborador'
          ) {
            break
          }
          // Nome da pessoa nunca é numérico (a aba tem ID numérico na coluna A)
          if (!memberRaw || /^\d+([.,]\d+)?$/.test(memberRaw)) continue
          for (let i = 0; i < clientCols.length; i++) {
            const cc = clientCols[i]
            const rawStr = String(line[cc.col] ?? '').trim()
            if (rawStr === '') continue
            // Célula em R$ pertence ao bloco de custo — nunca é hora
            if (rawStr.indexOf('R$') !== -1) continue
            const hours = parseNum(rawStr)
            if (hours === 0) continue
            // Plausibilidade: ninguém aloca mais que ~2,5x a maior capacidade (160h)
            if (hours > 400) continue
            pairs.push({ member: memberRaw, client: cc.name, hours: hours })
          }
        }
        console.log('[AllocSync] Pares a gravar:', pairs.length)

        // Upsert por member+client (índice único idx_alloc_member_client
        // impede duplicação entre sincronizações)
        const col = $app.findCollectionByNameOrId('team_allocation')
        const clientOrderByName = {}
        for (let i = 0; i < clientCols.length; i++) {
          clientOrderByName[normalizeHeader(clientCols[i].name)] = i + 1
        }

        const keptIds = []
        for (let i = 0; i < pairs.length; i++) {
          const p = pairs[i]
          let rec = null
          try {
            const matched = $app.findRecordsByFilter(
              'team_allocation',
              'member = {:m} && client = {:c}',
              '',
              1,
              0,
              { m: p.member, c: p.client },
            )
            if (matched && matched.length > 0) rec = matched[0]
          } catch (_) {
            rec = null
          }
          if (!rec) {
            rec = new Record(col)
            rec.set('member', p.member)
            rec.set('client', p.client)
          }
          rec.set('hours', p.hours)
          rec.set('order_index', i + 1)
          rec.set('client_order', clientOrderByName[normalizeHeader(p.client)] || 999)
          $app.save(rec)
          keptIds.push(rec.id)
        }

        // ESPELHAMENTO: apaga todo registro ausente da planilha (ghost filter)
        const existing = $app.findRecordsByFilter('team_allocation', '', '', 500, 0)
        let deleted = 0
        for (let i = 0; i < existing.length; i++) {
          const er = existing[i]
          if (keptIds.indexOf(er.id) === -1) {
            $app.delete(er)
            deleted++
          }
        }
        console.log(
          '[AllocSync] Matriz espelhada:',
          keptIds.length,
          'registros mantidos,',
          deleted,
          'órfãos apagados',
        )

        return keptIds.length
      }

      const allocCount = runAllocationSync()
      console.log('[HourlySync] Matriz de alocação sincronizada:', allocCount, 'registros')
    } catch (allocErr) {
      console.log('[HourlySync] Erro no sync da matriz de alocação:', allocErr)
    }

    // ============ SYNC PRINCIPAL (KPIs, clientes, equipe, pipeline) ============
    // Cache-buster no final da URL: o Google entrega CSV obsoleto (até ~1h)
    // para URLs repetidas, o que deixava o sync um ciclo inteiro para trás.
    const MAIN_SHEET_URL =
      'https://docs.google.com/spreadsheets/d/1sF4Q2HmFtfhdHPw1qXv0HjcZDouNJTE4/gviz/tq?tqx=out:csv&headers=0&sid=' +
      Math.floor(Date.now() / 60000)

    const parseCSVRows2 = (text) => {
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

    const parseNum2 = (str) => {
      if (str === null || str === undefined) return 0
      let s = String(str).trim()
      if (!s || s === '-' || s === '—' || s === '–' || s === 'N/A' || s === 'null') return 0

      let isNegative = false
      if (s.startsWith('(') && s.endsWith(')')) {
        isNegative = true
        s = s.slice(1, -1).trim()
      } else if (s.startsWith('-')) {
        isNegative = true
        s = s.slice(1).trim()
      }

      s = s.replace(/R\$/gi, '').replace(/[\s\u00A0%h+]/g, '')
      if (!s) return 0

      if (s.indexOf(',') !== -1 && s.indexOf('.') !== -1) {
        s = s.replace(/\./g, '').replace(/,/g, '.')
      } else if (s.indexOf(',') !== -1) {
        s = s.replace(/,/g, '.')
      } else if (s.indexOf('.') !== -1) {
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

    const normalizeHeader2 = (h) => {
      if (!h) return ''
      return String(h)
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim()
    }

    const isInternalGhost2 = (name) => {
      const lower = normalizeHeader2(name)
      return (
        lower === 'site3 studio' ||
        lower === 'side3 studio' ||
        lower === 'site tres studio' ||
        lower.indexOf('site tr') === 0
      )
    }

    const res = $http.send({
      url: MAIN_SHEET_URL,
      method: 'GET',
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; Side3DashboardSync/1.0)',
        'Cache-Control': 'no-cache, no-store, must-revalidate',
      },
      timeout: 25,
    })

    if (res.statusCode !== 200) {
      throw new Error('Falha ao acessar planilha Google Sheets (' + res.statusCode + ')')
    }

    const raw = res.raw || ''
    if (!raw || raw.length < 50) {
      throw new Error('Planilha retornou dados vazios')
    }

    const rows = parseCSVRows2(raw)
    console.log('[HourlySync] Total de linhas lidas:', rows.length)

    let currentSection = 0 // 0=kpi, 1=clientes, 2=equipe, 3=pipeline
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
    let sheetRevenueTotal = 0
    let sheetCostTotal = 0
    let sheetEbitdaTotal = 0
    let sheetCostFromBanner = 0
    // Custo fixo (E23 da aba "Equipe & Custo-Hora").
    let sheetFixedCost = 0
    // REGRA OFICIAL do dono (bug C5): Folha = célula E19 e Custo fixo = E23
    // da aba "Equipe & Custo-Hora"; o Custo Operacional Total (C5 da aba
    // "Dashboard Executivo") = E19 + E23. Lê as duas células DIRETO da aba —
    // nunca da resolução de rótulos do banner (que pegava o faturamento).
    let folhaE19 = 0
    let fixoE23 = 0
    try {
      const costTabCandidates = [
        'Equipe & Custo-Hora',
        'Equipe & Custo Hora',
        'Equipe e Custo-Hora',
        'Equipe e Custo Hora',
        'Equipe  Custo-Hora',
      ]
      let costCsv = null
      for (let i = 0; i < costTabCandidates.length; i++) {
        try {
          const rCost = $http.send({
            url:
              'https://docs.google.com/spreadsheets/d/1sF4Q2HmFtfhdHPw1qXv0HjcZDouNJTE4/gviz/tq?tqx=out:csv&headers=0&sheet=' +
              encodeURIComponent(costTabCandidates[i]) +
              '&sid=' +
              Math.floor(Date.now() / 60000),
            method: 'GET',
            headers: {
              'User-Agent': 'Mozilla/5.0 (compatible; Side3DashboardSync/1.0)',
              'Cache-Control': 'no-cache, no-store, must-revalidate',
            },
            timeout: 25,
          })
          if (rCost.statusCode === 200 && rCost.raw && String(rCost.raw).length > 20) {
            costCsv = String(rCost.raw)
            console.log('[CostSync] Aba correspondente: "' + costTabCandidates[i] + '"')
            break
          }
          console.log(
            '[CostSync] Aba "' + costTabCandidates[i] + '" retornou status ' + rCost.statusCode,
          )
        } catch (cErr) {
          console.log('[CostSync] Erro ao buscar aba "' + costTabCandidates[i] + '":', cErr)
        }
      }
      if (costCsv) {
        const costRows = parseCSVRows2(costCsv)
        // Primeiro por RÓTULO da linha (folha / total equipe / fixo), depois
        // por POSIÇÃO (E19 = linha 19, E23 = linha 23; coluna E = índice 4).
        for (let r = 0; r < costRows.length; r++) {
          const lineTxt = normalizeHeader2((costRows[r] || []).join(' '))
          if (lineTxt.indexOf('folha') !== -1 || lineTxt.indexOf('total equipe') !== -1) {
            const v = parseNum2(String((costRows[r] || [])[4] ?? '').trim())
            if (v > 1000 && v < 300000) folhaE19 = v
          }
          if (lineTxt.indexOf('fixo') !== -1) {
            const v = parseNum2(String((costRows[r] || [])[4] ?? '').trim())
            if (v > 0 && v < 30000) fixoE23 = v
          }
        }
        if (!(folhaE19 > 0)) {
          folhaE19 = parseNum2(String((costRows[18] || [])[4] ?? '').trim())
        }
        if (!(fixoE23 > 0)) {
          fixoE23 = parseNum2(String((costRows[22] || [])[4] ?? '').trim())
        }
        console.log('[CostSync] Folha E19=' + folhaE19 + ' | Fixo E23=' + fixoE23)
      } else {
        console.log('[CostSync] Aba "Equipe & Custo-Hora" não encontrada; usando fallback')
      }
    } catch (costErr) {
      console.log('[CostSync] Erro ao ler E19/E23:', costErr)
    }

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

      // SEÇÃO 0: BANNER DE KPIs
      if (currentSection === 0) {
        const lineText = line.join(' ')
        if (
          lineText.indexOf('R$') !== -1 ||
          lineText.indexOf('%') !== -1 ||
          lineText.indexOf('Folha') !== -1 ||
          lineText.indexOf('Fixo') !== -1
        ) {
          for (let c = 0; c < line.length; c++) {
            const v = (line[c] || '').trim()
            if (!v || v === 'R$' || v === '%') continue

            // Resolução DETERMINÍSTICA do rótulo (bug do custo = faturamento):
            // procura um rótulo com palavra-chave CONHECIDA do banner nas
            // linhas r-1/r-2 e colunas c, c-1, c-2 — nunca aceita o primeiro
            // texto não-vazio (isso fazia o custo cair na célula de
            // faturamento e gravar 119.432 como custo).
            let labelFound = ''
            for (let rowBack = 1; rowBack <= 2; rowBack++) {
              if (r - rowBack < 0) break
              const checkRow = rows[r - rowBack]
              for (let colOffset = 0; colOffset <= 2; colOffset++) {
                const targetCol = c - colOffset
                if (targetCol < 0 || !checkRow[targetCol]) continue
                const candidate = normalizeHeader2(checkRow[targetCol])
                if (candidate.length <= 2) continue
                if (
                  candidate.indexOf('faturamento') !== -1 ||
                  candidate.indexOf('custo') !== -1 ||
                  candidate.indexOf('ebitda') !== -1 ||
                  candidate.indexOf('margem') !== -1 ||
                  candidate.indexOf('ocupacao') !== -1 ||
                  candidate.indexOf('pipeline') !== -1 ||
                  candidate.indexOf('folha') !== -1 ||
                  candidate.indexOf('fixo') !== -1
                ) {
                  labelFound = candidate
                  break
                }
              }
              if (labelFound) break
            }

            const valNum = parseNum2(v)
            // O fixo (E23) é pequeno (~4k) — a FOLHA (E19, ~53.8k) nunca é fixo.
            if (labelFound.indexOf('folha') !== -1 && sheetFixedCost === 0) {
              if (valNum > 0 && valNum < 20000) sheetFixedCost = valNum
            } else if (labelFound.indexOf('faturamento') !== -1) {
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

      // SEÇÃO 1: CLIENTES
      if (currentSection === 1) {
        if (sectionHeaders.length === 0) {
          if (firstCol.toLowerCase() === 'cliente') {
            sectionHeaders = line.map((h) => (h || '').trim())
            continue
          }
        }
        if (firstCol === 'Cliente' || firstCol === '') continue

        // Linha "TOTAL CONTRATOS": guarda os totais OFICIAIS da planilha e
        // fecha a seção de clientes — nada depois dela é cliente.
        // (As colunas de valores NÃO têm cabeçalho na tabela — pegamos o
        // faturamento como o primeiro número > 0 da linha, com fallback
        // posicional defensivo.)
        if (firstCol.toUpperCase().indexOf('TOTAL') !== -1) {
          if (firstCol.toUpperCase().indexOf('CONTRATOS') !== -1) {
            for (let c = 1; c < line.length; c++) {
              const v = parseNum2(line[c])
              if (v === 0) continue
              if (sheetRevenueTotal === 0 && v > 0) {
                sheetRevenueTotal = v
                continue
              }
              const header = normalizeHeader2(sectionHeaders[c] || '')
              if (header.indexOf('hora') !== -1) {
                // (não usado nos totais do painel)
              } else if (header.indexOf('custo') !== -1) {
                sheetCostTotal = v
              } else if (header.indexOf('ebitda') !== -1 || header.indexOf('operacional') !== -1) {
                sheetEbitdaTotal = v
              }
            }
          }
          currentSection = 99
          continue
        }

        let clientName = firstCol
        const scope = line[1] || ''
        const rev = parseNum2(line[2])
        const hours = parseNum2(line[3])
        const allocCost = parseNum2(line[4])
        const marginR = parseNum2(line[5])
        const marginP = parseNum2(line[6])
        let rawStatus = (line[7] || '').trim()

        let isAtivo = false
        let finalStatus = 'Ativo'

        const normStatus = normalizeHeader2(rawStatus)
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

        const normClient = normalizeHeader2(clientName)
        // Mantém o nome exato da planilha ("Aerooh"), sem renomear.
        const isTargetClient =
          normClient === 'airo' || normClient === 'aerooh' || normClient === 'airoh'
        if (isTargetClient) {
          clientName = 'Aerooh'
          if (rev > 0) {
            isAtivo = true
            finalStatus = 'Ativo'
          }
        }

        if (normStatus === '' && rev > 0) {
          isAtivo = true
          finalStatus = 'Ativo'
        }

        // Cliente da OPERAÇÃO INTERNA (Side3 Studio): entra SEMPRE, mesmo sem
        // contrato/status na planilha — aparece com faturamento R$0, custo,
        // horas e margem negativa. Não é contrato, então não conta em
        // activeCount nem soma nos totais do painel.
        if (isInternalGhost2(clientName)) {
          finalStatus = 'Interno'
          // passa pelo filtro abaixo: está dentro da faixa de clientes da
          // planilha (entre a linha 6 e TOTAL CONTRATOS)
          isAtivo = true
        }

        // Clientes removidos/inativos na planilha NÃO entram (o interno é a
        // única exceção — ele existe dentro da faixa de clientes da planilha).
        if (!isAtivo) {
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

      // SEÇÃO 2: EQUIPE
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
        const salary = parseNum2(line[2])
        const capHours = parseNum2(line[3])
        const hourlyCost = parseNum2(line[4])
        const allocHours = parseNum2(line[5])
        const occPct = parseNum2(line[6])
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

      // SEÇÃO 3: PIPELINE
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
        const prevValue = parseNum2(line[2])
        const prob = parseNum2(line[3])
        const pondValue = parseNum2(line[4])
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

    // Espelhamento: remove clientes/equipe/pipeline que saíram da planilha
    try {
      const existingClients = $app.findRecordsByFilter('clients_revenue', '', '', 500, 0)
      for (let i = 0; i < existingClients.length; i++) {
        const ec = existingClients[i]
        // Cliente interno (Side3 Studio) entra na lista importada como os
        // demais — só sai se deixar de existir na planilha.
        if (importedClientIds.length === 0 || importedClientIds.indexOf(ec.id) === -1) {
          $app.delete(ec)
        }
      }
    } catch (cleanErr) {
      console.log('[HourlySync] Erro ao remover clientes órfãos:', cleanErr)
    }

    try {
      const existingTeam = $app.findRecordsByFilter('team_occupation', '', '', 500, 0)
      for (let i = 0; i < existingTeam.length; i++) {
        const et = existingTeam[i]
        if (importedTeamIds.length === 0 || importedTeamIds.indexOf(et.id) === -1) {
          $app.delete(et)
        }
      }
    } catch (cleanErr) {
      console.log('[HourlySync] Erro ao remover equipe órfã:', cleanErr)
    }

    try {
      const existingPipe = $app.findRecordsByFilter('pipeline_opportunities', '', '', 500, 0)
      for (let i = 0; i < existingPipe.length; i++) {
        const ep = existingPipe[i]
        if (importedPipeIds.length === 0 || importedPipeIds.indexOf(ep.id) === -1) {
          $app.delete(ep)
        }
      }
    } catch (cleanErr) {
      console.log('[HourlySync] Erro ao remover pipeline órfão:', cleanErr)
    }

    // Cálculos dinâmicos de fallback e sanidade contra os registros do banco
    const allClients = $app.findRecordsByFilter('clients_revenue', '', '', 200, 0)
    let calcRev = 0
    let activeCount = 0
    for (let i = 0; i < allClients.length; i++) {
      const c = allClients[i]
      if (c.getString('status') === 'Ativo') {
        calcRev += c.getFloat('revenue') || 0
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

    // Fallbacks de sanidade
    if (monthlyRevenue <= 0 || (calcRev > 1000 && monthlyRevenue < 1000)) {
      monthlyRevenue = calcRev
    }
    // Faturamento/EBITDA/CUSTO: a linha "TOTAL CONTRATOS" e o BANNER de KPIs
    // da planilha são a FONTE OFICIAL — nunca recalculamos somando clientes
    // (evita dupla contagem com o cliente interno Side3 Studio).
    if (sheetRevenueTotal > 0) monthlyRevenue = sheetRevenueTotal
    // REGRA OFICIAL (definida pelo usuário): o Custo Operacional Total da
    // agência é a célula C5 da aba "Dashboard Executivo" (banner
    // "CUSTO EQUIPE + FIXO"), já lido do banner acima. Fallback: Folha (E19,
    // TOTAL EQUIPE = soma dos salários da equipe) + Custo fixo (E23 = 4.000).
    // NUNCA somar "Clientes & Faturamento" F6:F17 nem "Alocação Time" K40 —
    // isso é custo das horas alocadas, não o custo da agência. Não existe
    // mais taxa de overhead (o antigo "+6125" gravava 59.925 por engano).
    // (bug já ocorrido).
    let folhaOficial = folhaE19
    if (!(folhaOficial > 1000) || folhaOficial > 300000) {
      folhaOficial = Math.round(calcSalary) // fallback: TOTAL EQUIPE da aba Equipe
    }
    let fixoOficial = fixoE23
    if (!(fixoOficial > 0) || fixoOficial >= folhaOficial || fixoOficial > 30000) {
      fixoOficial = 4000 // fallback: E23
    }
    sheetFixedCost = fixoOficial
    totalCost = Math.round((folhaOficial + fixoOficial) * 100) / 100
    // EBITDA oficial = Faturamento − Custo Operacional Total (C5), exato.
    if (monthlyRevenue > 0 && totalCost > 0) {
      ebitdaMargin = Math.round((monthlyRevenue - totalCost) * 100) / 100
    } else if (sheetEbitdaTotal > 1000) {
      ebitdaMargin = sheetEbitdaTotal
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
      '[HourlySync] Métricas resolvidas (custo C5 = folha E19 + fixo E23): Revenue=' +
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

    // Salva dashboard_metrics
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
    mRec.set('payroll_cost', Math.round(calcSalary)) // E19 — folha (TOTAL EQUIPE)
    mRec.set(
      'fixed_cost',
      sheetFixedCost > 0 ? sheetFixedCost : Math.round((totalCost - calcSalary) * 100) / 100,
    ) // E23 — custo fixo, preferido do banner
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

    console.log(
      '[HourlySync] Sync concluído em ' +
        new Date().toISOString() +
        ' — clientes=' +
        importedClientIds.length +
        ' equipe=' +
        importedTeamIds.length +
        ' pipeline=' +
        importedPipeIds.length,
    )
  } catch (err) {
    console.log('[HourlySync] Erro durante o sync:', err)
  }
})

// ---------------------------------------------------------------------------
// HANDLER 2: ROTA MANUAL /sync-now — botão "Atualizar planilha"
// (mesma lógica inline do cron: nada pode ser compartilhado entre handlers)
// ---------------------------------------------------------------------------

routerAdd(
  'POST',
  '/backend/v1/dashboard/sync-now',
  (e) => {
    try {
      let allocCount = 0
      let allocError = null
      try {
        const SHEET_ID = '1sF4Q2HmFtfhdHPw1qXv0HjcZDouNJTE4'
        const ALLOCATION_TAB_NAME = 'alocação time'
        const allocationFetchUrl = (encodedTab) =>
          'https://docs.google.com/spreadsheets/d/' +
          SHEET_ID +
          '/gviz/tq?tqx=out:csv&sheet=' +
          encodeURIComponent(encodedTab)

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
          if (str === null || str === undefined) return 0
          let s = String(str).trim()
          if (!s || s === '-' || s === '—' || s === '–' || s === 'N/A' || s === 'null') return 0

          let isNegative = false
          if (s.startsWith('(') && s.endsWith(')')) {
            isNegative = true
            s = s.slice(1, -1).trim()
          } else if (s.startsWith('-')) {
            isNegative = true
            s = s.slice(1).trim()
          }

          s = s.replace(/R\$/gi, '').replace(/[\s\u00A0%h+]/g, '')
          if (!s) return 0

          if (s.indexOf(',') !== -1 && s.indexOf('.') !== -1) {
            s = s.replace(/\./g, '').replace(/,/g, '.')
          } else if (s.indexOf(',') !== -1) {
            s = s.replace(/,/g, '.')
          } else if (s.indexOf('.') !== -1) {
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

        // Clientes removidos da operação nunca entram na matriz (ghost filter).
        // ATENÇÃO: Side3 Studio (cliente interno) NÃO é ghost — tem coluna
        // própria na aba "alocação time" e DEVE aparecer na matriz.
        const isInternalGhost = (name) => {
          const lower = normalizeHeader(name)
          if (lower === 'side3 studio' || lower === 'site3 studio') return false
          return (
            (lower.indexOf('site tr') === 0 && lower.indexOf('studio') === -1) ||
            lower === 'site tres' ||
            lower === 'site tres studio'
          )
        }

        const fetchAllocationCsv = () => {
          const candidates = [
            ALLOCATION_TAB_NAME,
            'Alocação Time',
            'Alocação time',
            'ALOCAÇÃO TIME',
          ]
          let lastStatus = 0
          for (let i = 0; i < candidates.length; i++) {
            const candidate = candidates[i]
            try {
              const res = $http.send({
                url: allocationFetchUrl(candidate),
                method: 'GET',
                headers: {
                  'User-Agent': 'Mozilla/5.0 (compatible; Side3DashboardSync/1.0)',
                  'Cache-Control': 'no-cache, no-store, must-revalidate',
                },
                timeout: 25,
              })
              lastStatus = res.statusCode
              if (res.statusCode === 200 && res.raw && String(res.raw).length > 20) {
                console.log('[AllocSync] Aba correspondente: "' + candidate + '"')
                return String(res.raw)
              }
              console.log('[AllocSync] Aba "' + candidate + '" retornou status ' + res.statusCode)
            } catch (err) {
              console.log('[AllocSync] Erro ao buscar aba "' + candidate + '":', err)
            }
          }
          console.log(
            '[AllocSync] Não foi possível ler a aba de alocação; último status:',
            lastStatus,
          )
          return null
        }

        const isNonClientHeader = (header) => {
          const norm = normalizeHeader(header)
          if (!norm) return true
          if (norm === 'colaborador' || norm === 'pessoa' || norm === 'membro' || norm === 'equipe')
            return true
          if (norm.indexOf('total') === 0) return true
          if (norm === 'ocupacao' || norm === 'capacidade') return true
          if (norm === 'funcao' || norm === 'cargo' || norm === 'papel' || norm === 'vinculo')
            return true
          return false
        }

        const isMemberRow = (firstCol) => {
          if (!firstCol) return false
          const norm = normalizeHeader(firstCol)
          if (norm === 'colaborador' || norm === 'pessoa' || norm === 'membro' || norm === 'equipe')
            return false
          if (norm.indexOf('total') === 0) return false
          if (norm.indexOf('alocacao') === 0) return false
          return true
        }

        const runAllocationSync = () => {
          const csv = fetchAllocationCsv()
          if (!csv) {
            throw new Error('Não foi possível ler a aba "' + ALLOCATION_TAB_NAME + '" da planilha')
          }

          const rows = parseCSVRows(csv)
          if (rows.length < 2) {
            throw new Error('Aba "alocação time" vazia ou sem dados suficientes')
          }

          // O cabeçalho pode ter "Colaborador" em qualquer coluna inicial —
          // nesta aba existe um ID numérico na coluna A e o NOME fica na B.
          // Abaixo do bloco de HORAS existe um segundo bloco de CUSTO (R$)
          // que NUNCA deve ser lido como horas.
          let headerRowIdx = -1
          let memberCol = 0
          for (let r = 0; r < Math.min(rows.length, 10); r++) {
            for (let c = 0; c < Math.min(rows[r].length, 4); c++) {
              const normC = normalizeHeader(rows[r][c])
              if (
                ['colaborador', 'pessoa', 'membro', 'equipe', 'colaboradores'].indexOf(normC) !== -1
              ) {
                headerRowIdx = r
                memberCol = c
                break
              }
            }
            if (headerRowIdx !== -1) break
          }
          if (headerRowIdx === -1) {
            headerRowIdx = 0
            memberCol = 0
            console.log(
              '[AllocSync] Rótulo de pessoas não encontrado; assumindo primeira linha:',
              JSON.stringify(rows[0]),
            )
          }

          const headerRow = rows[headerRowIdx]
          console.log(
            '[AllocSync] Linha de cabeçalho (' + headerRowIdx + ', colMembro=' + memberCol + '):',
            JSON.stringify(headerRow),
          )

          // Colunas de cliente DINÂMICAS (podem estar em D–J, O, P, Z…),
          // sempre DEPOIS da coluna do nome da pessoa
          const clientCols = []
          for (let c = memberCol + 1; c < headerRow.length; c++) {
            const header = (headerRow[c] || '').trim()
            if (!isNonClientHeader(header) && !isInternalGhost(header)) {
              clientCols.push({ col: c, name: header })
            }
          }
          console.log(
            '[AllocSync] Colunas de cliente (' + clientCols.length + '):',
            JSON.stringify(clientCols.map((x) => x.name)),
          )
          if (clientCols.length === 0) {
            throw new Error('Nenhuma coluna de cliente encontrada na aba "alocação time"')
          }

          const pairs = []
          for (let r = headerRowIdx + 1; r < rows.length; r++) {
            const line = rows[r]
            const memberRaw = (line[memberCol] || '').trim()
            const memberNorm = normalizeHeader(memberRaw)
            // Fim do bloco de HORAS: linha de total ou início do bloco de CUSTO
            if (
              memberNorm.indexOf('total') !== -1 ||
              memberNorm.indexOf('custo') !== -1 ||
              memberNorm === 'colaborador'
            ) {
              break
            }
            // Nome da pessoa nunca é numérico (a aba tem ID na coluna A)
            if (!memberRaw || /^\d+([.,]\d+)?$/.test(memberRaw)) continue
            for (let i = 0; i < clientCols.length; i++) {
              const cc = clientCols[i]
              const rawStr = String(line[cc.col] ?? '').trim()
              if (rawStr === '') continue
              // Célula em R$ pertence ao bloco de custo — nunca é hora
              if (rawStr.indexOf('R$') !== -1) continue
              const hours = parseNum(rawStr)
              if (hours === 0) continue
              // Plausibilidade: ninguém aloca mais que ~2,5x a maior capacidade
              if (hours > 400) continue
              pairs.push({ member: memberRaw, client: cc.name, hours: hours })
            }
          }
          console.log('[AllocSync] Pares a gravar:', pairs.length)

          const col = $app.findCollectionByNameOrId('team_allocation')
          const clientOrderByName = {}
          for (let i = 0; i < clientCols.length; i++) {
            clientOrderByName[normalizeHeader(clientCols[i].name)] = i + 1
          }

          const keptIds = []
          for (let i = 0; i < pairs.length; i++) {
            const p = pairs[i]
            let rec = null
            try {
              const matched = $app.findRecordsByFilter(
                'team_allocation',
                'member = {:m} && client = {:c}',
                '',
                1,
                0,
                { m: p.member, c: p.client },
              )
              if (matched && matched.length > 0) rec = matched[0]
            } catch (_) {
              rec = null
            }
            if (!rec) {
              rec = new Record(col)
              rec.set('member', p.member)
              rec.set('client', p.client)
            }
            rec.set('hours', p.hours)
            rec.set('order_index', i + 1)
            rec.set('client_order', clientOrderByName[normalizeHeader(p.client)] || 999)
            $app.save(rec)
            keptIds.push(rec.id)
          }

          const existing = $app.findRecordsByFilter('team_allocation', '', '', 500, 0)
          let deleted = 0
          for (let i = 0; i < existing.length; i++) {
            const er = existing[i]
            if (keptIds.indexOf(er.id) === -1) {
              $app.delete(er)
              deleted++
            }
          }
          console.log(
            '[AllocSync] Matriz espelhada:',
            keptIds.length,
            'registros mantidos,',
            deleted,
            'órfãos apagados',
          )

          return keptIds.length
        }

        allocCount = runAllocationSync()
      } catch (allocErr) {
        allocError = String(allocErr)
        console.log('[ManualSync] Erro no sync da matriz de alocação:', allocErr)
      }

      // ---- Sync principal (idêntico ao cron) ----
      const MAIN_SHEET_URL =
        'https://docs.google.com/spreadsheets/d/1sF4Q2HmFtfhdHPw1qXv0HjcZDouNJTE4/gviz/tq?tqx=out:csv&headers=0&sid=' +
        Math.floor(Date.now() / 60000)

      const parseCSVRows2 = (text) => {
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

      const parseNum2 = (str) => {
        if (str === null || str === undefined) return 0
        let s = String(str).trim()
        if (!s || s === '-' || s === '—' || s === '–' || s === 'N/A' || s === 'null') return 0

        let isNegative = false
        if (s.startsWith('(') && s.endsWith(')')) {
          isNegative = true
          s = s.slice(1, -1).trim()
        } else if (s.startsWith('-')) {
          isNegative = true
          s = s.slice(1).trim()
        }

        s = s.replace(/R\$/gi, '').replace(/[\s\u00A0%h+]/g, '')
        if (!s) return 0

        if (s.indexOf(',') !== -1 && s.indexOf('.') !== -1) {
          s = s.replace(/\./g, '').replace(/,/g, '.')
        } else if (s.indexOf(',') !== -1) {
          s = s.replace(/,/g, '.')
        } else if (s.indexOf('.') !== -1) {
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

      const normalizeHeader2 = (h) => {
        if (!h) return ''
        return String(h)
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .trim()
      }

      const isInternalGhost2 = (name) => {
        const lower = normalizeHeader2(name)
        return (
          lower === 'site3 studio' ||
          lower === 'side3 studio' ||
          lower === 'site tres studio' ||
          lower.indexOf('site tr') === 0
        )
      }

      const res2 = $http.send({
        url: MAIN_SHEET_URL,
        method: 'GET',
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; Side3DashboardSync/1.0)',
          'Cache-Control': 'no-cache, no-store, must-revalidate',
        },
        timeout: 25,
      })

      if (res2.statusCode !== 200) {
        throw new Error('Falha ao acessar planilha Google Sheets (' + res2.statusCode + ')')
      }

      const raw2 = res2.raw || ''
      if (!raw2 || raw2.length < 50) {
        throw new Error('Planilha retornou dados vazios')
      }

      const rows2 = parseCSVRows2(raw2)
      console.log('[ManualSync] Total de linhas lidas:', rows2.length)

      let currentSection = 0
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
      let sheetRevenueTotal = 0
      let sheetCostTotal = 0
      let sheetEbitdaTotal = 0
      // Custo fixo (E23 da aba "Equipe & Custo-Hora") — lido do banner,
      // linha logo abaixo do CUSTO EQUIPE + FIXO: "Folha R$ 53,8k + Fixo R$ 4,0k".
      let sheetFixedCost = 0
      // REGRA OFICIAL do dono (bug C5): Folha = E19, Fixo = E23, direto da aba.
      let folhaE19 = 0
      let fixoE23 = 0
      try {
        const costTabCandidates = [
          'Equipe & Custo-Hora',
          'Equipe & Custo Hora',
          'Equipe e Custo-Hora',
          'Equipe e Custo Hora',
          'Equipe  Custo-Hora',
        ]
        let costCsv = null
        for (let i = 0; i < costTabCandidates.length; i++) {
          try {
            const rCost = $http.send({
              url:
                'https://docs.google.com/spreadsheets/d/1sF4Q2HmFtfhdHPw1qXv0HjcZDouNJTE4/gviz/tq?tqx=out:csv&headers=0&sheet=' +
                encodeURIComponent(costTabCandidates[i]) +
                '&sid=' +
                Math.floor(Date.now() / 60000),
              method: 'GET',
              headers: {
                'User-Agent': 'Mozilla/5.0 (compatible; Side3DashboardSync/1.0)',
                'Cache-Control': 'no-cache, no-store, must-revalidate',
              },
              timeout: 25,
            })
            if (rCost.statusCode === 200 && rCost.raw && String(rCost.raw).length > 20) {
              costCsv = String(rCost.raw)
              console.log('[CostSync] Aba correspondente: "' + costTabCandidates[i] + '"')
              break
            }
            console.log(
              '[CostSync] Aba "' + costTabCandidates[i] + '" retornou status ' + rCost.statusCode,
            )
          } catch (cErr) {
            console.log('[CostSync] Erro ao buscar aba "' + costTabCandidates[i] + '":', cErr)
          }
        }
        if (costCsv) {
          const costRows = parseCSVRows2(costCsv)
          // Primeiro por RÓTULO da linha (folha / total equipe / fixo), depois
          // por POSIÇÃO (E19 = linha 19, E23 = linha 23; coluna E = índice 4).
          for (let r = 0; r < costRows.length; r++) {
            const lineTxt = normalizeHeader2((costRows[r] || []).join(' '))
            if (lineTxt.indexOf('folha') !== -1 || lineTxt.indexOf('total equipe') !== -1) {
              const v = parseNum2(String((costRows[r] || [])[4] ?? '').trim())
              if (v > 1000 && v < 300000) folhaE19 = v
            }
            if (lineTxt.indexOf('fixo') !== -1) {
              const v = parseNum2(String((costRows[r] || [])[4] ?? '').trim())
              if (v > 0 && v < 30000) fixoE23 = v
            }
          }
          if (!(folhaE19 > 0)) {
            folhaE19 = parseNum2(String((costRows[18] || [])[4] ?? '').trim())
          }
          if (!(fixoE23 > 0)) {
            fixoE23 = parseNum2(String((costRows[22] || [])[4] ?? '').trim())
          }
          console.log('[CostSync] Folha E19=' + folhaE19 + ' | Fixo E23=' + fixoE23)
        } else {
          console.log('[CostSync] Aba "Equipe & Custo-Hora" não encontrada; usando fallback')
        }
      } catch (costErr) {
        console.log('[CostSync] Erro ao ler E19/E23:', costErr)
      }

      for (let r = 0; r < rows2.length; r++) {
        const line = rows2[r]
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

        if (currentSection === 0) {
          const lineText = line.join(' ')
          if (
            lineText.indexOf('R$') !== -1 ||
            lineText.indexOf('%') !== -1 ||
            lineText.indexOf('Folha') !== -1 ||
            lineText.indexOf('Fixo') !== -1
          ) {
            for (let c = 0; c < line.length; c++) {
              const v = (line[c] || '').trim()
              if (!v || v === 'R$' || v === '%') continue

              // Resolução DETERMINÍSTICA do rótulo (bug do custo = faturamento):
              // procura um rótulo com palavra-chave CONHECIDA do banner nas
              // linhas r-1/r-2 e colunas c, c-1, c-2 — nunca o primeiro
              // texto não-vazio (isso fazia o custo cair na célula de
              // faturamento e gravar 119.432 como custo).
              let labelFound = ''
              for (let rowBack = 1; rowBack <= 2; rowBack++) {
                if (r - rowBack < 0) break
                const checkRow = rows2[r - rowBack]
                for (let colOffset = 0; colOffset <= 2; colOffset++) {
                  const targetCol = c - colOffset
                  if (targetCol < 0 || !checkRow[targetCol]) continue
                  const candidate = normalizeHeader2(checkRow[targetCol])
                  if (candidate.length <= 2) continue
                  if (
                    candidate.indexOf('faturamento') !== -1 ||
                    candidate.indexOf('custo') !== -1 ||
                    candidate.indexOf('ebitda') !== -1 ||
                    candidate.indexOf('margem') !== -1 ||
                    candidate.indexOf('ocupacao') !== -1 ||
                    candidate.indexOf('pipeline') !== -1 ||
                    candidate.indexOf('folha') !== -1 ||
                    candidate.indexOf('fixo') !== -1
                  ) {
                    labelFound = candidate
                    break
                  }
                }
                if (labelFound) break
              }

              const valNum = parseNum2(v)
              // O fixo (E23) é pequeno (~4k) — a FOLHA (E19, ~53.8k) nunca é fixo.
              if (labelFound.indexOf('folha') !== -1 && sheetFixedCost === 0) {
                if (valNum > 0 && valNum < 20000) sheetFixedCost = valNum
              } else if (labelFound.indexOf('faturamento') !== -1) {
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

        if (currentSection === 1) {
          if (sectionHeaders.length === 0) {
            if (firstCol.toLowerCase() === 'cliente') {
              sectionHeaders = line.map((h) => (h || '').trim())
              continue
            }
          }
          if (firstCol === 'Cliente' || firstCol === '') continue

          // Linha "TOTAL CONTRATOS": guarda os totais OFICIAIS da planilha e
          // fecha a seção de clientes — nada depois dela é cliente.
          // (As colunas de valores NÃO têm cabeçalho na tabela — pegamos o
          // faturamento como o primeiro número > 0 da linha, com fallback
          // posicional defensivo.)
          if (firstCol.toUpperCase().indexOf('TOTAL') !== -1) {
            if (firstCol.toUpperCase().indexOf('CONTRATOS') !== -1) {
              for (let c = 1; c < line.length; c++) {
                const v = parseNum2(line[c])
                if (v === 0) continue
                if (sheetRevenueTotal === 0 && v > 0) {
                  sheetRevenueTotal = v
                  continue
                }
                const header = normalizeHeader2(sectionHeaders[c] || '')
                if (header.indexOf('hora') !== -1) {
                  // (não usado nos totais do painel)
                } else if (header.indexOf('custo') !== -1) {
                  sheetCostTotal = v
                } else if (
                  header.indexOf('ebitda') !== -1 ||
                  header.indexOf('operacional') !== -1
                ) {
                  sheetEbitdaTotal = v
                }
              }
            }
            currentSection = 99
            continue
          }

          let clientName = firstCol
          const scope = line[1] || ''
          const rev = parseNum2(line[2])
          const hours = parseNum2(line[3])
          const allocCost = parseNum2(line[4])
          const marginR = parseNum2(line[5])
          const marginP = parseNum2(line[6])
          let rawStatus = (line[7] || '').trim()

          let isAtivo = false
          let finalStatus = 'Ativo'

          const normStatus = normalizeHeader2(rawStatus)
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

          const normClient = normalizeHeader2(clientName)
          const isTargetClient =
            normClient === 'airo' || normClient === 'aerooh' || normClient === 'airoh'
          if (isTargetClient) {
            clientName = 'Aerooh'
            if (rev > 0) {
              isAtivo = true
              finalStatus = 'Ativo'
            }
          }

          if (normStatus === '' && rev > 0) {
            isAtivo = true
            finalStatus = 'Ativo'
          }

          // Cliente da OPERAÇÃO INTERNA (Side3 Studio): entra SEMPRE, mesmo sem
          // contrato/status na planilha — aparece com faturamento R$0, custo,
          // horas e margem negativa. Não é contrato, então não conta em
          // activeCount nem soma nos totais do painel.
          if (isInternalGhost2(clientName)) {
            finalStatus = 'Interno'
            // passa pelo filtro abaixo: está dentro da faixa de clientes da
            // planilha (entre a linha 6 e TOTAL CONTRATOS)
            isAtivo = true
          }

          // Clientes removidos/inativos na planilha NÃO entram (o interno é a
          // única exceção — ele existe dentro da faixa de clientes da planilha).
          if (!isAtivo) {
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
          const salary = parseNum2(line[2])
          const capHours = parseNum2(line[3])
          const hourlyCost = parseNum2(line[4])
          const allocHours = parseNum2(line[5])
          const occPct = parseNum2(line[6])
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
          const prevValue = parseNum2(line[2])
          const prob = parseNum2(line[3])
          const pondValue = parseNum2(line[4])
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

      // Espelhamento de clientes/equipe/pipeline
      try {
        const existingClients = $app.findRecordsByFilter('clients_revenue', '', '', 500, 0)
        for (let i = 0; i < existingClients.length; i++) {
          const ec = existingClients[i]
          // Cliente interno (Side3 Studio) entra na lista importada como os
          // demais — só sai se deixar de existir na planilha.
          if (importedClientIds.length === 0 || importedClientIds.indexOf(ec.id) === -1) {
            $app.delete(ec)
          }
        }
      } catch (cleanErr) {
        console.log('[ManualSync] Erro ao remover clientes órfãos:', cleanErr)
      }

      try {
        const existingTeam = $app.findRecordsByFilter('team_occupation', '', '', 500, 0)
        for (let i = 0; i < existingTeam.length; i++) {
          const et = existingTeam[i]
          if (importedTeamIds.length === 0 || importedTeamIds.indexOf(et.id) === -1) {
            $app.delete(et)
          }
        }
      } catch (cleanErr) {
        console.log('[ManualSync] Erro ao remover equipe órfã:', cleanErr)
      }

      try {
        const existingPipe = $app.findRecordsByFilter('pipeline_opportunities', '', '', 500, 0)
        for (let i = 0; i < existingPipe.length; i++) {
          const ep = existingPipe[i]
          if (importedPipeIds.length === 0 || importedPipeIds.indexOf(ep.id) === -1) {
            $app.delete(ep)
          }
        }
      } catch (cleanErr) {
        console.log('[ManualSync] Erro ao remover pipeline órfão:', cleanErr)
      }

      // Fallbacks e métricas
      const allClients = $app.findRecordsByFilter('clients_revenue', '', '', 200, 0)
      let calcRev = 0
      let activeCount = 0
      for (let i = 0; i < allClients.length; i++) {
        const c = allClients[i]
        if (c.getString('status') === 'Ativo') {
          calcRev += c.getFloat('revenue') || 0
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

      if (monthlyRevenue <= 0 || (calcRev > 1000 && monthlyRevenue < 1000)) {
        monthlyRevenue = calcRev
      }
      // Faturamento: a linha "TOTAL CONTRATOS" é a FONTE OFICIAL — nunca
      // recalculamos somando clientes (evita dupla contagem com Side3 Studio).
      if (sheetRevenueTotal > 0) monthlyRevenue = sheetRevenueTotal
      // REGRA OFICIAL (definida pelo usuário): o Custo Operacional Total da
      // agência = Folha (E19) + Custo fixo (E23), lidos DIRETO da aba
      // "Equipe & Custo-Hora" acima. NUNCA somar "Clientes & Faturamento"
      // F6:F17 nem "Alocação Time" K40 — isso é custo das horas alocadas,
      // não o custo da agência. Não existe mais taxa de overhead.
      // GUARDA FINAL: o custo total NUNCA é o valor do faturamento.
      let folhaOficial = folhaE19
      if (!(folhaOficial > 1000) || folhaOficial > 300000) {
        folhaOficial = Math.round(calcSalary) // fallback: TOTAL EQUIPE da aba Equipe
      }
      let fixoOficial = fixoE23
      if (!(fixoOficial > 0) || fixoOficial >= folhaOficial || fixoOficial > 30000) {
        fixoOficial = 4000 // fallback: E23
      }
      sheetFixedCost = fixoOficial
      totalCost = Math.round((folhaOficial + fixoOficial) * 100) / 100
      // EBITDA oficial = Faturamento − Custo Operacional Total (C5), exato.
      if (monthlyRevenue > 0 && totalCost > 0) {
        ebitdaMargin = Math.round((monthlyRevenue - totalCost) * 100) / 100
      } else if (sheetEbitdaTotal > 1000) {
        ebitdaMargin = sheetEbitdaTotal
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
      mRec.set('payroll_cost', Math.round(calcSalary)) // E19 — folha (TOTAL EQUIPE)
      mRec.set(
        'fixed_cost',
        sheetFixedCost > 0 ? sheetFixedCost : Math.round((totalCost - calcSalary) * 100) / 100,
      ) // E23 — custo fixo, preferido do banner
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

      console.log(
        '[ManualSync] Resolvido: Revenue=' +
          monthlyRevenue +
          ' Cost=' +
          totalCost +
          ' EBITDA=' +
          ebitdaMargin,
      )

      return e.json(200, {
        success: true,
        message: 'Sincronização concluída com sucesso',
        synced_at: new Date().toISOString(),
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
  // Sessão individual do DRE (JWT próprio, sub = dre_usuarios). O
  // $apis.requireAuth() nativo não reconhece esse token — validação manual
  // no formato que o JS SDK envia (token cru, sem "Bearer ").
  (e) => {
    const DRE_JWT_SECRET = $os.getenv('DRE_JWT_SECRET') || 'side3-dre-gerencial-v1'
    const header = String(e.request.header.get('Authorization') || '')
    const t = header.trim()
    const raw = t.startsWith('Bearer ') ? t.slice(7).trim() : t.indexOf(' ') === -1 ? t : ''
    if (!raw) {
      return e.json(401, { error: 'Sessão do DRE necessária' })
    }
    try {
      const payload = $security.parseJWT(raw, DRE_JWT_SECRET)
      if (!payload || !payload.sub || !payload.exp || payload.exp * 1000 < Date.now()) {
        return e.json(401, { error: 'Sessão do DRE necessária' })
      }
      e.next()
    } catch (_) {
      return e.json(401, { error: 'Sessão do DRE necessária' })
    }
  },
)

// ---------------------------------------------------------------------------
// HANDLER 3: BOOTSTRAP — popula a matriz logo após o deploy, sem esperar o
// cron. O sync é espelhamento idempotente, então rodar a cada boot é seguro.
// e.next() PRECISA ser a primeira declaração LITERAL do handler — o núcleo do
// app (incluindo o banco) só inicializa dentro dele.
// ---------------------------------------------------------------------------

onBootstrap((e) => {
  e.next()
  try {
    const SHEET_ID = '1sF4Q2HmFtfhdHPw1qXv0HjcZDouNJTE4'
    const ALLOCATION_TAB_NAME = 'alocação time'
    const allocationFetchUrl = (encodedTab) =>
      'https://docs.google.com/spreadsheets/d/' +
      SHEET_ID +
      '/gviz/tq?tqx=out:csv&sheet=' +
      encodeURIComponent(encodedTab)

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
      if (str === null || str === undefined) return 0
      let s = String(str).trim()
      if (!s || s === '-' || s === '—' || s === '–' || s === 'N/A' || s === 'null') return 0

      let isNegative = false
      if (s.startsWith('(') && s.endsWith(')')) {
        isNegative = true
        s = s.slice(1, -1).trim()
      } else if (s.startsWith('-')) {
        isNegative = true
        s = s.slice(1).trim()
      }

      s = s.replace(/R\$/gi, '').replace(/[\s\u00A0%h+]/g, '')
      if (!s) return 0

      if (s.indexOf(',') !== -1 && s.indexOf('.') !== -1) {
        s = s.replace(/\./g, '').replace(/,/g, '.')
      } else if (s.indexOf(',') !== -1) {
        s = s.replace(/,/g, '.')
      } else if (s.indexOf('.') !== -1) {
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

    // Clientes removidos da operação nunca entram na matriz (ghost filter).
    // ATENÇÃO: Side3 Studio (cliente interno) NÃO é ghost — tem coluna
    // própria na aba "alocação time" e DEVE aparecer na matriz.
    const isInternalGhost = (name) => {
      const lower = normalizeHeader(name)
      if (lower === 'side3 studio' || lower === 'site3 studio') return false
      return (
        (lower.indexOf('site tr') === 0 && lower.indexOf('studio') === -1) ||
        lower === 'site tres' ||
        lower === 'site tres studio'
      )
    }

    const fetchAllocationCsv = () => {
      const candidates = [ALLOCATION_TAB_NAME, 'Alocação Time', 'Alocação time', 'ALOCAÇÃO TIME']
      let lastStatus = 0
      for (let i = 0; i < candidates.length; i++) {
        const candidate = candidates[i]
        try {
          const res = $http.send({
            url: allocationFetchUrl(candidate),
            method: 'GET',
            headers: {
              'User-Agent': 'Mozilla/5.0 (compatible; Side3DashboardSync/1.0)',
              'Cache-Control': 'no-cache, no-store, must-revalidate',
            },
            timeout: 25,
          })
          lastStatus = res.statusCode
          if (res.statusCode === 200 && res.raw && String(res.raw).length > 20) {
            console.log('[AllocSync] Aba correspondente: "' + candidate + '"')
            return String(res.raw)
          }
          console.log('[AllocSync] Aba "' + candidate + '" retornou status ' + res.statusCode)
        } catch (err) {
          console.log('[AllocSync] Erro ao buscar aba "' + candidate + '":', err)
        }
      }
      console.log('[AllocSync] Não foi possível ler a aba de alocação; último status:', lastStatus)
      return null
    }

    const isNonClientHeader = (header) => {
      const norm = normalizeHeader(header)
      if (!norm) return true
      if (norm === 'colaborador' || norm === 'pessoa' || norm === 'membro' || norm === 'equipe')
        return true
      if (norm.indexOf('total') === 0) return true
      if (norm === 'ocupacao' || norm === 'capacidade') return true
      if (norm === 'funcao' || norm === 'cargo' || norm === 'papel' || norm === 'vinculo')
        return true
      return false
    }

    const isMemberRow = (firstCol) => {
      if (!firstCol) return false
      const norm = normalizeHeader(firstCol)
      if (norm === 'colaborador' || norm === 'pessoa' || norm === 'membro' || norm === 'equipe')
        return false
      if (norm.indexOf('total') === 0) return false
      if (norm.indexOf('alocacao') === 0) return false
      return true
    }

    const runAllocationSync = () => {
      const csv = fetchAllocationCsv()
      if (!csv) {
        throw new Error('Não foi possível ler a aba "' + ALLOCATION_TAB_NAME + '" da planilha')
      }

      const rows = parseCSVRows(csv)
      if (rows.length < 2) {
        throw new Error('Aba "alocação time" vazia ou sem dados suficientes')
      }

      // O cabeçalho pode ter "Colaborador" em qualquer coluna inicial — nesta
      // aba existe um ID numérico na coluna A e o NOME fica na coluna B.
      // Abaixo do bloco de HORAS existe um segundo bloco de CUSTO (R$) que
      // NUNCA deve ser lido como horas.
      let headerRowIdx = -1
      let memberCol = 0
      for (let r = 0; r < Math.min(rows.length, 10); r++) {
        for (let c = 0; c < Math.min(rows[r].length, 4); c++) {
          const normC = normalizeHeader(rows[r][c])
          if (
            ['colaborador', 'pessoa', 'membro', 'equipe', 'colaboradores'].indexOf(normC) !== -1
          ) {
            headerRowIdx = r
            memberCol = c
            break
          }
        }
        if (headerRowIdx !== -1) break
      }
      if (headerRowIdx === -1) {
        headerRowIdx = 0
        memberCol = 0
        console.log(
          '[AllocSync] Rótulo de pessoas não encontrado; assumindo primeira linha:',
          JSON.stringify(rows[0]),
        )
      }

      const headerRow = rows[headerRowIdx]
      console.log(
        '[AllocSync] Linha de cabeçalho (' + headerRowIdx + ', colMembro=' + memberCol + '):',
        JSON.stringify(headerRow),
      )

      // Colunas de cliente DINÂMICAS (podem estar em D–J, O, P, Z…), sempre
      // DEPOIS da coluna do nome da pessoa
      const clientCols = []
      for (let c = memberCol + 1; c < headerRow.length; c++) {
        const header = (headerRow[c] || '').trim()
        if (!isNonClientHeader(header) && !isInternalGhost(header)) {
          clientCols.push({ col: c, name: header })
        }
      }
      console.log(
        '[AllocSync] Colunas de cliente (' + clientCols.length + '):',
        JSON.stringify(clientCols.map((x) => x.name)),
      )
      if (clientCols.length === 0) {
        throw new Error('Nenhuma coluna de cliente encontrada na aba "alocação time"')
      }

      const pairs = []
      for (let r = headerRowIdx + 1; r < rows.length; r++) {
        const line = rows[r]
        const memberRaw = (line[memberCol] || '').trim()
        const memberNorm = normalizeHeader(memberRaw)
        // Fim do bloco de HORAS: linha de total ou início do bloco de CUSTO
        if (
          memberNorm.indexOf('total') !== -1 ||
          memberNorm.indexOf('custo') !== -1 ||
          memberNorm === 'colaborador'
        ) {
          break
        }
        // Nome da pessoa nunca é numérico (a aba tem ID numérico na coluna A)
        if (!memberRaw || /^\d+([.,]\d+)?$/.test(memberRaw)) continue
        for (let i = 0; i < clientCols.length; i++) {
          const cc = clientCols[i]
          const rawStr = String(line[cc.col] ?? '').trim()
          if (rawStr === '') continue
          // Célula em R$ pertence ao bloco de custo — nunca é hora
          if (rawStr.indexOf('R$') !== -1) continue
          const hours = parseNum(rawStr)
          if (hours === 0) continue
          // Plausibilidade: ninguém aloca mais que ~2,5x a maior capacidade (160h)
          if (hours > 400) continue
          pairs.push({ member: memberRaw, client: cc.name, hours: hours })
        }
      }
      console.log('[AllocSync] Pares a gravar:', pairs.length)

      const col = $app.findCollectionByNameOrId('team_allocation')
      const clientOrderByName = {}
      for (let i = 0; i < clientCols.length; i++) {
        clientOrderByName[normalizeHeader(clientCols[i].name)] = i + 1
      }

      const keptIds = []
      for (let i = 0; i < pairs.length; i++) {
        const p = pairs[i]
        let rec = null
        try {
          const matched = $app.findRecordsByFilter(
            'team_allocation',
            'member = {:m} && client = {:c}',
            '',
            1,
            0,
            { m: p.member, c: p.client },
          )
          if (matched && matched.length > 0) rec = matched[0]
        } catch (_) {
          rec = null
        }
        if (!rec) {
          rec = new Record(col)
          rec.set('member', p.member)
          rec.set('client', p.client)
        }
        rec.set('hours', p.hours)
        rec.set('order_index', i + 1)
        rec.set('client_order', clientOrderByName[normalizeHeader(p.client)] || 999)
        $app.save(rec)
        keptIds.push(rec.id)
      }

      const existing = $app.findRecordsByFilter('team_allocation', '', '', 500, 0)
      let deleted = 0
      for (let i = 0; i < existing.length; i++) {
        const er = existing[i]
        if (keptIds.indexOf(er.id) === -1) {
          $app.delete(er)
          deleted++
        }
      }
      console.log(
        '[AllocSync] Matriz espelhada:',
        keptIds.length,
        'registros mantidos,',
        deleted,
        'órfãos apagados',
      )

      return keptIds.length
    }

    const n = runAllocationSync()
    console.log('[AllocSync] Sync de boot concluído:', n, 'registros')
  } catch (err) {
    console.log('[AllocSync] Erro no sync de boot (o cron horário tenta de novo):', err)
  }
})
