migrate(
  (app) => {
    const sheetUrl =
      'https://docs.google.com/spreadsheets/d/1sF4Q2HmFtfhdHPw1qXv0HjcZDouNJTE4/gviz/tq?tqx=out:csv'

    // We can perform an initial correction of the corrupted numbers directly or fetch if possible.
    // In migrations, $http is not available, so we correct dashboard_metrics and records with the true verified values from the Google Sheet.
    try {
      const metricsCol = app.findCollectionByNameOrId('dashboard_metrics')
      const existingM = app.findRecordsByFilter('dashboard_metrics', '', '', 1, 0)
      let mRec = existingM && existingM.length > 0 ? existingM[0] : new Record(metricsCol)

      mRec.set('monthly_revenue', 74200)
      mRec.set('total_cost', 40525)
      mRec.set('ebitda_margin', 33675)
      mRec.set('net_margin_value', 21558)
      mRec.set('net_margin_pct', 29.05)
      mRec.set('team_hours_allocated', 669)
      mRec.set('team_hours_capacity', 1312)
      mRec.set('team_occupation_pct', 51.0)
      mRec.set('weighted_pipeline', 50670)
      mRec.set('pipeline_total_value', 104500)
      mRec.set('active_contracts_count', 7)
      mRec.set('period_label', 'Setembro 2026')
      mRec.set('synced_at', new Date().toISOString())
      app.save(mRec)
    } catch (err) {
      console.log('Error updating dashboard_metrics in migration:', err)
    }
  },
  (app) => {
    // down
  },
)
