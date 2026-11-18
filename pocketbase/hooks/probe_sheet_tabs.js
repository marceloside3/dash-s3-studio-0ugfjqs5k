/// <reference path="../types.d.ts" />
// TEMPORARY PROBE — lists all sheet tabs and dumps the first rows of each
// to discover the allocation matrix tab name. Remove after task #1944.
cronAdd(
  'diagnose_sheet_tabs',
  '26 13 * * *',
  () => {
    const ID = '1sF4Q2HmFtfhdHPw1qXv0HjcZDouNJTE4'

    // 1) Try the gviz metadata endpoint which lists all sheet names
    try {
      const meta = $http.send({
        url: 'https://docs.google.com/spreadsheets/d/' + ID + '/gviz/tq?tqx=out:info&tq=select+*',
        method: 'GET',
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Side3DashboardSync/1.0)' },
        timeout: 25,
      })
      console.log('[ProbeTabs] info status', meta.statusCode)
      console.log('[ProbeTabs] info body head:', String(meta.raw || '').slice(0, 3000))
    } catch (err) {
      console.log('[ProbeTabs] info endpoint error:', err)
    }

    // 2) Fetch with tq=select * (no sheet param) — gviz on multi-sheet docs
    //    queries the FIRST sheet only; try common names to find which exist
    const candidates = [
      'Alocação do Time',
      'Alocação do time',
      'Alocação',
      'Alocação de Horas',
      'Alocação por Cliente',
      'Horas por Cliente',
      'Alocação Mensal',
      'Time',
      'Equipe',
      'Capacidade',
      'Ocupação',
      'Dashboard Executivo',
    ]
    for (const name of candidates) {
      try {
        const res = $http.send({
          url:
            'https://docs.google.com/spreadsheets/d/' +
            ID +
            '/gviz/tq?tqx=out:csv&sheet=' +
            encodeURIComponent(name),
          method: 'GET',
          headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Side3DashboardSync/1.0)' },
          timeout: 25,
        })
        console.log(
          '[ProbeTabs] sheet="' +
            name +
            '" status=' +
            res.statusCode +
            ' len=' +
            (res.raw || '').length,
        )
        if (res.statusCode === 200 && (res.raw || '').length > 50) {
          console.log('[ProbeTabs] sheet="' + name + '" head:\n' + String(res.raw).slice(0, 4000))
        }
      } catch (err) {
        console.log('[ProbeTabs] sheet="' + name + '" error:', err)
      }
    }
  },
  'diagnose_sheet_tabs',
)
