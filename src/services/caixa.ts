// Fluxo de caixa — cálculos sobre os lançamentos do DRE.
// REGRA DE DATAS: o caixa usa SEMPRE data de pagamento (realizado) ou data de
// vencimento (projetado) — nunca a competência (mes), que é a base do DRE.
// Depreciação é DRE-only (nunca entra no caixa); as categorias afetaDre:false
// (DAS, investimento, empréstimos, aporte, distribuição) entram SÓ no caixa.

import {
  listContas,
  listLancamentos,
  mesCurto,
  statusEfetivo,
  updateLancamento,
  type DreConta,
  type DreLancamento,
  type DreLancamentoInput,
} from './dre'
import type { CategoriaId } from './dreCategorias'

// Os componentes do caixa importam formatBRL daqui — reexporta do serviço do DRE.
export { formatBRL } from './dre'

export type VisaoCaixa = 'diaria' | 'semanal' | 'mensal'

export const STATUS_LABEL: Record<string, string> = {
  pago: 'Pago',
  a_pagar: 'A pagar',
  a_receber: 'A receber',
  recebido: 'Recebido',
  atrasado: 'Atrasado',
}

export function statusClasse(s: string | undefined): string {
  switch (s) {
    case 'pago':
    case 'recebido':
      return 'bg-emerald-100 text-emerald-700'
    case 'atrasado':
      return 'bg-rose-100 text-rose-700'
    case 'a_pagar':
      return 'bg-amber-100 text-amber-700'
    case 'a_receber':
      return 'bg-sky-100 text-sky-700'
    default:
      return 'bg-slate-100 text-slate-600'
  }
}

/* ------------------------------ datas helpers ------------------------------ */

function toKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`
}

export function hojeISO(): string {
  return toKey(new Date())
}

function parseISO(iso: string): Date | null {
  const partes = String(iso || '')
    .slice(0, 10)
    .split('-')
    .map(Number)
  if (partes.length !== 3 || !partes[0] || !partes[1] || !partes[2]) return null
  return new Date(partes[0], partes[1] - 1, partes[2])
}

function addDias(d: Date, dias: number): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  x.setDate(x.getDate() + dias)
  return x
}

function addMesesKey(key: string, n: number): string {
  const [y, m] = key.split('-').map(Number)
  if (!y || !m) return key
  const d = new Date(y, m - 1 + n, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

function fimDoMesKey(key: string): string {
  const [y, m] = key.split('-').map(Number)
  if (!y || !m) return key
  return toKey(new Date(y, m, 0))
}

function segundaFeira(d: Date): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  const dow = (x.getDay() + 6) % 7 // 0 = segunda
  x.setDate(x.getDate() - dow)
  return x
}

/** "2026-12-31" → "31/12". */
export function formatDataCurta(iso?: string): string {
  if (!iso) return '—'
  const d = parseISO(iso)
  if (!d) return iso
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
}

export function formatData(iso?: string): string {
  if (!iso) return '—'
  const d = parseISO(iso)
  if (!d) return iso
  return d.toLocaleDateString('pt-BR')
}

/* ------------------------- classificação dos fluxos ------------------------ */

export type BlocoCaixa = 'entradas-op' | 'saidas-op' | 'investimentos' | 'financiamentos'

const CATS_ENTRADAS_OP: CategoriaId[] = ['receita-bruta']
// Saídas operacionais: equipe, freelas, ferramentas, adm, comercial,
// pró-labore, impostos pagos (DAS) e tarifas (resultado financeiro na saída).
const CATS_SAIDAS_OP: CategoriaId[] = [
  'custo-servicos',
  'despesas-administrativas',
  'despesas-comerciais',
  'pro-labore',
  'pagamento-impostos-das',
]
const CATS_INVESTIMENTOS: CategoriaId[] = ['investimento-equipamentos']
// Financiamentos: empréstimos, aportes, parcelas de empréstimos e
// distribuição de lucros/retiradas (abaixo do lucro, mas sai do caixa).
const CATS_FINANCIAMENTOS: CategoriaId[] = [
  'emprestimos-recebidos',
  'aporte-socios',
  'pagamento-parcelas-emprestimos',
  'distribuicao-lucros',
]

export interface FluxoData {
  item: DreLancamento
  /** Data do fluxo no caixa (pagamento ou vencimento), "YYYY-MM-DD". */
  data: string
  /** Valor com sinal: entrada +, saída −. */
  valor: number
  realizado: boolean
  bloco: BlocoCaixa | null
}

function blocoDoItem(item: DreLancamento): BlocoCaixa | null {
  const cat = item.categoria
  // Depreciação: DRE-only — nunca é caixa (eCaixa: false).
  if (cat === 'depreciacao') return null
  if (cat === 'resultado-financeiro') {
    return item.tipo === 'entrada' ? 'entradas-op' : 'saidas-op'
  }
  if (CATS_ENTRADAS_OP.includes(cat)) return 'entradas-op'
  if (CATS_SAIDAS_OP.includes(cat)) return 'saidas-op'
  if (CATS_INVESTIMENTOS.includes(cat)) return 'investimentos'
  if (CATS_FINANCIAMENTOS.includes(cat)) return 'financiamentos'
  return null
}

/**
 * Converte um lançamento num fluxo de caixa (ou null quando não tem data de
 * caixa alguma). Liquidado → realizado na data de pagamento (fallback:
 * vencimento/emissão). Não liquidado → projetado no vencimento.
 */
export function fluxoDoItem(item: DreLancamento): FluxoData | null {
  if (!item || !item.id) return null
  const bloco = blocoDoItem(item)
  if (!bloco) return null
  const valor =
    item.tipo === 'entrada' ? Math.abs(Number(item.valor) || 0) : -Math.abs(Number(item.valor) || 0)
  const liquidado =
    Boolean(item.data_pagamento) || item.status === 'pago' || item.status === 'recebido'
  if (liquidado) {
    const data = item.data_pagamento || item.data_vencimento || item.data || ''
    if (!data) return null
    return { item, data: data.slice(0, 10), valor, realizado: true, bloco }
  }
  const data = item.data_vencimento || ''
  if (!data) return null
  return { item, data: data.slice(0, 10), valor, realizado: false, bloco }
}

export function fluxosDe(itens: DreLancamento[]): FluxoData[] {
  return (itens || []).map((i) => fluxoDoItem(i)).filter((f): f is FluxoData => f !== null)
}

export async function carregarCaixa(): Promise<{ itens: DreLancamento[]; contas: DreConta[] }> {
  const [itens, contas] = await Promise.all([listLancamentos(), listContas()])
  return { itens, contas }
}

/* ------------------------------ filtros/saldo ------------------------------ */

export interface FiltroCaixa {
  /** "YYYY-MM-DD" ou '' (sem limite). */
  de: string
  ate: string
  /** id da conta ou '' (todas). */
  conta: string
}

export function filtrarFluxos(fluxos: FluxoData[], filtro: FiltroCaixa): FluxoData[] {
  return fluxos.filter((f) => {
    if (filtro.de && f.data < filtro.de) return false
    if (filtro.ate && f.data > filtro.ate) return false
    if (filtro.conta && (f.item.conta || '') !== filtro.conta) return false
    return true
  })
}

/** Soma dos saldos iniciais das contas (ativas; ou só as ids passadas). */
export function saldoInicialBase(contas: DreConta[], idsFiltrados?: string[] | null): number {
  return (contas || [])
    .filter((c) => c && c.ativa !== false && (!idsFiltrados || idsFiltrados.includes(c.id)))
    .reduce((s, c) => s + (Number(c.saldo_inicial) || 0), 0)
}

/* -------------------------------- Resumo ---------------------------------- */

export interface ResumoCaixa {
  saldoAtual: number
  entradasMes: number
  saidasMes: number
  projetado30: number
  projetado60: number
  projetado90: number
}

export function calcularResumo(
  fluxos: FluxoData[],
  contas: DreConta[],
  hoje: Date = new Date(),
): ResumoCaixa {
  const hojeKey = toKey(hoje)
  const saldoBase = saldoInicialBase(contas)
  // data_saldo_inicial mais antiga entre as contas: fluxos anteriores a ela
  // já estão embutidos no saldo inicial (evita dupla contagem).
  const cortes = (contas || [])
    .filter((c) => c && c.ativa !== false && c.data_saldo_inicial)
    .map((c) => String(c.data_saldo_inicial).slice(0, 10))
  const corte = cortes.length ? cortes.reduce((a, b) => (a < b ? a : b)) : ''
  const dentroDoCorte = (f: FluxoData) => !corte || f.data >= corte

  const realizados = fluxos.filter((f) => f.realizado && dentroDoCorte(f))
  const saldoAtual =
    saldoBase + realizados.filter((f) => f.data <= hojeKey).reduce((s, f) => s + f.valor, 0)

  const mesKey = hojeKey.slice(0, 7)
  const noMes = realizados.filter((f) => f.data.slice(0, 7) === mesKey)
  const entradasMes = noMes.filter((f) => f.valor > 0).reduce((s, f) => s + f.valor, 0)
  // Math.abs normaliza -0 → 0 (evita "− -R$ 0,00" na formatação do card).
  const saidasMes = Math.abs(noMes.filter((f) => f.valor < 0).reduce((s, f) => s + f.valor, 0))

  const projetado = (dias: number) => {
    const limite = toKey(addDias(hoje, dias))
    return (
      saldoAtual +
      fluxos
        .filter((f) => !f.realizado && f.data > hojeKey && f.data <= limite)
        .reduce((s, f) => s + f.valor, 0)
    )
  }

  return {
    saldoAtual,
    entradasMes,
    saidasMes,
    projetado30: projetado(30),
    projetado60: projetado(60),
    projetado90: projetado(90),
  }
}

/* ----------------------------- Demonstrativo ------------------------------ */

export interface LinhaDemo {
  key: BlocoCaixa | 'caixa-op' | 'saldo-final'
  label: string
  valor: number
  itens: DreLancamento[]
}

export interface BucketCaixa {
  key: string
  label: string
  saldoInicial: number
  entradasOp: number
  saidasOp: number // negativo
  caixaOperacional: number
  investimentos: number // negativo
  financiamentos: number // com sinal
  saldoFinal: number
  linhas: LinhaDemo[]
}

const LABEL_BLOCO: Record<BlocoCaixa, string> = {
  'entradas-op': '(+) Entradas operacionais (recebimentos)',
  'saidas-op':
    '(−) Saídas operacionais (equipe, ferramentas, adm, comercial, pró-labore, impostos)',
  investimentos: '(−) Investimentos (equipamentos)',
  financiamentos: '(+/−) Financiamentos (empréstimos, aportes, distribuição de lucros)',
}

function chaveBucket(data: string, visao: VisaoCaixa): string {
  if (visao === 'mensal') return data.slice(0, 7)
  if (visao === 'diaria') return data.slice(0, 10)
  const d = parseISO(data)
  return d ? toKey(segundaFeira(d)) : data
}

function labelBucket(key: string, visao: VisaoCaixa): string {
  if (visao === 'mensal') return mesCurto(key)
  if (visao === 'diaria') return formatDataCurta(key)
  const fim = addDias(parseISO(key) ?? new Date(), 6)
  return `sem. ${formatDataCurta(key)}–${formatDataCurta(toKey(fim))}`
}

/**
 * Demonstrativo por mês/semana/dia: Saldo inicial → entradas operacionais →
 * saídas operacionais → caixa operacional → investimentos → financiamentos →
 * saldo final. Saldo final de um bucket vira saldo inicial do próximo.
 */
export function construirBuckets(
  fluxos: FluxoData[],
  visao: VisaoCaixa,
  saldoBase: number,
): BucketCaixa[] {
  const grupos = new Map<string, FluxoData[]>()
  for (const f of fluxos) {
    const k = chaveBucket(f.data, visao)
    const arr = grupos.get(k) || []
    arr.push(f)
    grupos.set(k, arr)
  }
  const chaves = Array.from(grupos.keys()).sort()
  const buckets: BucketCaixa[] = []
  let saldo = saldoBase
  for (const k of chaves) {
    const fs = grupos.get(k) ?? []
    const doBloco = (b: BlocoCaixa) => fs.filter((f) => f.bloco === b)
    const somar = (b: BlocoCaixa) => doBloco(b).reduce((s, f) => s + f.valor, 0)
    const entradasOp = somar('entradas-op')
    const saidasOp = somar('saidas-op') // negativo
    const investimentos = somar('investimentos') // negativo
    const financiamentos = somar('financiamentos')
    const caixaOperacional = entradasOp + saidasOp
    const saldoFinal = saldo + caixaOperacional + investimentos + financiamentos
    const linhas: LinhaDemo[] = [
      {
        key: 'entradas-op',
        label: LABEL_BLOCO['entradas-op'],
        valor: entradasOp,
        itens: doBloco('entradas-op').map((f) => f.item),
      },
      {
        key: 'saidas-op',
        label: LABEL_BLOCO['saidas-op'],
        valor: saidasOp,
        itens: doBloco('saidas-op').map((f) => f.item),
      },
      {
        key: 'caixa-op',
        label: '= Caixa operacional',
        valor: caixaOperacional,
        itens: [],
      },
      {
        key: 'investimentos',
        label: LABEL_BLOCO.investimentos,
        valor: investimentos,
        itens: doBloco('investimentos').map((f) => f.item),
      },
      {
        key: 'financiamentos',
        label: LABEL_BLOCO.financiamentos,
        valor: financiamentos,
        itens: doBloco('financiamentos').map((f) => f.item),
      },
      {
        key: 'saldo-final',
        label: '= Saldo final',
        valor: saldoFinal,
        itens: fs.map((f) => f.item),
      },
    ]
    buckets.push({
      key: k,
      label: labelBucket(k, visao),
      saldoInicial: saldo,
      entradasOp,
      saidasOp,
      caixaOperacional,
      investimentos,
      financiamentos,
      saldoFinal,
      linhas,
    })
    saldo = saldoFinal
  }
  return buckets
}

/* --------------------------------- Gráfico --------------------------------- */

export interface PontoSaldo {
  label: string
  mes: string
  realizado: number | null
  projetado: number | null
}

/**
 * Série mensal: linha cheia = saldo realizado (por data de pagamento);
 * tracejada = saldo projetado (por vencimento de A pagar/A receber), do mês
 * atual até 6 meses à frente. Meses negativos ficam marcados no payload.
 */
export function serieSaldoMensal(
  fluxos: FluxoData[],
  saldoBase: number,
  hoje: Date = new Date(),
): PontoSaldo[] {
  const hojeKey = toKey(hoje)
  const mesAtualKey = hojeKey.slice(0, 7)
  const saldoAtual =
    saldoBase +
    fluxos.filter((f) => f.realizado && f.data <= hojeKey).reduce((s, f) => s + f.valor, 0)

  const datas = fluxos
    .map((f) => f.data)
    .filter(Boolean)
    .sort()
  const primeiroMes = datas.length ? datas[0].slice(0, 7) : mesAtualKey
  const min =
    primeiroMes < addMesesKey(mesAtualKey, -2) ? primeiroMes : addMesesKey(mesAtualKey, -2)
  const max = addMesesKey(mesAtualKey, 6)

  const meses: string[] = []
  let cursor = min
  while (cursor <= max) {
    meses.push(cursor)
    cursor = addMesesKey(cursor, 1)
  }

  const pontos: PontoSaldo[] = []
  let saldoRealizado = saldoBase
  let saldoProjetado = saldoAtual
  for (const m of meses) {
    const fim = fimDoMesKey(m)
    if (m < mesAtualKey) {
      saldoRealizado += fluxos
        .filter((f) => f.realizado && f.data.slice(0, 7) === m)
        .reduce((s, f) => s + f.valor, 0)
      pontos.push({ label: mesCurto(m), mes: m, realizado: saldoRealizado, projetado: null })
    } else if (m === mesAtualKey) {
      const realizadoNoMes = fluxos
        .filter((f) => f.realizado && f.data.slice(0, 7) === m && f.data <= hojeKey)
        .reduce((s, f) => s + f.valor, 0)
      saldoRealizado += realizadoNoMes
      const projNoMes = fluxos
        .filter((f) => !f.realizado && f.data > hojeKey && f.data <= fim)
        .reduce((s, f) => s + f.valor, 0)
      pontos.push({
        label: mesCurto(m),
        mes: m,
        realizado: saldoRealizado,
        projetado: saldoProjetado + projNoMes,
      })
      saldoProjetado += projNoMes
    } else {
      saldoProjetado += fluxos
        .filter((f) => !f.realizado && f.data.slice(0, 7) === m)
        .reduce((s, f) => s + f.valor, 0)
      pontos.push({ label: mesCurto(m), mes: m, realizado: null, projetado: saldoProjetado })
    }
  }
  return pontos
}

/* ---------------------------------- Listas --------------------------------- */

/** Entradas vencidas e sem pagamento ("A receber atrasado"). */
export function aReceberAtrasado(itens: DreLancamento[], hoje: Date = new Date()): DreLancamento[] {
  return (itens || [])
    .filter((i) => i?.tipo === 'entrada' && statusEfetivo(i, hoje) === 'atrasado')
    .sort((a, b) => String(a.data_vencimento || '').localeCompare(String(b.data_vencimento || '')))
}

/** Saídas a pagar com vencimento nos próximos 7 dias (inclui hoje). */
export function aPagarProximos7Dias(
  itens: DreLancamento[],
  hoje: Date = new Date(),
): DreLancamento[] {
  const inicio = toKey(hoje)
  const fim = toKey(addDias(hoje, 7))
  return (itens || [])
    .filter((i) => {
      if (!i || statusEfetivo(i, hoje) !== 'a_pagar') return false
      const v = String(i.data_vencimento || '')
      return v >= inicio && v <= fim
    })
    .sort((a, b) => String(a.data_vencimento || '').localeCompare(String(b.data_vencimento || '')))
}

/* ----------------------------- Marcar como pago ---------------------------- */

/**
 * Grava data de pagamento + status pago/recebido num lançamento existente
 * (update, nunca create). A data vem do diálogo "Marcar como pago" (padrão hoje).
 */
export async function marcarComoPago(
  item: DreLancamento,
  dataPagamento: string,
): Promise<DreLancamento> {
  const input: DreLancamentoInput = {
    tipo: item.tipo,
    categoria: item.categoria,
    subcategoria: item.subcategoria || undefined,
    descricao: item.descricao,
    valor: item.valor,
    data: item.data || undefined,
    mes: item.mes,
    data_vencimento: item.data_vencimento || undefined,
    data_pagamento: dataPagamento,
    status: item.tipo === 'entrada' ? 'recebido' : 'pago',
    conta: item.conta || undefined,
    cliente_fornecedor: item.cliente_fornecedor || undefined,
  }
  return updateLancamento(item.id, input)
}
