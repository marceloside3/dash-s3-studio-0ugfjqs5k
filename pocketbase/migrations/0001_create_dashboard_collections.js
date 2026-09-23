migrate(
  (app) => {
    // 1. dashboard_settings
    const dashboardSettings = new Collection({
      name: 'dashboard_settings',
      type: 'base',
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: "@request.auth.id != ''",
      updateRule: "@request.auth.id != ''",
      deleteRule: "@request.auth.id != ''",
      fields: [
        { name: 'deactivated', type: 'bool' },
        { name: 'deactivate_password_hash', type: 'text', hidden: true },
        { name: 'updated_by', type: 'text' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
    })
    app.save(dashboardSettings)

    // 2. dashboard_metrics
    const dashboardMetrics = new Collection({
      name: 'dashboard_metrics',
      type: 'base',
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: "@request.auth.id != ''",
      updateRule: "@request.auth.id != ''",
      deleteRule: "@request.auth.id != ''",
      fields: [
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
        { name: 'period_label', type: 'text' },
        { name: 'synced_at', type: 'date' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
    })
    app.save(dashboardMetrics)

    // 3. clients_revenue
    const clientsRevenue = new Collection({
      name: 'clients_revenue',
      type: 'base',
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: "@request.auth.id != ''",
      updateRule: "@request.auth.id != ''",
      deleteRule: "@request.auth.id != ''",
      fields: [
        { name: 'client', type: 'text', required: true },
        { name: 'scope', type: 'text' },
        { name: 'revenue', type: 'number' },
        { name: 'hours_month', type: 'number' },
        { name: 'allocated_cost', type: 'number' },
        { name: 'margin_amount', type: 'number' },
        { name: 'margin_pct', type: 'number' },
        { name: 'status', type: 'text' },
        { name: 'order_index', type: 'number' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE INDEX idx_clients_status ON clients_revenue (status)',
        'CREATE INDEX idx_clients_client ON clients_revenue (client)',
      ],
    })
    app.save(clientsRevenue)

    // 4. team_occupation
    const teamOccupation = new Collection({
      name: 'team_occupation',
      type: 'base',
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: "@request.auth.id != ''",
      updateRule: "@request.auth.id != ''",
      deleteRule: "@request.auth.id != ''",
      fields: [
        { name: 'member', type: 'text', required: true },
        { name: 'role', type: 'text' },
        { name: 'bond_type', type: 'text' },
        { name: 'salary', type: 'number' },
        { name: 'capacity_hours', type: 'number' },
        { name: 'hourly_cost', type: 'number' },
        { name: 'allocated_hours', type: 'number' },
        { name: 'occupation_pct', type: 'number' },
        { name: 'status', type: 'text' },
        { name: 'order_index', type: 'number' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE INDEX idx_team_status ON team_occupation (status)',
        'CREATE INDEX idx_team_member ON team_occupation (member)',
      ],
    })
    app.save(teamOccupation)

    // 5. pipeline_opportunities
    const pipelineOpportunities = new Collection({
      name: 'pipeline_opportunities',
      type: 'base',
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: "@request.auth.id != ''",
      updateRule: "@request.auth.id != ''",
      deleteRule: "@request.auth.id != ''",
      fields: [
        { name: 'opportunity', type: 'text', required: true },
        { name: 'stage', type: 'text' },
        { name: 'forecast_value', type: 'number' },
        { name: 'probability_pct', type: 'number' },
        { name: 'weighted_value', type: 'number' },
        { name: 'forecast_date', type: 'text' },
        { name: 'estimated_hours', type: 'text' },
        { name: 'order_index', type: 'number' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE INDEX idx_pipeline_stage ON pipeline_opportunities (stage)'],
    })
    app.save(pipelineOpportunities)
  },
  (app) => {
    const toDelete = [
      'pipeline_opportunities',
      'team_occupation',
      'clients_revenue',
      'dashboard_metrics',
      'dashboard_settings',
    ]
    for (const name of toDelete) {
      try {
        const col = app.findCollectionByNameOrId(name)
        app.delete(col)
      } catch (_) {}
    }
  },
)
