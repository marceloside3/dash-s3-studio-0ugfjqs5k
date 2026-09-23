routerAdd('POST', '/backend/v1/auth/access-password', (e) => {
  const info = e.requestInfo()
  const body = info.body || {}
  const password = body.password

  if (typeof password !== 'string' || !password.trim()) {
    return e.json(400, { error: 'Senha obrigatória' })
  }

  // Find settings record
  const records = $app.findRecordsByFilter('dashboard_settings', '', '', 1, 0)
  if (!records || records.length === 0) {
    return e.json(500, { error: 'Configuração do dashboard não encontrada' })
  }

  const settings = records[0]
  const storedHash = settings.getString('access_password_hash')
  const inputHash = $security.sha256(password.trim())

  if (!storedHash || storedHash !== inputHash) {
    return e.json(401, { error: 'Senha incorreta' })
  }

  // Find the primary system user to generate a valid auth token
  let userRecord
  try {
    userRecord = $app.findFirstRecordByData(
      '_pb_users_auth_',
      'email',
      'lucas.santos@roteart.com.br',
    )
  } catch (_) {
    // If not found, get any user in users collection
    const users = $app.findRecordsByFilter('_pb_users_auth_', '', '', 1, 0)
    if (users && users.length > 0) {
      userRecord = users[0]
    }
  }

  if (!userRecord) {
    return e.json(500, { error: 'Usuário do sistema não configurado' })
  }

  // Generate authentic PocketBase auth token for this record
  const token = $app.createAuthToken(userRecord)

  return e.json(200, {
    token: token,
    record: {
      id: userRecord.id,
      email: userRecord.getEmail(),
      name: userRecord.getString('name') || 'Side3 Studio',
    },
  })
})
