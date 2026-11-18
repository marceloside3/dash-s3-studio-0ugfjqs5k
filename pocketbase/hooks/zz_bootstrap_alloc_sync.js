// TEMPORARY bootstrap trigger — runs the allocation matrix sync exactly once
// when the server starts, so the team_allocation collection gets populated
// without waiting for the hourly cron or a manual (authenticated) sync.
// REMOVE THIS FILE after the first successful run.

onBootstrap((e) => {
  e.next()

  setTimeout(() => {
    try {
      const count = syncAllocationMatrix()
      console.log('[BootstrapAllocSync] OK —', count, 'records mirrored')
    } catch (err) {
      console.log('[BootstrapAllocSync] Error:', err)
    }
  }, 3000)
})
