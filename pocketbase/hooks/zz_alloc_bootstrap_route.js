// TEMPORARY one-shot bootstrap route: populates team_allocation from the
// "alocação time" tab. The hourly cron and the (auth-protected) sync-now
// endpoint also call the same module — this route exists only so the matrix
// can be populated right after this deploy, without waiting an hour.
// DELETE this file in the same session once the matrix is confirmed populated.
routerAdd('POST', '/backend/v1/dashboard/alloc-bootstrap', (e) => {
  try {
    const allocationSync = require(__hooks + '/allocation_sync.js')
    const n = allocationSync.run()
    return e.json(200, { success: true, records: n })
  } catch (err) {
    console.log('[AllocBootstrap] sync error:', err)
    return e.json(500, { error: String(err) })
  }
})
