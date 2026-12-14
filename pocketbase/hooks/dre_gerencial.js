// DRE Gerencial — logins individuais, papéis e sugestões de recebíveis.
// O acesso ao painel é por senha única compartilhada (auth_access.js); o papel
// individual vive na coleção dre_usuarios (admin/socio/financeiro).
//
// PocketBase v0.23+ JSVM:
//   - handlers de rota leem o corpo com e.requestInfo() ($apis.requestInfo não existe);
//   - callbacks rodam em um pool de VM separado: TODA helper vive DENTRO do callback
//     (const/fn no topo do arquivo não são visíveis dentro dos callbacks);
//   - a coleção dre_usuarios guarda SHA-256(senha + SALT) — mesmo algoritmo da
//     migração 0019 ($security.validatePassword não existe no JSVM).

// Login individual = ÚNICA porta de entrada do app. O hook valida e-mail/senha
// contra dre_usuarios (mesmo algoritmo da migração 0019/0020: SHA-256(senha+SALT))
// e devolve um token JWT assinado + os dados da pessoa. Nada de senha geral
// compartilhada: coleções do painel passam a exigir este token no header
// Authorization (ver requireDreAuth abaixo).
routerAdd('POST', '/backend/v1/dre/login', (e) => {
  const DRE_SENHA_SALT = 'side3-dre-gerencial-v1'
  const hashSenha = (senha) => $security.sha256(senha + DRE_SENHA_SALT)
  const DRE_JWT_SECRET = $os.getenv('DRE_JWT_SECRET') || 'side3-dre-gerencial-v1'

  const info = e.requestInfo()
  const email = String((info.body || {}).email || '')
    .trim()
    .toLowerCase()
  const senha = String((info.body || {}).senha || '')

  if (!email || !senha) {
    return e.json(400, { error: 'Informe e-mail e senha' })
  }

  let rec
  try {
    rec = $app.findFirstRecordByFilter('dre_usuarios', 'email = {:e} && ativo = true', {
      e: email,
    })
  } catch (_) {
    return e.json(401, { error: 'Login ou senha incorretos' })
  }

  // Comparação em tempo constante sobre o hash armazenado
  const stored = String(rec.getString('senha_hash') || '')
  const attempt = hashSenha(senha)
  if (stored.length !== attempt.length) {
    return e.json(401, { error: 'Login ou senha incorretos' })
  }
  let diff = 0
  for (let i = 0; i < attempt.length; i++) {
    diff |= attempt.charCodeAt(i) ^ stored.charCodeAt(i)
  }
  if (diff !== 0) {
    return e.json(401, { error: 'Login ou senha incorretos' })
  }

  // Token de sessão do app (12h): carrega id, papel e nome — lido por
  // requireDreAuth nos endpoints protegidos. Secret via env DRE_JWT_SECRET.
  const token = $security.createJWT(
    {
      sub: rec.id,
      papel: rec.getString('papel'),
      nome: rec.getString('nome'),
      exp: Math.floor(Date.now() / 1000) + 12 * 3600,
    },
    DRE_JWT_SECRET,
    12 * 3600,
  )

  return e.json(200, {
    token: token,
    usuario: {
      id: rec.id,
      nome: rec.getString('nome'),
      email: rec.getString('email'),
      papel: rec.getString('papel'),
    },
  })
})

routerAdd('GET', '/backend/v1/dre/usuarios', (e) => {
  // Requer sessão individual do DRE com papel admin (gerencia acessos).
  // CALLBACKS RODAM EM VM SEPARADA: a helper validaSessao vive DENTRO do callback
  // (padrão de hashSenha) e é repetida em cada rota protegida.
  function validaSessao(papelMinimo) {
    const DRE_JWT_SECRET = $os.getenv('DRE_JWT_SECRET') || 'side3-dre-gerencial-v1'
    const header = String(e.request.header.get('Authorization') || '')
    // O JS SDK do PocketBase envia "Authorization: <token>" cru (sem "Bearer "):
    // aceitar ambos os formatos, senão a sessão válida é rejeitada como 403.
    const t = header.trim()
    const raw = t.startsWith('Bearer ') ? t.slice(7).trim() : t.indexOf(' ') === -1 ? t : ''
    if (!raw) return null
    try {
      const payload = $security.parseJWT(raw, DRE_JWT_SECRET)
      if (!payload || !payload.sub || !payload.exp || payload.exp * 1000 < Date.now()) return null
      // papelMinimo: 'socio' = admin OU socio; undefined = qualquer papel
      if (papelMinimo === 'socio' && payload.papel === 'financeiro') return null
      return payload
    } catch (_) {
      return null
    }
  }
  if (!validaSessao('admin')) {
    return e.json(403, { error: 'Sessão do DRE necessária (papel admin)' })
  }

  const records = $app.findRecordsByFilter('dre_usuarios', '', 'nome', 200, 0)
  const list = []
  for (let i = 0; i < records.length; i++) {
    const r = records[i]
    list.push({
      id: r.id,
      nome: r.getString('nome'),
      email: r.getString('email'),
      papel: r.getString('papel'),
      ativo: r.getBool('ativo'),
    })
  }
  return e.json(200, { usuarios: list })
})

routerAdd('POST', '/backend/v1/dre/usuarios', (e) => {
  function validaSessao(papelMinimo) {
    const DRE_JWT_SECRET = $os.getenv('DRE_JWT_SECRET') || 'side3-dre-gerencial-v1'
    const header = String(e.request.header.get('Authorization') || '')
    // Formato do SDK: token cru OU "Bearer <token>" — aceitar ambos.
    const t = header.trim()
    const raw = t.startsWith('Bearer ') ? t.slice(7).trim() : t.indexOf(' ') === -1 ? t : ''
    if (!raw) return null
    try {
      const payload = $security.parseJWT(raw, DRE_JWT_SECRET)
      if (!payload || !payload.sub || !payload.exp || payload.exp * 1000 < Date.now()) return null
      if (papelMinimo === 'socio' && payload.papel === 'financeiro') return null
      return payload
    } catch (_) {
      return null
    }
  }
  if (!validaSessao('admin')) {
    return e.json(403, { error: 'Sessão do DRE necessária (papel admin)' })
  }

  const DRE_SENHA_SALT = 'side3-dre-gerencial-v1'
  const hashSenha = (senha) => $security.sha256(senha + DRE_SENHA_SALT)

  const info = e.requestInfo()
  const body = info.body || {}
  const nome = String(body.nome || '').trim()
  const email = String(body.email || '')
    .trim()
    .toLowerCase()
  const papel = String(body.papel || '').trim()
  const senha = String(body.senha || '')

  if (!nome || !email || !senha) {
    return e.json(400, { error: 'Nome, e-mail e senha são obrigatórios' })
  }
  if (['admin', 'socio', 'financeiro'].indexOf(papel) === -1) {
    return e.json(400, { error: 'Papel inválido (admin, socio ou financeiro)' })
  }
  if (senha.length < 6) {
    return e.json(400, { error: 'A senha precisa ter ao menos 6 caracteres' })
  }

  try {
    $app.findFirstRecordByFilter('dre_usuarios', 'email = {:e}', { e: email })
    return e.json(409, { error: 'Já existe um login com este e-mail' })
  } catch (_) {}

  const col = $app.findCollectionByNameOrId('dre_usuarios')
  const rec = new Record(col)
  rec.set('nome', nome)
  rec.set('email', email)
  rec.set('papel', papel)
  rec.set('ativo', true)
  rec.set('senha_hash', hashSenha(senha))
  $app.save(rec)

  return e.json(200, { id: rec.id, nome: nome, email: email, papel: papel })
})

routerAdd('PATCH', '/backend/v1/dre/usuarios/{id}', (e) => {
  function validaSessao(papelMinimo) {
    const DRE_JWT_SECRET = $os.getenv('DRE_JWT_SECRET') || 'side3-dre-gerencial-v1'
    const header = String(e.request.header.get('Authorization') || '')
    // Formato do SDK: token cru OU "Bearer <token>" — aceitar ambos.
    const t = header.trim()
    const raw = t.startsWith('Bearer ') ? t.slice(7).trim() : t.indexOf(' ') === -1 ? t : ''
    if (!raw) return null
    try {
      const payload = $security.parseJWT(raw, DRE_JWT_SECRET)
      if (!payload || !payload.sub || !payload.exp || payload.exp * 1000 < Date.now()) return null
      if (papelMinimo === 'socio' && payload.papel === 'financeiro') return null
      return payload
    } catch (_) {
      return null
    }
  }
  if (!validaSessao('admin')) {
    return e.json(403, { error: 'Sessão do DRE necessária (papel admin)' })
  }

  const DRE_SENHA_SALT = 'side3-dre-gerencial-v1'
  const hashSenha = (senha) => $security.sha256(senha + DRE_SENHA_SALT)

  let rec
  try {
    rec = $app.findRecordById('dre_usuarios', e.request.pathValue('id'))
  } catch (_) {
    return e.json(404, { error: 'Login não encontrado' })
  }
  const body = e.requestInfo().body || {}
  if (body.nome !== undefined) rec.set('nome', String(body.nome).trim())
  if (body.papel !== undefined) {
    if (['admin', 'socio', 'financeiro'].indexOf(String(body.papel)) === -1) {
      return e.json(400, { error: 'Papel inválido' })
    }
    rec.set('papel', String(body.papel))
  }
  if (body.senha !== undefined && String(body.senha) !== '') {
    if (String(body.senha).length < 6) {
      return e.json(400, { error: 'A senha precisa ter ao menos 6 caracteres' })
    }
    rec.set('senha_hash', hashSenha(String(body.senha)))
  }
  if (body.ativo !== undefined) rec.set('ativo', !!body.ativo)
  $app.save(rec)
  return e.json(200, { ok: true })
})

routerAdd('DELETE', '/backend/v1/dre/usuarios/{id}', (e) => {
  function validaSessao(papelMinimo) {
    const DRE_JWT_SECRET = $os.getenv('DRE_JWT_SECRET') || 'side3-dre-gerencial-v1'
    const header = String(e.request.header.get('Authorization') || '')
    // Formato do SDK: token cru OU "Bearer <token>" — aceitar ambos.
    const t = header.trim()
    const raw = t.startsWith('Bearer ') ? t.slice(7).trim() : t.indexOf(' ') === -1 ? t : ''
    if (!raw) return null
    try {
      const payload = $security.parseJWT(raw, DRE_JWT_SECRET)
      if (!payload || !payload.sub || !payload.exp || payload.exp * 1000 < Date.now()) return null
      if (papelMinimo === 'socio' && payload.papel === 'financeiro') return null
      return payload
    } catch (_) {
      return null
    }
  }
  if (!validaSessao('admin')) {
    return e.json(403, { error: 'Sessão do DRE necessária (papel admin)' })
  }

  let rec
  try {
    rec = $app.findRecordById('dre_usuarios', e.request.pathValue('id'))
  } catch (_) {
    return e.json(404, { error: 'Login não encontrado' })
  }
  $app.delete(rec)
  return e.json(200, { ok: true })
})

// Sugestões de recebíveis: contratos ATIVOS da aba "Clientes & Faturamento"
// (coleção clients_revenue, preenchida pelo sync do Sheets). A pessoa seleciona,
// confirma e lança — nada entra sozinho no DRE. Financeiro não acessa.
routerAdd('GET', '/backend/v1/dre/sugestoes', (e) => {
  function validaSessao(papelMinimo) {
    const DRE_JWT_SECRET = $os.getenv('DRE_JWT_SECRET') || 'side3-dre-gerencial-v1'
    const header = String(e.request.header.get('Authorization') || '')
    // Formato do SDK: token cru OU "Bearer <token>" — aceitar ambos.
    const t = header.trim()
    const raw = t.startsWith('Bearer ') ? t.slice(7).trim() : t.indexOf(' ') === -1 ? t : ''
    if (!raw) return null
    try {
      const payload = $security.parseJWT(raw, DRE_JWT_SECRET)
      if (!payload || !payload.sub || !payload.exp || payload.exp * 1000 < Date.now()) return null
      if (papelMinimo === 'socio' && payload.papel === 'financeiro') return null
      return payload
    } catch (_) {
      return null
    }
  }
  if (!validaSessao('socio')) {
    return e.json(401, { error: 'Não autenticado' })
  }
  const records = $app.findRecordsByFilter(
    'clients_revenue',
    "status = 'Ativo'",
    '-monthly_revenue',
    100,
    0,
  )
  const list = []
  for (let i = 0; i < records.length; i++) {
    const r = records[i]
    const name = r.getString('client')
    if (!name || name === 'TOTAL CONTRATOS') continue
    list.push({ cliente: name, valor: r.getFloat('monthly_revenue') })
  }
  return e.json(200, { sugestoes: list })
})
