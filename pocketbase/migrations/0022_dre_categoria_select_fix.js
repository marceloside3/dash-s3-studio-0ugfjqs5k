// Correção do SELECT `categoria` de dre_lancamentos.
//
// SINTOMA: editar/salvar lançamento devolvia 400 "Failed to update record" —
// a coleção ainda tinha `categoria` como select com os 8 valores ANTIGOS
// ("Contratos mensais", "Folha", …) enquanto as linhas já guardam os NOMES
// novos ("Receita bruta", …). A recriação de campo da migração 0021 não
// persistiu no banco ativo; só o backfill SQL dela rodou.
//
// ESTRATÉGIA (idempotente, preserva dados):
//   1. mapeia qualquer valor antigo remanescente para o nome novo;
//   2. valores fora do conjunto novo → "Outros";
//   3. ATUALIZA o campo select in-place (field.set('values', …)) em vez de
//      remover/recriar — nunca derruba a coluna nem perde dados;
//   4. garante subcategoria (text) e data (date).

migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('dre_lancamentos')

    const valoresNovos = [
      'Receita bruta',
      'Deduções da receita',
      'Custo dos serviços prestados',
      'Despesas administrativas',
      'Despesas comerciais',
      'Pró-labore dos sócios',
      'Depreciação',
      'Resultado financeiro',
      'Distribuição de lucros e retiradas',
      'Outros',
    ]

    // 1. Backfill de valores antigos (idempotente).
    const mapa = [
      ['Contratos mensais', 'Receita bruta'],
      ['Projetos avulsos', 'Receita bruta'],
      ['Folha', 'Custo dos serviços prestados'],
      ['Impostos', 'Deduções da receita'],
      ['Ferramentas', 'Despesas administrativas'],
      ['Marketing', 'Despesas comerciais'],
      ['Operacional', 'Despesas administrativas'],
      ['receita-bruta', 'Receita bruta'],
      ['deducoes-receita', 'Deduções da receita'],
      ['custo-servicos', 'Custo dos serviços prestados'],
      ['despesas-administrativas', 'Despesas administrativas'],
      ['despesas-comerciais', 'Despesas comerciais'],
      ['pro-labore', 'Pró-labore dos sócios'],
      ['depreciacao', 'Depreciação'],
      ['resultado-financeiro', 'Resultado financeiro'],
      ['distribuicao-lucros', 'Distribuição de lucros e retiradas'],
    ]
    for (const [de, para] of mapa) {
      app
        .db()
        .newQuery('UPDATE dre_lancamentos SET categoria = {:para} WHERE categoria = {:de}')
        .bind({ de: de, para: para })
        .execute()
    }

    // 2. Sobra qualquer valor fora do conjunto novo → "Outros".
    const placeholders = valoresNovos.map((_, i) => `{:v${i}}`).join(', ')
    const binds = {}
    valoresNovos.forEach((v, i) => {
      binds[`v${i}`] = v
    })
    app
      .db()
      .newQuery(
        `UPDATE dre_lancamentos SET categoria = 'Outros' WHERE categoria NOT IN (${placeholders})`,
      )
      .bind(binds)
      .execute()

    // 3. Campo select IN-PLACE: edita o campo existente por atribuição direta
    //    (padrão do JSVM do PocketBase — fields não têm método .set) e só
    //    recria se o campo não existir. Nunca remove/recria: isso derrubaria
    //    a coluna e apagaria os valores gravados.
    const field = col.fields.getByName('categoria')
    if (!field) {
      col.fields.add(
        new SelectField({
          name: 'categoria',
          required: true,
          maxSelect: 1,
          values: valoresNovos,
        }),
      )
    } else {
      field.values = valoresNovos
      field.required = true
      field.maxSelect = 1
    }

    // 4. Campos auxiliares (idempotente).
    if (!col.fields.getByName('subcategoria')) {
      col.fields.add(new TextField({ name: 'subcategoria', max: 200 }))
    }
    if (!col.fields.getByName('data')) {
      col.fields.add(new DateField({ name: 'data' }))
    }

    app.save(col)
  },
  // Down: no-op seguro — restaurar os 8 valores antigos apagaria dados novos.
  (app) => {},
)
