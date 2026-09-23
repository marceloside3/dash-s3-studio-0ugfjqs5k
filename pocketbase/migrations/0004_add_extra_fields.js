migrate(
  (app) => {
    // Add extra_fields JSON column to clients_revenue, team_occupation, pipeline_opportunities
    const collections = ['clients_revenue', 'team_occupation', 'pipeline_opportunities']

    for (const colName of collections) {
      try {
        const col = app.findCollectionByNameOrId(colName)
        if (!col.fields.getByName('extra_fields')) {
          col.fields.add(
            new JSONField({
              name: 'extra_fields',
              maxSize: 2000000,
            }),
          )
          app.save(col)
        }
      } catch (err) {
        console.log('Error adding extra_fields to ' + colName + ':', err)
      }
    }
  },
  (app) => {
    const collections = ['clients_revenue', 'team_occupation', 'pipeline_opportunities']
    for (const colName of collections) {
      try {
        const col = app.findCollectionByNameOrId(colName)
        const field = col.fields.getByName('extra_fields')
        if (field) {
          col.fields.removeByName('extra_fields')
          app.save(col)
        }
      } catch (_) {}
    }
  },
)
