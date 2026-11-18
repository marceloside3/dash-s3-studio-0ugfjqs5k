/// <reference path="../types.d.ts" />
// DIAGNOSTIC HOOK — logs the structure of the synced Google Sheet:
// which sections exist, section header rows and the team section's columns.
// Safe to delete once the allocation matrix data source is confirmed.
cronAdd(
  'diagnose_sheet_structure',
  '25 13 * * *',
  () => {
    const sheetUrl =
      'https://docs.google.com/spreadsheets/d/1sF4Q2HmFtfhdHPw1qXv0HjcZDouNJTE4/gviz/tq?tqx=out:csv'

    const res = $http.send({
      url: sheetUrl,
      method: 'GET',
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Side3DashboardSync/1.0)' },
      timeout: 25,
    })
    if (res.statusCode !== 200) {
      console.log('[DiagSheet] fetch failed', res.statusCode)
      return
    }
    const raw = res.raw || ''
    console.log('[DiagSheet] raw length:', raw.length)

    // Reuse a minimal CSV parse (same logic as daily_sheet_sync)
    const rows = []
    let row = []
    let field = ''
    let inQ = false
    for (let i = 0; i < raw.length; i++) {
      const ch = raw[i]
      const nx = raw[i + 1]
      if (ch === '"') {
        if (inQ && nx === '"') {
          field += '"'
          i++
        } else inQ = !inQ
      } else if (ch === ',' && !inQ) {
        row.push(field.trim())
        field = ''
      } else if ((ch === '\r' || ch === '\n') && !inQ) {
        if (ch === '\r' && nx === '\n') i++
        row.push(field.trim())
        field = ''
        if (row.some((c) => c !== '')) rows.push(row)
        row = []
      } else field += ch
    }
    if (row.some((c) => c !== '')) rows.push(row)

    console.log('[DiagSheet] rows:', rows.length)
    // Log every section header row and the first 3 rows after it
    for (let r = 0; r < rows.length; r++) {
      const first = (rows[r][0] || '').trim()
      if (first.indexOf('.') !== -1 && first.slice(0, 1).match(/[1-9]/)) {
        console.log('[DiagSheet] section at row', r, ':', first)
      }
    }
    console.log('[DiagSheet] first data row:', JSON.stringify(rows[0]))
    console.log('[DiagSheet] last data row:', JSON.stringify(rows[rows.length - 1]))
  },
  'diagnose_sheet_structure',
)
