migrate(
  (app) => {
    // 0008: Create weekly_snapshots collection
    const weeklySnapshots = new Collection({
      name: 'weekly_snapshots',
      type: 'base',
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: "@request.auth.id != ''",
      updateRule: "@request.auth.id != ''",
      deleteRule: "@request.auth.id != ''",
      fields: [
        { name: 'week_key', type: 'text', required: true },
        { name: 'year', type: 'number', required: true },
        { name: 'week_number', type: 'number', required: true },
        { name: 'reference_label', type: 'text', required: true },
        { name: 'snapshot_date', type: 'date', required: true },
        { name: 'monthly_revenue', type: 'number' },
        { name: 'total_cost', type: 'number' },
        { name: 'ebitda_margin', type: 'number' },
        { name: 'net_margin_value', type: 'number' },
        { name: 'net_margin_pct', type: 'number' },
        { name: 'team_hours_allocated', type: 'number' },
        { name: 'team_hours_capacity', type: 'number' },
        { name: 'team_occupation_pct', type: 'number' },
        { name: 'weighted_pipeline', type: 'number' },
        { name: 'pipeline_total_value', type: 'number' },
        { name: 'active_contracts_count', type: 'number' },
        { name: 'team_members_count', type: 'number' },
        { name: 'clients_summary', type: 'json' },
        { name: 'team_summary', type: 'json' },
        { name: 'pipeline_summary', type: 'json' },
        { name: 'source', type: 'text' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE UNIQUE INDEX idx_weekly_snapshots_week_key ON weekly_snapshots (week_key)',
        'CREATE INDEX idx_weekly_snapshots_date ON weekly_snapshots (snapshot_date DESC)',
      ],
    })
    app.save(weeklySnapshots)
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('weekly_snapshots')
      app.delete(col)
    } catch (_) {}
  },
)
