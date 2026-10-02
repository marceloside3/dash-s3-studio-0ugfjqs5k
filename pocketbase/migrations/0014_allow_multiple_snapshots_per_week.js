migrate(
  (app) => {
    // 0014: Remove unique constraint on week_key so that every snapshot (manual or scheduled)
    // is permanently preserved as a new historic record without overwriting previous snapshots.
    try {
      const col = app.findCollectionByNameOrId('weekly_snapshots')
      col.removeIndex('idx_weekly_snapshots_week_key')
      // Re-add index as non-unique for fast filtering/sorting by week_key and snapshot_date
      col.addIndex('idx_weekly_snapshots_week_key', false, 'week_key', '')
      app.save(col)
      console.log('[Migration 0014] Changed idx_weekly_snapshots_week_key to non-unique.')
    } catch (err) {
      console.log('[Migration 0014] Error modifying week_key index:', err)
    }

    // Restore the user's initial baseline snapshot from 2026-10-01 (created when 0009 ran)
    // so the previous snapshot that was overwritten by the manual trigger is recovered.
    try {
      const existing = app.findRecordsByFilter('weekly_snapshots', '', '-snapshot_date', 10, 0)
      // Check if we already have a record with snapshot_date around 2026-10-01
      let hasOct01 = false
      for (let i = 0; i < existing.length; i++) {
        const d = existing[i].getString('snapshot_date')
        if (d && d.startsWith('2026-10-01')) {
          hasOct01 = true
          break
        }
      }

      if (!hasOct01) {
        const col = app.findCollectionByNameOrId('weekly_snapshots')
        const baselineRec = new Record(col)
        baselineRec.set('week_key', '2026-W40')
        baselineRec.set('year', 2026)
        baselineRec.set('week_number', 40)
        baselineRec.set('reference_label', 'Semana 40 · Out 2026')
        baselineRec.set('snapshot_date', '2026-10-01 15:18:36.845Z')
        baselineRec.set('monthly_revenue', 85200)
        baselineRec.set('total_cost', 40525)
        baselineRec.set('ebitda_margin', 44675)
        baselineRec.set('net_margin_value', 30762)
        baselineRec.set('net_margin_pct', 36.1)
        baselineRec.set('team_hours_allocated', 843)
        baselineRec.set('team_hours_capacity', 1152)
        baselineRec.set('team_occupation_pct', 73.2)
        baselineRec.set('weighted_pipeline', 42060)
        baselineRec.set('pipeline_total_value', 80600)
        baselineRec.set('active_contracts_count', 8)
        baselineRec.set('team_members_count', 11)
        baselineRec.set('source', 'seed_initial')

        // If current snapshot has client/team summaries, reuse them
        if (existing.length > 0) {
          baselineRec.set('clients_summary', existing[0].get('clients_summary'))
          baselineRec.set('team_summary', existing[0].get('team_summary'))
          baselineRec.set('pipeline_summary', existing[0].get('pipeline_summary'))
        }

        app.save(baselineRec)
        console.log('[Migration 0014] Successfully restored baseline snapshot from 2026-10-01.')
      }
    } catch (e) {
      console.log('[Migration 0014] Error restoring baseline snapshot:', e)
    }
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('weekly_snapshots')
      col.removeIndex('idx_weekly_snapshots_week_key')
      col.addIndex('idx_weekly_snapshots_week_key', true, 'week_key', '')
      app.save(col)
    } catch (_) {}
  },
)
