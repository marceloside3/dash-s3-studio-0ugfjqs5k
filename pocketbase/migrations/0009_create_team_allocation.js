migrate(
  (app) => {
    const teamAllocation = new Collection({
      name: 'team_allocation',
      type: 'base',
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: "@request.auth.id != ''",
      updateRule: "@request.auth.id != ''",
      deleteRule: "@request.auth.id != ''",
      fields: [
        { name: 'member', type: 'text', required: true },
        { name: 'client', type: 'text', required: true },
        { name: 'hours', type: 'number' },
        { name: 'order_index', type: 'number' },
        { name: 'client_order', type: 'number' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE INDEX idx_alloc_member ON team_allocation (member)',
        'CREATE INDEX idx_alloc_client ON team_allocation (client)',
        'CREATE UNIQUE INDEX idx_alloc_member_client ON team_allocation (member, client)',
      ],
    })
    app.save(teamAllocation)
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('team_allocation')
      app.delete(col)
    } catch (_) {}
  },
)
