// DRE Gerencial — coleções próprias (100% manual, nunca na planilha):
//   - dre_lancamentos: entradas/saídas manuais por mês (recorrentes e variáveis)
//   - dre_meses_fechados: registro de fechamento MANUAL do mês (botão)
//   - dre_usuarios: logins individuais do DRE (Mari/Vitor/Lucas) com papéis
// Sincronizado com a regra: contratos ativos do Sheets chegam como SUGESTÃO
// (clientes_revenue status='Ativo'), a pessoa confirma e lança.
//
// Senha: a coleção guarda apenas um hash SHA-256 com salt fixo do app
// ($security.sha256(senha + SALT)) — o hook dre_gerencial.js compara com o
// mesmo algoritmo ($security.validatePassword não existe no JSVM do
// PocketBase v0.23+, nem $security.hashPassword).
migrate(
  (app) => {
    // ---------- dre_lancamentos ----------
    let col
    try {
      col = app.findCollectionByNameOrId('dre_lancamentos')
    } catch (_) {
      col = null
    }
    if (!col) {
      col = new Collection({
        name: 'dre_lancamentos',
        type: 'base',
        listRule: "@request.auth.id != ''",
        viewRule: "@request.auth.id != ''",
        createRule: "@request.auth.id != ''",
        updateRule: "@request.auth.id != ''",
        deleteRule: "@request.auth.id != ''",
        fields: [
          { name: 'tipo', type: 'select', maxSelect: 1, values: ['receita', 'despesa'] },
          {
            name: 'categoria',
            type: 'select',
            maxSelect: 1,
            values: [
              'Contratos mensais',
              'Projetos avulsos',
              'Folha',
              'Impostos',
              'Ferramentas',
              'Marketing',
              'Operacional',
              'Outros',
            ],
          },
          { name: 'descricao', type: 'text', required: true },
          { name: 'valor', type: 'number', required: true },
          { name: 'mes', type: 'text', required: true }, // "YYYY-MM"
          { name: 'natureza', type: 'select', maxSelect: 1, values: ['recorrente', 'variavel'] },
          { name: 'ativo', type: 'bool' },
          { name: 'criado_por', type: 'text' },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: [
          'CREATE INDEX idx_dre_lanc_mes ON dre_lancamentos (mes)',
          'CREATE INDEX idx_dre_lanc_tipo ON dre_lancamentos (tipo)',
        ],
      })
      app.save(col)
    }

    // ---------- dre_meses_fechados ----------
    let colMeses
    try {
      colMeses = app.findCollectionByNameOrId('dre_meses_fechados')
    } catch (_) {
      colMeses = null
    }
    if (!colMeses) {
      colMeses = new Collection({
        name: 'dre_meses_fechados',
        type: 'base',
        listRule: "@request.auth.id != ''",
        viewRule: "@request.auth.id != ''",
        createRule: "@request.auth.id != ''",
        updateRule: "@request.auth.id != ''",
        deleteRule: "@request.auth.id != ''",
        fields: [
          { name: 'mes', type: 'text', required: true }, // "YYYY-MM"
          { name: 'fechado_por', type: 'text' },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: ['CREATE UNIQUE INDEX idx_dre_mes_unique ON dre_meses_fechados (mes)'],
      })
      app.save(colMeses)
    }

    // ---------- dre_usuarios ----------
    let colUsu
    try {
      colUsu = app.findCollectionByNameOrId('dre_usuarios')
    } catch (_) {
      colUsu = null
    }
    if (!colUsu) {
      colUsu = new Collection({
        name: 'dre_usuarios',
        type: 'base',
        listRule: "@request.auth.id != ''",
        viewRule: "@request.auth.id != ''",
        // Somente admin (Lucas) cria/remove/altera acessos — validado no hook
        createRule: null,
        updateRule: null,
        deleteRule: null,
        fields: [
          { name: 'nome', type: 'text', required: true },
          { name: 'email', type: 'text', required: true },
          {
            name: 'papel',
            type: 'select',
            maxSelect: 1,
            values: ['admin', 'socio', 'financeiro'],
          },
          { name: 'senha_hash', type: 'text', hidden: true },
          { name: 'ativo', type: 'bool' },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: ['CREATE UNIQUE INDEX idx_dre_usu_email ON dre_usuarios (email)'],
      })
      app.save(colUsu)
    }

    // ---------- Logins iniciais: Mari, Vitor, Lucas ----------
    const DRE_SENHA_SALT = 'side3-dre-gerencial-v1'
    const hashSenha = (senha) => $security.sha256(senha + DRE_SENHA_SALT)

    const seed = [
      { nome: 'Lucas', email: 'lucas@side3.com', papel: 'admin', senha: 'lucas123' },
      { nome: 'Vitor', email: 'vitor@side3.com', papel: 'socio', senha: 'vitor123' },
      { nome: 'Mari', email: 'mari@side3.com', papel: 'financeiro', senha: 'mari123' },
    ]
    const usuCol = app.findCollectionByNameOrId('dre_usuarios')
    for (const s of seed) {
      let existing = null
      try {
        existing = app.findFirstRecordByFilter('dre_usuarios', 'email = {:e}', { e: s.email })
      } catch (_) {
        existing = null
      }
      if (existing) continue
      const rec = new Record(usuCol)
      rec.set('nome', s.nome)
      rec.set('email', s.email)
      rec.set('papel', s.papel)
      rec.set('ativo', true)
      rec.set('senha_hash', hashSenha(s.senha))
      app.save(rec)
      console.log('[0019] Login DRE criado:', s.nome, '(', s.papel, ')')
    }
  },
  (app) => {
    for (const name of ['dre_usuarios', 'dre_meses_fechados', 'dre_lancamentos']) {
      try {
        const c = app.findCollectionByNameOrId(name)
        app.delete(c)
      } catch (_) {}
    }
  },
)
