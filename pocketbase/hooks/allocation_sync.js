// Allocation matrix sync — reads the "alocação time" TAB of the Google Sheet
// (NOT the main tab) and mirrors it 1:1 into the `team_allocation` collection:
// one record per (member × client) with allocated hours.
//
// The matrix grows beyond fixed columns (new clients appear in O, P, Z...),
// so ALL columns with a client header are scanned dynamically.
// The tab name is matched case-insensitively (exact name: "alocação time").
//
// MIRROR guarantee: after importing, any team_allocation record whose
// (member, client) pair is NOT in the sheet is deleted — the DB is always an
// exact mirror of the tab.
//
// Everything lives inside an IIFE; only `syncAllocationMatrix` is global
// (all pb_hooks files share one JSVM scope, so avoid polluting it).

var syncAllocationMatrix = (function () {
  const SHEET_ID = '1sF4Q2HmFtfhdHPw1qXv0HjcZDouNJTE4'
  const ALLOCATION_TAB_NAME = 'alocação time'

  const allocationFetchUrl = (encodedTab) =>
    'https://docs.google.com/spreadsheets/d/' +
    SHEET_ID +
    '/gviz/tq?tqx=out:csv&sheet=' +
    encodeURIComponent(encodedTab)

  const fetchAllocationCsv = () => {
    // Google matches the sheet= param case-insensitively; try the canonical
    // name first, then common case variants as fallback.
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
          console.log('[AllocSync] Matched sheet tab: "' + candidate + '"')
          return String(res.raw)
        }
        console.log('[AllocSync] Tab "' + candidate + '" returned status ' + res.statusCode)
      } catch (err) {
        console.log('[AllocSync] Fetch error for tab "' + candidate + '":', err)
      }
    }
    console.log('[AllocSync] Could not fetch allocation tab, last status:', lastStatus)
    return null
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

  // Brazilian PT-BR number parser ("1.234,5" -> 1234.5 ; "82,5" -> 82.5),
  // same semantics as parseNum in daily_sheet_sync.js
  const parseHoursPtBr = (str) => {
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

    // Remove units like h, currency, percent, plus signs, spaces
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

  // Clients that must NEVER appear in the panel (removed from the operation)
  const isInternalGhost = (name) => {
    const lower = normalizeHeader(name)
    return (
      lower === 'site3 studio' ||
      lower === 'side3 studio' ||
      lower === 'site três studio' ||
      lower === 'site tres studio'
    )
  }

  // Header cells that are NOT client names (labels, totals, metadata)
  const isNonClientHeader = (header) => {
    const norm = normalizeHeader(header)
    if (!norm) return true
    if (norm === 'colaborador' || norm === 'pessoa' || norm === 'membro' || norm === 'equipe')
      return true
    if (norm.indexOf('total') === 0) return true
    if (norm === 'ocupacao' || norm === 'capacidade' || norm === 'ocupação') return true
    if (norm === 'funcao' || norm === 'cargo' || norm === 'papel' || norm === 'vinculo') return true
    return false
  }

  // True when a row's first cell looks like a real member name
  // (not a header label, a TOTAL row or an empty spacer)
  const isMemberRow = (firstCol) => {
    if (!firstCol) return false
    const norm = normalizeHeader(firstCol)
    if (norm === 'colaborador' || norm === 'pessoa' || norm === 'membro' || norm === 'equipe')
      return false
    if (norm.indexOf('total') === 0) return false
    if (norm.indexOf('alocacao') === 0) return false
    return true
  }

  // Core: parse the allocation CSV and mirror it into `team_allocation`.
  // Returns the number of records kept. Throws on structural errors.
  const run = () => {
    const csv = fetchAllocationCsv()
    if (!csv) {
      throw new Error('Não foi possível ler a aba "' + ALLOCATION_TAB_NAME + '" da planilha')
    }

    const rows = parseCSVRows(csv)
    if (rows.length < 2) {
      throw new Error('Aba "alocação time" vazia ou sem dados suficientes')
    }

    // ---- Locate the header row: the one whose first cell is the people label
    let headerRowIdx = -1
    for (let r = 0; r < Math.min(rows.length, 10); r++) {
      const norm0 = normalizeHeader(rows[r][0])
      if (
        ['colaborador', 'pessoa', 'membro', 'equipe', 'alocacao', 'colaboradores'].indexOf(
          norm0,
        ) !== -1
      ) {
        headerRowIdx = r
        break
      }
    }
    if (headerRowIdx === -1) {
      headerRowIdx = 0
      console.log(
        '[AllocSync] People label not found; assuming first row is the header:',
        JSON.stringify(rows[0]),
      )
    }

    const headerRow = rows[headerRowIdx]
    console.log('[AllocSync] Header row (' + headerRowIdx + '):', JSON.stringify(headerRow))

    // Dynamic client columns: EVERY column whose header is a client name.
    // This captures new clients in O, P, Z... — no fixed range.
    const clientCols = []
    for (let c = 1; c < headerRow.length; c++) {
      const header = (headerRow[c] || '').trim()
      if (!isNonClientHeader(header) && !isInternalGhost(header)) {
        clientCols.push({ col: c, name: header })
      }
    }
    console.log(
      '[AllocSync] Client columns (' + clientCols.length + '):',
      JSON.stringify(clientCols.map((x) => x.name)),
    )
    if (clientCols.length === 0) {
      throw new Error('Nenhuma coluna de cliente encontrada na aba "alocação time"')
    }

    // ---- Build the (member × client) pairs straight from the sheet
    const pairs = []
    for (let r = headerRowIdx + 1; r < rows.length; r++) {
      const line = rows[r]
      const firstCol = (line[0] || '').trim()
      if (!isMemberRow(firstCol)) continue
      const member = firstCol
      for (let i = 0; i < clientCols.length; i++) {
        const cc = clientCols[i]
        const raw = line[cc.col]
        if (raw === undefined || raw === null || String(raw).trim() === '') continue
        const hours = parseHoursPtBr(raw)
        if (hours === 0) continue
        if (isInternalGhost(cc.name)) continue
        pairs.push({ member: member, client: cc.name, hours: hours })
      }
    }
    console.log('[AllocSync] Pairs to write:', pairs.length)

    // ---- Mirror into team_allocation (upsert by member+client)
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

    // ---- MIRROR: delete anything not present in the sheet right now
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
      '[AllocSync] Matrix mirrored:',
      keptIds.length,
      'records kept,',
      deleted,
      'orphans deleted',
    )

    return keptIds.length
  }

  return run
})()
