// Categorias fixas do DRE (estrutura nova), com subcategorias opcionais.

export type CategoriaId =
  | 'receita-bruta'
  | 'deducoes-receita'
  | 'custo-servicos'
  | 'despesas-administrativas'
  | 'despesas-comerciais'
  | 'pro-labore'
  | 'depreciacao'
  | 'resultado-financeiro'
  | 'distribuicao-lucros'
  // SÓ caixa (nunca entram no cálculo do DRE):
  | 'pagamento-impostos-das'
  | 'investimento-equipamentos'
  | 'emprestimos-recebidos'
  | 'pagamento-parcelas-emprestimos'
  | 'aporte-socios'

export interface CategoriaDef {
  id: CategoriaId
  nome: string
  /** Entrada (+) ou saída (−) na cascata por padrão. */
  naturezaFluxo: 'entrada' | 'saida'
  subcategorias: string[]
  /** Texto de apoio no formulário. */
  dica?: string
  /**
   * false = categoria SÓ de caixa: nunca entra no cálculo do DRE
   * (DAS, investimento, empréstimos, aporte). Padrão: true.
   */
  afetaDre?: boolean
  /**
   * false = não-caixa: entra no DRE mas nunca no fluxo de caixa
   * (depreciação é o único caso). Padrão: true.
   */
  eCaixa?: boolean
}

export const CATEGORIAS: CategoriaDef[] = [
  {
    id: 'receita-bruta',
    nome: 'Receita bruta',
    naturezaFluxo: 'entrada',
    subcategorias: ['Mensalidade de clientes', 'Projetos avulsos', 'Outros'],
    dica: 'Faturamento de clientes',
  },
  {
    id: 'deducoes-receita',
    nome: 'Deduções da receita',
    naturezaFluxo: 'saida',
    subcategorias: ['Simples Nacional (16,33%)', 'Cancelamentos', 'Descontos'],
    dica: 'Simples Nacional sobre o faturamento, cancelamentos e descontos — nunca despesa.',
  },
  {
    id: 'custo-servicos',
    nome: 'Custo dos serviços prestados',
    naturezaFluxo: 'saida',
    subcategorias: ['Folha/encargos de produção', 'Freelancers', 'Ferramentas de entrega'],
    dica: 'Time de produção, freelancers e ferramentas de entrega.',
  },
  {
    id: 'despesas-administrativas',
    nome: 'Despesas administrativas',
    naturezaFluxo: 'saida',
    subcategorias: ['Contador', 'Softwares internos', 'Internet/Telefone', 'Cursos e gestão'],
  },
  {
    id: 'despesas-comerciais',
    nome: 'Despesas comerciais',
    naturezaFluxo: 'saida',
    subcategorias: ['Tráfego/Marketing', 'Comissões', 'Eventos', 'Brindes'],
  },
  {
    id: 'pro-labore',
    nome: 'Pró-labore dos sócios',
    naturezaFluxo: 'saida',
    subcategorias: ['Sócio 1', 'Sócio 2', 'Outros'],
  },
  {
    id: 'depreciacao',
    nome: 'Depreciação',
    naturezaFluxo: 'saida',
    subcategorias: ['Equipamentos', 'Notebooks'],
    dica: 'Equipamentos (notebooks etc.) — pode ficar zerada.',
  },
  {
    id: 'resultado-financeiro',
    nome: 'Resultado financeiro',
    naturezaFluxo: 'saida',
    subcategorias: [
      'Tarifas bancárias',
      'Taxas de cartão/gateway',
      'Juros',
      'Rendimentos de aplicação',
    ],
    dica: 'Saída: tarifas, taxas de cartão/gateway, juros. Entrada: rendimentos de aplicação.',
  },
  {
    id: 'distribuicao-lucros',
    nome: 'Distribuição de lucros e retiradas',
    naturezaFluxo: 'saida',
    subcategorias: ['Distribuição de lucros', 'Retiradas dos sócios'],
    dica: 'Não é despesa — não entra no cálculo do lucro. Exibida abaixo do lucro líquido.',
    // Entra no caixa (pagamento aos sócios), mas fica ABAIXO do lucro líquido
    // — nunca deduz o resultado.
    afetaDre: false,
  },
  // ---------- Categorias SÓ de caixa (nunca entram no DRE) ----------
  {
    id: 'pagamento-impostos-das',
    nome: 'Pagamento de impostos (DAS)',
    naturezaFluxo: 'saida',
    subcategorias: ['DAS', 'Impostos retidos'],
    dica: 'No DRE o imposto é automático (alíquota × receita bruta) — o DAS pago entra só no caixa.',
    afetaDre: false,
  },
  {
    id: 'investimento-equipamentos',
    nome: 'Investimentos/compra de equipamentos',
    naturezaFluxo: 'saida',
    subcategorias: ['Equipamentos', 'Notebooks', 'Mobiliário'],
    dica: 'Sai do caixa; no DRE vira depreciação (que é DRE-only, não-caixa).',
    afetaDre: false,
  },
  {
    id: 'emprestimos-recebidos',
    nome: 'Empréstimos recebidos',
    naturezaFluxo: 'entrada',
    subcategorias: ['Empréstimo bancário', 'Empréstimo de sócio'],
    dica: 'Entra no caixa; não é receita — não afeta o DRE.',
    afetaDre: false,
  },
  {
    id: 'pagamento-parcelas-emprestimos',
    nome: 'Pagamento de parcelas de empréstimos',
    naturezaFluxo: 'saida',
    subcategorias: ['Principal', 'Juros do empréstimo'],
    dica: 'Saída de caixa; não é despesa do DRE.',
    afetaDre: false,
  },
  {
    id: 'aporte-socios',
    nome: 'Aporte dos sócios',
    naturezaFluxo: 'entrada',
    subcategorias: ['Aporte em dinheiro', 'Aporte em equipamento'],
    dica: 'Entrada de caixa dos sócios; não é receita — não afeta o DRE.',
    afetaDre: false,
  },
]

export const CATEGORIAS_POR_ID = Object.fromEntries(CATEGORIAS.map((c) => [c.id, c])) as Record<
  CategoriaId,
  CategoriaDef
>

export function categoriaDe(id: string | null | undefined): CategoriaDef | null {
  if (!id) return null
  return CATEGORIAS.find((c) => c.id === id) ?? null
}

export function nomeCategoria(id: string | null | undefined): string {
  if (!id) return 'Sem categoria'
  return CATEGORIAS.find((c) => c.id === id)?.nome ?? id
}

/** Tipos de lançamento: tipo = direção do fluxo de caixa. */
export type TipoLancamento = 'entrada' | 'saida'

/**
 * Apenas a categoria "Resultado financeiro" aceita os dois fluxos:
 * saída (tarifas, juros) e entrada (rendimentos).
 */
export function tiposAceitos(categoriaId: string): TipoLancamento[] {
  return categoriaId === 'resultado-financeiro'
    ? ['entrada', 'saida']
    : [CATEGORIAS.find((c) => c.id === categoriaId)?.naturezaFluxo ?? 'saida']
}

export function categoriaIds(): CategoriaId[] {
  return CATEGORIAS.map((c) => c.id)
}

/** ID de uma categoria pelo nome (para busca amigável na UI). */
export function categoriaIdPorNome(nome: string): CategoriaId | null {
  return CATEGORIAS.find((c) => c.nome.toLowerCase() === nome.trim().toLowerCase())?.id ?? null
}
