// Nova estrutura de categorias do DRE Gerencial (9 categorias fixas) +
// campo subcategoria + backfill idempotente dos lançamentos existentes.
//
// Estratégia: a coleção dre_lancamentos tem `categoria` como SELECT com 8
// valores antigos. As novas categorias são um conjunto FIXO e controlado
// (mesma lista do frontend), então:
//   1. backfill: mapeia cada valor antigo para a nova categoria (por SQL,
//      idempotente — só toca nos valores que ainda são do conjunto antigo);
//   2. recria o campo SELECT com os novos valores, preservando os dados.
// E adiciona `subcategoria` (texto opcional) e `data` (data, opcional —
// retrocompatível: competência continua no campo `mes`).

migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('dre_lancamentos')

    // 1. Backfill de dados por SQL (idempotente: só regrava valores antigos).
    const mapa = [
      ['Contratos mensais', 'Receita bruta'],
      ['Projetos avulsos', 'Receita bruta'],
      ['Folha', 'Custo dos serviços prestados'],
      ['Impostos', 'Deduções da receita'],
      ['Ferramentas', 'Despesas administrativas'],
      ['Marketing', 'Despesas comerciais'],
      ['Operacional', 'Despesas administrativas'],
    ]
    for (const [de, para] of mapa) {
      app
        .db()
        .newQuery('UPDATE dre_lancamentos SET categoria = {:para} WHERE categoria = {:de}')
        .bind({ de: de, para: para })
        .execute()
    }

    // 2. Campo categoria → SELECT com as 9 categorias novas (valores antigos
    //    já foram mapeados acima; qualquer sobra vai para "Outros").
    const oldField = col.fields.getByName('categoria')
    if (oldField && oldField.type === 'select') {
      col.fields.removeByName('categoria')
    }
    if (!col.fields.getByName('categoria')) {
      col.fields.add(
        new SelectField({
          name: 'categoria',
          required: true,
          maxSelect: 1,
          values: [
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
          ],
        }),
      )
    }

    // 3. Qualquer valor que sobrou fora do mapeamento (registro importado
    //    manualmente, por exemplo) vai para "Outros" para não violar o select.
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

    // 4. Novos campos: subcategoria (texto opcional) e data (opcional).
    if (!col.fields.getByName('subcategoria')) {
      col.fields.add(new TextField({ name: 'subcategoria', max: 200 }))
    }
    if (!col.fields.getByName('data')) {
      col.fields.add(new DateField({ name: 'data' }))
    }

    app.save(col)
  },
  (app) => {
    const col = app.findCollectionByNameOrId('dre_lancamentos')

    // Volta o mapeamento (aproximado) e restaura o select antigo.
    app
      .db()
      .newQuery(
        "UPDATE dre_lancamentos SET categoria = 'Outros' WHERE categoria NOT IN ({:a}, {:b}, {:c}, {:d}, {:e}, {:f}, {:g}, {:h})",
      )
      .bind({
        a: 'Contratos mensais',
        b: 'Projetos avulsos',
        c: 'Folha',
        d: 'Impostos',
        e: 'Ferramentas',
        f: 'Marketing',
        g: 'Operacional',
        h: 'Outros',
      })
      .execute()

    const campo = col.fields.getByName('categoria')
    if (campo) col.fields.removeByName('categoria')
    if (!col.fields.getByName('categoria')) {
      col.fields.add(
        new SelectField({
          name: 'categoria',
          required: true,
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
        }),
      )
    }
    const sub = col.fields.getByName('subcategoria')
    if (sub) col.fields.removeByName('subcategoria')
    const data = col.fields.getByName('data')
    if (data) col.fields.removeByName('data')

    app.save(col)
  },
)
