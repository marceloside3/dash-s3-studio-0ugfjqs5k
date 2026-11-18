/// <reference path="../pb_data/types.d.ts" />
// One-shot bootstrap for the team_allocation matrix.
//
// NOTE: `$http` is NOT available inside migrations (see 0007), so this
// migration cannot fetch the sheet itself. It only guarantees the collection
// is in a clean, empty state so the FIRST sync (hourly cron, or the
// "Atualizar planilha" button in the dashboard) populates it via
// allocation_sync.js — which is now correctly required INSIDE the handler.
//
// Idempotent: a no-op when the matrix is already mirrored.
migrate(
  (app) => {
    const existing = app.findRecordsByFilter('team_allocation', '', '', 1, 0)
    if (existing && existing.length > 0) {
      console.log('[0016_alloc_bootstrap] team_allocation already populated, skipping')
      return
    }
    console.log(
      '[0016_alloc_bootstrap] team_allocation empty; first sync (cron or sync-now) will populate it',
    )
  },
  (app) => {
    // Down: leave data as-is (the sheet sync is the source of truth)
  },
)
