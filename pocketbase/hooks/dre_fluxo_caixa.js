// DRE Gerencial — DONO das rotas de configurações (alíquota do Simples por
// competência) e contas bancárias (coleções dre_configuracoes e dre_contas,
// da migração 0023). NÃO criar outro hook com estas rotas: rotas repetidas
// entre hooks derrubam o deploy inteiro ("Route conflict").
//
// Correções desta versão (rodada anterior quebrou com
// "TypeError: Object has no member 'get'"):
//   • query param lido via e.requestInfo().query (objeto simples) — o método
//     .get() não existe nesta versão do JSVM;
//   • CRUD de contas aqui mesmo, com $app.save/$app.delete e Record.set();
//   • campo de coleção NÃO tem .set() em migrações, mas registros criados via
//     new Record(col) EM HOOKS aceitam rec.set('campo', valor) normalmente.
//
// Convenções do JSVM (PocketBase v0.23+): helpers vivem DENTRO do callback
// (pool de VM separado — nada no topo do arquivo é visível dentro deles);
// corpo via e.requestInfo().body; path param via e.request.pathValue('id');
// token lido do header Authorization (cru ou "Bearer <token>", formato do JS
// SDK) e validado com $security.parseJWT + DRE_JWT_SECRET.

// ------------------------------ Alíquotas ---------------------------------

routerAdd('GET', '/backend/v1/dre/configuracoes', (e) => {
  function validaSessao() {
    const DRE_JWT_SECRET = $os.getenv('DRE_JWT_SECRET') || 'side3-dre-gerencial-v1'
    const header = String(e.request.header.get('Authorization') || '')
    const t = header.trim()
    const raw = t.startsWith('Bearer ') ? t.slice(7).trim() : t.indexOf(' ') === -1 ? t : ''
    if (!raw) return null
    try {
      const payload = $security.parseJWT(raw, DRE_JWT_SECRET)
      if (!payload || !payload.sub || !payload.exp || payload.exp * 1000 < Date.now()) return null
      return payload
    } catch (_) {
      return null
    }
  }
  if (!validaSessao()) {
    return e.json(401, { error: 'Sessão do DRE necessária' })
  }

  // Filtro por competência vem do query (?mes=AAAA-MM) — SEM .get().
  const info = e.requestInfo()
  const query = (info && info.query) || {}
  const mes = String(query.mes || '').trim()

  let records = []
  if (/^\d{4}-\d{2}$/.test(mes)) {
    try {
      records = $app.findRecordsByFilter('dre_configuracoes', 'mes = {:m}', 'mes', 10, 0, {
        m: mes,
      })
    } catch (_) {
      records = []
    }
  } else {
    try {
      records = $app.findRecordsByFilter('dre_configuracoes', '', 'mes', 300, 0)
    } catch (_) {
      records = []
    }
  }

  const list = []
  for (let i = 0; i < records.length; i++) {
    const r = records[i]
    list.push({
      id: r.id,
      mes: r.getString('mes'),
      aliquota_simples: r.getFloat('aliquota_simples'),
      atualizado_por: r.getString('atualizado_por'),
    })
  }
  return e.json(200, { configuracoes: list, padrao: 16.33 })
})

routerAdd('POST', '/backend/v1/dre/configuracoes', (e) => {
  function validaSessao(papelMinimo) {
    const DRE_JWT_SECRET = $os.getenv('DRE_JWT_SECRET') || 'side3-dre-gerencial-v1'
    const header = String(e.request.header.get('Authorization') || '')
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
    return e.json(403, { error: 'Sessão do DRE necessária (papel admin ou sócio)' })
  }

  const body = e.requestInfo().body || {}
  const mes = String(body.mes || '').trim()
  const aliquota = Number(body.aliquota_simples)
  if (!/^\d{4}-\d{2}$/.test(mes)) {
    return e.json(400, { error: 'Competência inválida (use AAAA-MM)' })
  }
  if (!Number.isFinite(aliquota) || aliquota < 0 || aliquota > 100) {
    return e.json(400, { error: 'Alíquota inválida (0 a 100)' })
  }

  let rec = null
  try {
    rec = $app.findFirstRecordByFilter('dre_configuracoes', 'mes = {:m}', { m: mes })
  } catch (_) {
    rec = null
  }
  if (rec) {
    rec.set('aliquota_simples', aliquota)
    rec.set('atualizado_por', String(body.atualizado_por || ''))
    $app.save(rec)
  } else {
    const col = $app.findCollectionByNameOrId('dre_configuracoes')
    rec = new Record(col)
    rec.set('mes', mes)
    rec.set('aliquota_simples', aliquota)
    rec.set('atualizado_por', String(body.atualizado_por || ''))
    $app.save(rec)
  }
  return e.json(200, { id: rec.id, mes: mes, aliquota_simples: aliquota })
})

routerAdd('DELETE', '/backend/v1/dre/configuracoes/{id}', (e) => {
  function validaSessao(papelMinimo) {
    const DRE_JWT_SECRET = $os.getenv('DRE_JWT_SECRET') || 'side3-dre-gerencial-v1'
    const header = String(e.request.header.get('Authorization') || '')
    const t = header.trim()
    const raw = t.startsWith('Bearer ') ? t.slice(7).trim() : t.indexOf(' ') === -1 ? t : ''
    if (!raw) return null
    try {
      const payload = $security.parseJWT(raw, DRE_JWT_SECRET)
      if (!payload || !payload.sub || !payload.exp || payload.exp * 1000 < Date.now()) return null
      if (papelMinimo === 'admin' && payload.papel !== 'admin') return null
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
    rec = $app.findRecordById('dre_configuracoes', e.request.pathValue('id'))
  } catch (_) {
    return e.json(404, { error: 'Configuração não encontrada' })
  }
  $app.delete(rec)
  return e.json(200, { ok: true })
})

// ----------------------------- Contas bancárias ----------------------------

routerAdd('GET', '/backend/v1/dre/contas', (e) => {
  function validaSessao() {
    const DRE_JWT_SECRET = $os.getenv('DRE_JWT_SECRET') || 'side3-dre-gerencial-v1'
    const header = String(e.request.header.get('Authorization') || '')
    const t = header.trim()
    const raw = t.startsWith('Bearer ') ? t.slice(7).trim() : t.indexOf(' ') === -1 ? t : ''
    if (!raw) return null
    try {
      const payload = $security.parseJWT(raw, DRE_JWT_SECRET)
      if (!payload || !payload.sub || !payload.exp || payload.exp * 1000 < Date.now()) return null
      return payload
    } catch (_) {
      return null
    }
  }
  if (!validaSessao()) {
    return e.json(401, { error: 'Sessão do DRE necessária' })
  }

  const records = $app.findRecordsByFilter('dre_contas', '', 'nome', 200, 0)
  const list = []
  for (let i = 0; i < records.length; i++) {
    const r = records[i]
    list.push({
      id: r.id,
      nome: r.getString('nome'),
      saldo_inicial: r.getFloat('saldo_inicial'),
      data_saldo_inicial: r.getString('data_saldo_inicial'),
      ativa: r.getBool('ativa'),
    })
  }
  return e.json(200, { contas: list })
})

routerAdd('POST', '/backend/v1/dre/contas', (e) => {
  function validaSessao(papelMinimo) {
    const DRE_JWT_SECRET = $os.getenv('DRE_JWT_SECRET') || 'side3-dre-gerencial-v1'
    const header = String(e.request.header.get('Authorization') || '')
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
    return e.json(403, { error: 'Sessão do DRE necessária (papel admin ou sócio)' })
  }

  const body = e.requestInfo().body || {}
  const nome = String(body.nome || '').trim()
  const saldo = Number(body.saldo_inicial || 0)
  const dataSaldo = String(body.data_saldo_inicial || '').trim()
  if (!nome) {
    return e.json(400, { error: 'Informe o nome da conta' })
  }
  if (!Number.isFinite(saldo)) {
    return e.json(400, { error: 'Saldo inicial inválido' })
  }
  if (dataSaldo && !/^\d{4}-\d{2}-\d{2}$/.test(dataSaldo)) {
    return e.json(400, { error: 'Data do saldo inicial inválida' })
  }

  const col = $app.findCollectionByNameOrId('dre_contas')
  const rec = new Record(col)
  rec.set('nome', nome)
  rec.set('saldo_inicial', saldo)
  if (dataSaldo) rec.set('data_saldo_inicial', dataSaldo)
  rec.set('ativa', body.ativa === undefined ? true : !!body.ativa)
  rec.set('criado_por', String(body.criado_por || ''))
  $app.save(rec)

  return e.json(200, {
    id: rec.id,
    nome: nome,
    saldo_inicial: saldo,
    data_saldo_inicial: dataSaldo,
    ativa: rec.getBool('ativa'),
  })
})

routerAdd('PATCH', '/backend/v1/dre/contas/{id}', (e) => {
  function validaSessao(papelMinimo) {
    const DRE_JWT_SECRET = $os.getenv('DRE_JWT_SECRET') || 'side3-dre-gerencial-v1'
    const header = String(e.request.header.get('Authorization') || '')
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
    return e.json(403, { error: 'Sessão do DRE necessária (papel admin ou sócio)' })
  }

  let rec
  try {
    rec = $app.findRecordById('dre_contas', e.request.pathValue('id'))
  } catch (_) {
    return e.json(404, { error: 'Conta não encontrada' })
  }

  const body = e.requestInfo().body || {}
  if (body.nome !== undefined) {
    const nome = String(body.nome).trim()
    if (!nome) return e.json(400, { error: 'Informe o nome da conta' })
    rec.set('nome', nome)
  }
  if (body.saldo_inicial !== undefined) {
    const saldo = Number(body.saldo_inicial)
    if (!Number.isFinite(saldo)) return e.json(400, { error: 'Saldo inicial inválido' })
    rec.set('saldo_inicial', saldo)
  }
  if (body.data_saldo_inicial !== undefined) {
    const dataSaldo = String(body.data_saldo_inicial || '').trim()
    if (dataSaldo && !/^\d{4}-\d{2}-\d{2}$/.test(dataSaldo)) {
      return e.json(400, { error: 'Data do saldo inicial inválida' })
    }
    rec.set('data_saldo_inicial', dataSaldo)
  }
  if (body.ativa !== undefined) rec.set('ativa', !!body.ativa)
  $app.save(rec)

  return e.json(200, {
    id: rec.id,
    nome: rec.getString('nome'),
    saldo_inicial: rec.getFloat('saldo_inicial'),
    data_saldo_inicial: rec.getString('data_saldo_inicial'),
    ativa: rec.getBool('ativa'),
  })
})

routerAdd('DELETE', '/backend/v1/dre/contas/{id}', (e) => {
  function validaSessao(papelMinimo) {
    const DRE_JWT_SECRET = $os.getenv('DRE_JWT_SECRET') || 'side3-dre-gerencial-v1'
    const header = String(e.request.header.get('Authorization') || '')
    const t = header.trim()
    const raw = t.startsWith('Bearer ') ? t.slice(7).trim() : t.indexOf(' ') === -1 ? t : ''
    if (!raw) return null
    try {
      const payload = $security.parseJWT(raw, DRE_JWT_SECRET)
      if (!payload || !payload.sub || !payload.exp || payload.exp * 1000 < Date.now()) return null
      if (papelMinimo === 'admin' && payload.papel !== 'admin') return null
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
    rec = $app.findRecordById('dre_contas', e.request.pathValue('id'))
  } catch (_) {
    return e.json(404, { error: 'Conta não encontrada' })
  }

  // Conta com lançamentos vinculados (relation `conta`) não é excluída:
  // é desativada para preservar o histórico do caixa.
  let vinculada = null
  try {
    vinculada = $app.findFirstRecordByFilter('dre_lancamentos', 'conta = {:c}', { c: rec.id })
  } catch (_) {
    vinculada = null
  }
  if (vinculada) {
    rec.set('ativa', false)
    $app.save(rec)
    return e.json(200, { ok: true, desativada: true })
  }

  $app.delete(rec)
  return e.json(200, { ok: true, desativada: false })
})
