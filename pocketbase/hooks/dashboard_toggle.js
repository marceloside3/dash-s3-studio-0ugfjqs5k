routerAdd(
  'POST',
  '/backend/v1/dashboard/toggle-status',
  (e) => {
    const info = e.requestInfo()
    const body = info.body || {}
    const password = body.password
    const targetDeactivated = body.deactivated

    if (typeof password !== 'string' || !password) {
      return e.json(400, { error: 'Senha obrigatória' })
    }

    // Find settings record
    const records = $app.findRecordsByFilter('dashboard_settings', '', '', 1, 0)
    if (!records || records.length === 0) {
      return e.json(404, { error: 'Configuração do dashboard não encontrada' })
    }

    const settings = records[0]
    const storedHash = settings.getString('deactivate_password_hash')
    const inputHash = $security.sha256(password)

    if (storedHash !== inputHash) {
      return e.json(401, { error: 'Senha incorreta' })
    }

    // Toggle or set deactivated
    const newState =
      typeof targetDeactivated === 'boolean' ? targetDeactivated : !settings.getBool('deactivated')
    settings.set('deactivated', newState)
    settings.set('updated_by', e.auth ? e.auth.id : 'user')
    $app.save(settings)

    return e.json(200, {
      success: true,
      deactivated: newState,
      message: newState ? 'Painel desativado com sucesso' : 'Painel reativado com sucesso',
    })
  },
  // Sessão individual do DRE (JWT próprio, sub = dre_usuarios). O
  // $apis.requireAuth() nativo não reconhece esse token — validação manual
  // no formato que o JS SDK envia (token cru, sem "Bearer ").
  (e) => {
    const DRE_JWT_SECRET = $os.getenv('DRE_JWT_SECRET') || 'side3-dre-gerencial-v1'
    const header = String(e.request.header.get('Authorization') || '')
    const t = header.trim()
    const raw = t.startsWith('Bearer ') ? t.slice(7).trim() : t.indexOf(' ') === -1 ? t : ''
    if (!raw) {
      return e.json(401, { error: 'Sessão do DRE necessária' })
    }
    try {
      const payload = $security.parseJWT(raw, DRE_JWT_SECRET)
      if (!payload || !payload.sub || !payload.exp || payload.exp * 1000 < Date.now()) {
        return e.json(401, { error: 'Sessão do DRE necessária' })
      }
      e.next()
    } catch (_) {
      return e.json(401, { error: 'Sessão do DRE necessária' })
    }
  },
)
