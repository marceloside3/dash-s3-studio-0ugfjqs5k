migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('dashboard_settings')

    if (!col.fields.getByName('access_password_hash')) {
      col.fields.add(
        new TextField({
          name: 'access_password_hash',
          hidden: true,
        }),
      )
      app.save(col)
    }

    // Set the initial access password hash for S3-Vivo*2026#Xk9
    const hash = $security.sha256('S3-Vivo*2026#Xk9')

    const records = app.findRecordsByFilter('dashboard_settings', '', '', 1, 0)
    if (records && records.length > 0) {
      const s = records[0]
      s.set('access_password_hash', hash)
      app.save(s)
    }
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('dashboard_settings')
      col.fields.removeByName('access_password_hash')
      app.save(col)
    } catch (_) {}
  },
)
