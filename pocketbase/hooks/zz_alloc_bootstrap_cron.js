// TEMPORARY one-off bootstrap: PocketBase drops setTimeout callbacks during
// startup, so the previous boot-time populate never ran. This registers a
// cron a couple of minutes after deploy to run the allocation sync once.
// DELETE this file after team_allocation is confirmed populated.
cronAdd('alloc_bootstrap_once', '*/2 * * * *', () => {
  try {
    // Idempotent: runs at most once per minute while this hook exists.
    const existing = $app.findRecordsByFilter('team_allocation', '', '', 1, 0)
    if (existing && existing.length > 0) return
    const n = syncAllocationMatrix()
    console.log('[AllocBootstrap] syncAllocationMatrix ok:', n)
  } catch (err) {
    console.log('[AllocBootstrap] syncAllocationMatrix failed:', err)
  }
})
