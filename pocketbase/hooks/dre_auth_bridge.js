// Autenticação das coleções do painel para a sessão do DRE.
//
// PROBLEMA: o login individual guarda no pb.authStore um JWT CUSTOMIZADO
// (assinado com DRE_JWT_SECRET, sub = id de um registro da coleção BASE
// dre_usuarios). O PocketBase não reconhece esse token como sessão de
// autenticação: trata a requisição como convidado e as coleções do painel
// (regra @request.auth.id != '') respondem 200 com items vazio — exatamente
// o sintoma do painel zerado (metrics === null no navegador).
//
// SOLUÇÃO: middleware global (routerUse) que roda ANTES do roteamento. Quando
// a requisição carrega um JWT DRE válido e ainda não tem auth nativa, buscamos
// o registro dre_usuarios e promovemos o registro a e.Auth — as regras
// @request.auth.id != '' passam a valer normalmente no handler da rota.
//
// SEGURANÇA / PLATAFORMA:
//   - rotas do painel admin (/_/) e de superusuários (/api/collections/_superusers)
//     NUNCA são tocadas;
//   - requisições já autenticadas (nativas ou superusuário, e.hasSuperuserAuth())
//     passam direto;
//   - só promove token com assinatura válida (parseJWT com o secret), sub
//     existente em dre_usuarios, usuário ativo e exp não vencido.
routerUse((e) => {
  const path = String(e.request.url.path || '')
  if (path.indexOf('/_/') === 0 || path.indexOf('/api/collections/_superusers') === 0) {
    e.next()
    return
  }
  if (e.Auth || e.hasSuperuserAuth()) {
    e.next()
    return
  }

  const header = String(e.request.header.get('Authorization') || '')
  if (header.indexOf('Bearer ') !== 0) {
    e.next()
    return
  }
  const raw = header.slice(7).trim()
  if (!raw) {
    e.next()
    return
  }

  const DRE_JWT_SECRET = $os.getenv('DRE_JWT_SECRET') || 'side3-dre-gerencial-v1'
  let payload = null
  try {
    payload = $security.parseJWT(raw, DRE_JWT_SECRET)
  } catch (_) {
    payload = null
  }
  // Token nativo do PocketBase (assinado com outro secret) cai aqui e segue o
  // fluxo padrão sem alteração.
  if (!payload || !payload.sub || !payload.exp || payload.exp * 1000 < Date.now()) {
    e.next()
    return
  }

  let rec
  try {
    rec = $app.findRecordById('dre_usuarios', payload.sub)
  } catch (_) {
    e.next()
    return
  }
  if (!rec.getBool('ativo')) {
    e.next()
    return
  }

  e.Auth = rec
  e.next()
})
