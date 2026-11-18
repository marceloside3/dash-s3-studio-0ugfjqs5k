// TEMPORARY one-shot bootstrap: populates team_allocation from the "alocação
// time" tab right after this deploy (the hourly cron and the auth-protected
// sync-now endpoint use the same required module). DELETE this file once the
// matrix is confirmed populated.
cronAdd('alloc_bootstrap_once', '*/2 * * * *', () => {
  try {
    const existing = $app.findRecordsByFilter('team_allocation', '', '', 1, 0)
    if (existing && existing.length > 0) return
    const allocationSync = require(__hooks + '/allocation_sync.js')
    const n = allocationSync.run()
    console.log('[AllocBootstrap] team_allocation populated:', n)
  } catch (err) {
    console.log('[AllocBootstrap] sync error:', err)
  }
})
