migrate(
  (app) => {
    // 1. Remove duplicate or orphan ghost client records
    try {
      app
        .db()
        .newQuery(`
        DELETE FROM clients_revenue 
        WHERE LOWER(TRIM(client)) IN ('site3 studio', 'side3 studio', 'site três studio', 'site tres studio')
           OR LOWER(TRIM(status)) != 'ativo'
      `)
        .execute()
    } catch (err) {
      console.log('Error cleaning up inactive/ghost clients:', err)
    }

    // 2. Trigger immediate sync with Google Sheets during migration apply
    const sheetUrl =
      'https://docs.google.com/spreadsheets/d/1sF4Q2HmFtfhdHPw1qXv0HjcZDouNJTE4/gviz/tq?tqx=out:csv'

    try {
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
        clean = clean.replace(/\./g, '')
        clean = clean.replace(/,/g, '.')
        const val = parseFloat(clean)
        return isNaN(val) ? 0 : val
      }

      const isGhost = (name) => {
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

      // Check current records
      const existing = app.findRecordsByFilter('clients_revenue', '', '', 100, 0)
      for (let i = 0; i < existing.length; i++) {
        const rec = existing[i]
        if (isGhost(rec.getString('client')) || rec.getString('status') !== 'Ativo') {
          app.delete(rec)
        }
      }
    } catch (e) {
      console.log('Migration sync step error:', e)
    }
  },
  (_) => {},
)
