import pb from '@/lib/pocketbase/client'
import {
  CATEGORIAS,
  CATEGORIAS_POR_ID,
  categoriaIdPorNome,
  categoriaIds,
  nomeCategoria,
  type CategoriaId,
  type TipoLancamento,
} from './dreCategorias'

export type { CategoriaId, TipoLancamento }

export interface DreLancamento {
  id: string
  tipo: TipoLancamento
  categoria: CategoriaId
  subcategoria?: string
  descricao: string
  valor: number
  data?: string
  mes: string // "YYYY-MM" — competência
  natureza?: 'recorrente' | 'variavel'
  criado_por?: string
  created: string
}

export interface DreLancamentoInput {
  tipo: TipoLancamento
  categoria: CategoriaId
  subcategoria?: string
  descricao: string
  valor: number
  data?: string
  mes: string
}

/* ---------------- Categorias legadas → novas (referência do backfill) ----------------
 * receita: Contratos mensais | Projetos avulsos | Outros → receita-bruta
 * despesa: Folha → custo-servicos | Impostos → deducoes-receita |
 *          Ferramentas → custo-servicos | Marketing → despesas-comerciais |
 *          Operacional → despesas-administrativas | Outros → despesas-administrativas
 */

/**
 * O PocketBase armazena `categoria` como SELECT com os NOMES fixos
 * ("Receita bruta", "Custo dos serviços prestados", …) — não com os IDs do
 * frontend. Create/update precisam traduzir ID → nome, senão o select recusa
 * o valor (400 "Failed to update record").
 */
export function categoriaParaBackend(id: CategoriaId): string {
  return CATEGORIAS_POR_ID[id]?.nome ?? 'Outros'
}

/** Valor cru do banco (ID ou nome) → CategoriaId válido para o tipo. */
function resolverCategoria(valor: unknown, tipo: TipoLancamento): CategoriaId {
  if (typeof valor === 'string' && valor) {
    if (categoriaIds().includes(valor as CategoriaId)) return valor as CategoriaId
    const porNome = categoriaIdPorNome(valor)
    if (porNome) return porNome
  }
  // Fallback seguro: 1ª categoria coerente com o tipo — nunca crash.
  return tipo === 'entrada' ? 'receita-bruta' : 'despesas-administrativas'
}

/* ---------------------------------- Sessão --------------------------------- */

export type DrePapel = 'admin' | 'socio' | 'financeiro'

export interface DreUsuarioSessao {
  id: string
  nome: string
  email: string
  papel: 'admin' | 'socio' | 'financeiro'
}

interface SessaoGuardada {
  token: string
  usuario: DreUsuarioSessao
}

function lerSessaoGuardada(): SessaoGuardada | null {
  try {
    const raw = localStorage.getItem('dre_session')
    if (!raw) return null
    const data = JSON.parse(raw) as Partial<SessaoGuardada>
    if (!data?.token || !data?.usuario?.id || !data.usuario?.papel) return null
    return { token: data.token, usuario: data.usuario as DreUsuarioSessao }
  } catch {
    return null
  }
}

/** exp (em segundos) do JWT da sessão DRE; null se não decodificável. */
function jwtExpSegundos(token: string): number | null {
  try {
    const parte = token.split('.')[1]
    if (!parte) return null
    const json = atob(parte.replace(/-/g, '+').replace(/_/g, '/'))
    const payload = JSON.parse(json) as { exp?: unknown }
    return typeof payload.exp === 'number' ? payload.exp : null
  } catch {
    return null
  }
}

function sessaoExpirada(token: string): boolean {
  const exp = jwtExpSegundos(token)
  // Sem exp legível, não bloqueia (o servidor valida de qualquer forma).
  return exp !== null && exp * 1000 < Date.now()
}

export function getDreSession(): DreUsuarioSessao | null {
  const s = lerSessaoGuardada()
  if (!s || sessaoExpirada(s.token)) return null
  return s.usuario
}

/**
 * Sessão guardada (token + usuário) apenas se o token ainda é válido.
 * Token vencido limpa o storage e devolve null — quem chama manda para o login
 * em vez de fazer requisições como convidado (listas 200 vazias, create 400
 * "Failed to create record." sem detalhe de campo).
 */
export function sessaoDreValida(): SessaoGuardada | null {
  const s = lerSessaoGuardada()
  if (!s) return null
  if (sessaoExpirada(s.token)) {
    localStorage.removeItem('dre_session')
    pb.authStore.clear()
    return null
  }
  return s
}

/**
 * Garante que o authStore do SDK carrega o token da sessão DRE — a ponte
 * dre_auth_bridge.js é quem promove esse token a e.auth no servidor. Chamar
 * ANTES de qualquer acesso a coleção do DRE; lança mensagem amigável quando a
 * sessão não existe ou venceu.
 */
function garantirAuthDre(): void {
  const s = sessaoDreValida()
  if (!s) {
    throw new Error('Sua sessão do DRE expirou — entre novamente para continuar.')
  }
  if (pb.authStore.token !== s.token) {
    pb.authStore.save(s.token, {
      ...s.usuario,
      collectionId: '',
      collectionName: 'dre_usuarios',
    } as never)
  }
}

export function dreLogout(): void {
  localStorage.removeItem('dre_session')
  pb.authStore.clear()
}

export interface DreLoginResult {
  token: string
  usuario: { id: string; nome: string; email: string; papel: DrePapel }
}

export async function dreLogin(email: string, senha: string): Promise<DreLoginResult> {
  const res = await pb.send('/backend/v1/dre/login', {
    method: 'POST',
    body: { email, senha },
  })
  const data = res as unknown as DreLoginResult
  if (!data?.token || !data?.usuario) {
    throw new Error('Resposta de login inválida')
  }
  localStorage.setItem('dre_session', JSON.stringify({ token: data.token, usuario: data.usuario }))
  pb.authStore.save(data.token, {
    ...data.usuario,
    collectionId: '',
    collectionName: 'dre_usuarios',
  } as never)
  return data
}

export interface DreUsuario {
  id: string
  nome: string
  email: string
  papel: DrePapel
  ativo: boolean
}

export async function listDreUsuarios(): Promise<DreUsuario[]> {
  const res = (await pb.send('/backend/v1/dre/usuarios', { method: 'GET' })) as unknown as {
    usuarios: DreUsuario[]
  }
  return res.usuarios || []
}

export async function createDreUsuario(input: {
  nome: string
  email: string
  papel: DrePapel
  senha: string
}): Promise<void> {
  await pb.send('/backend/v1/dre/usuarios', { method: 'POST', body: input })
}

export async function updateDreUsuario(
  id: string,
  patch: Partial<{ nome: string; papel: DrePapel; senha: string; ativo: boolean }>,
): Promise<void> {
  await pb.send(`/backend/v1/dre/usuarios/${id}`, { method: 'PATCH', body: patch })
}

export async function deleteDreUsuario(id: string): Promise<void> {
  await pb.send(`/backend/v1/dre/usuarios/${id}`, { method: 'DELETE' })
}

export async function duplicarProximoMes(item: DreLancamento): Promise<DreLancamento> {
  // Registro antigo/quebrado pode chegar sem mes — não pode derrubar a página.
  if (!item?.mes || typeof item.mes !== 'string') {
    throw new Error('Lançamento sem competência (mes) — não é possível duplicar')
  }
  const [y, m] = item.mes.split('-').map(Number)
  const next = new Date(Date.UTC(y, m, 1))
  const nextMes = `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, '0')}`
  return createLancamento({
    tipo: item.tipo,
    categoria: item.categoria,
    subcategoria: item.subcategoria,
    descricao: item.descricao,
    valor: item.valor,
    mes: nextMes,
  })
}

/* ------------------------------- Lançamentos ------------------------------- */

function normalizarLancamento(raw: unknown): DreLancamento | null {
  if (typeof raw !== 'object' || raw === null) return null
  const r = raw as Record<string, unknown>
  const id = typeof r.id === 'string' ? r.id : ''
  if (!id) return null
  const tipoRaw = r.tipo
  let tipo: TipoLancamento
  if (tipoRaw === 'receita' || tipoRaw === 'entrada') tipo = 'entrada'
  else if (tipoRaw === 'despesa' || tipoRaw === 'saida') tipo = 'saida'
  else return null
  const categoria = resolverCategoria(r.categoria, tipo)
  const valorNum = Number(r.valor)
  return {
    id,
    tipo,
    categoria,
    subcategoria: typeof r.subcategoria === 'string' ? r.subcategoria : '',
    descricao: typeof r.descricao === 'string' ? r.descricao : '',
    valor: Number.isFinite(valorNum) ? valorNum : 0,
    data: typeof r.data === 'string' ? r.data : '',
    mes: typeof r.mes === 'string' ? r.mes : '',
    natureza: r.natureza === 'recorrente' || r.natureza === 'variavel' ? r.natureza : undefined,
    criado_por: typeof r.criado_por === 'string' ? r.criado_por : '',
    created: typeof r.created === 'string' ? r.created : '',
  }
}

export async function listLancamentos(mes?: string): Promise<DreLancamento[]> {
  garantirAuthDre()
  const registros = await pb.collection('dre_lancamentos').getFullList({
    sort: '-created',
    filter: mes ? `mes = "${mes}"` : undefined,
  })
  return (registros as unknown as unknown[])
    .map(normalizarLancamento)
    .filter((x): x is DreLancamento => x !== null)
}

export async function createLancamento(input: DreLancamentoInput): Promise<DreLancamento> {
  garantirAuthDre()
  const body: Record<string, unknown> = {
    tipo: input.tipo === 'entrada' ? 'receita' : 'despesa',
    // O select do PocketBase guarda o NOME da categoria, não o ID do frontend.
    categoria: categoriaParaBackend(input.categoria),
    descricao: input.descricao,
    valor: input.valor,
    mes: input.mes,
    natureza: input.tipo === 'entrada' ? 'variavel' : 'recorrente',
  }
  if (input.subcategoria) body.subcategoria = input.subcategoria
  if (input.data) body.data = input.data
  const rec = await pb.collection('dre_lancamentos').create(body)
  return normalizarLancamento(rec) as DreLancamento
}

export async function updateLancamento(
  id: string,
  input: DreLancamentoInput,
): Promise<DreLancamento> {
  garantirAuthDre()
  const body: Record<string, unknown> = {
    tipo: input.tipo === 'entrada' ? 'receita' : 'despesa',
    // O select do PocketBase guarda o NOME da categoria, não o ID do frontend —
    // enviar o ID cru recusa o update (400 "Failed to update record").
    categoria: categoriaParaBackend(input.categoria),
    descricao: input.descricao,
    valor: input.valor,
    mes: input.mes,
    natureza: input.tipo === 'entrada' ? 'variavel' : 'recorrente',
  }
  if (input.subcategoria) body.subcategoria = input.subcategoria
  else body.subcategoria = ''
  if (input.data) body.data = input.data
  else body.data = ''
  const rec = await pb.collection('dre_lancamentos').update(id, body)
  return normalizarLancamento(rec) as DreLancamento
}

export async function deleteLancamento(id: string): Promise<void> {
  garantirAuthDre()
  await pb.collection('dre_lancamentos').delete(id)
}

/* ----------------------------- Meses fechados ------------------------------ */

export interface MesFechado {
  id: string
  mes: string
}

export async function listMesesFechados(): Promise<MesFechado[]> {
  garantirAuthDre()
  const registros = await pb.collection('dre_meses_fechados').getFullList({ sort: '-mes' })
  return (registros as unknown as Array<Record<string, unknown>>).map((r) => ({
    id: String(r.id ?? ''),
    mes: String(r.mes ?? ''),
  }))
}

export async function fecharMes(mes: string): Promise<void> {
  garantirAuthDre()
  await pb.collection('dre_meses_fechados').create({ mes })
}

export async function reabrirMes(id: string): Promise<void> {
  garantirAuthDre()
  await pb.collection('dre_meses_fechados').delete(id)
}

/* -------------------------------- Utilidades ------------------------------- */

export function formatBRL(v: number): string {
  const num = Number(v)
  return (Number.isFinite(num) ? num : 0).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  })
}

export function mesAtual(): string {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

export function mesAnterior(mes: string): string {
  const [y, m] = String(mes || mesAtual())
    .split('-')
    .map(Number)
  if (!y || !m) return mesAtual()
  const d = new Date(y, m - 2, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

export function mesLabel(mes: string): string {
  const partes = String(mes || '')
    .split('-')
    .map(Number)
  if (partes.length !== 2 || !partes[0] || !partes[1] || partes[1] < 1 || partes[1] > 12) {
    return String(mes || '')
  }
  return new Date(partes[0], partes[1] - 1, 1).toLocaleDateString('pt-BR', {
    month: 'long',
    year: 'numeric',
  })
}

export function mesCurto(mes: string): string {
  const partes = String(mes || '')
    .split('-')
    .map(Number)
  if (partes.length !== 2 || !partes[0] || !partes[1] || partes[1] < 1 || partes[1] > 12) {
    return String(mes || '')
  }
  return new Date(partes[0], partes[1] - 1, 1).toLocaleDateString('pt-BR', {
    month: 'short',
    year: '2-digit',
  })
}

export function formatPct(v: number): string {
  if (!Number.isFinite(v)) return '—'
  return `${v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`
}

/* ---------------------------- Agregações do DRE ---------------------------- */

export interface CategoriaAgregado {
  categoria: CategoriaId
  nome: string
  total: number
  lancamentos: DreLancamento[]
}

export function agregarPorCategoria(
  itens: DreLancamento[],
  categorias: CategoriaId[],
): Map<CategoriaId, CategoriaAgregado> {
  const map = new Map<CategoriaId, CategoriaAgregado>()
  for (const c of categorias) {
    map.set(c, { categoria: c, nome: nomeCategoria(c), total: 0, lancamentos: [] })
  }
  for (const item of itens) {
    const entry = map.get(item.categoria)
    if (!entry) continue
    entry.total += item.valor
    entry.lancamentos.push(item)
  }
  return map
}

export interface CascataMes {
  mes: string
  receitaBruta: number
  deducoes: number
  receitaLiquida: number
  custoServicos: number
  lucroBruto: number
  margemBruta: number // %
  admin: number
  comercial: number
  proLabore: number
  ebitda: number
  margemEbitda: number // %
  depreciacao: number
  lucroOperacional: number
  resultadoFinanceiro: number // sinal: + entrada, − saída
  lucroLiquido: number
  margemLiquida: number // %
  distribuicaoLucros: number
  saldoAposDistribuicao: number
  porCategoria: Map<CategoriaId, CategoriaAgregado>
}

/** Calcula a cascata completa do DRE para os lançamentos de um mês. */
export function calcularCascata(mes: string, itens: DreLancamento[]): CascataMes {
  const porCategoria = agregarPorCategoria(itens, categoriaIds())
  const get = (id: CategoriaId) => porCategoria.get(id)?.total ?? 0

  const receitaBruta = get('receita-bruta')
  const deducoes = get('deducoes-receita')
  const receitaLiquida = receitaBruta - deducoes

  const custoServicos = get('custo-servicos')
  const lucroBruto = receitaLiquida - custoServicos
  const margemBruta = receitaLiquida > 0 ? (lucroBruto / receitaLiquida) * 100 : 0

  const admin = get('despesas-administrativas')
  const comercial = get('despesas-comerciais')
  const proLabore = get('pro-labore')

  const ebitda = lucroBruto - admin - comercial - proLabore
  const margemEbitda = receitaLiquida > 0 ? (ebitda / receitaLiquida) * 100 : 0

  const depreciacao = get('depreciacao')
  const lucroOperacional = ebitda - depreciacao

  // Resultado financeiro: entrada soma, saída subtrai.
  const catFin = porCategoria.get('resultado-financeiro')
  const resultadoFinanceiro =
    catFin?.lancamentos.reduce((s, l) => s + (l.tipo === 'entrada' ? l.valor : -l.valor), 0) ?? 0

  const lucroLiquido = lucroOperacional + resultadoFinanceiro
  const margemLiquida = receitaLiquida > 0 ? (lucroLiquido / receitaLiquida) * 100 : 0

  const distribuicaoLucros = get('distribuicao-lucros')
  const saldoAposDistribuicao = lucroLiquido - distribuicaoLucros

  return {
    mes,
    receitaBruta,
    deducoes,
    receitaLiquida,
    custoServicos,
    lucroBruto,
    margemBruta,
    admin,
    comercial,
    proLabore,
    ebitda,
    margemEbitda,
    depreciacao,
    lucroOperacional,
    resultadoFinanceiro,
    lucroLiquido,
    margemLiquida,
    distribuicaoLucros,
    saldoAposDistribuicao,
    porCategoria,
  }
}

/* ------------------------------ Variação MoM ------------------------------ */

export type VariacaoDirecao = 'alta' | 'baixa' | 'estavel'

export interface Variacao {
  valorAnterior: number
  delta: number // diferença absoluta
  pct: number // variação percentual sobre o mês anterior
  direcao: VariacaoDirecao
}

export function calcularVariacao(atual: number, anterior: number): Variacao {
  const delta = atual - anterior
  const pct = anterior !== 0 ? (delta / Math.abs(anterior)) * 100 : 0
  const direcao: VariacaoDirecao =
    Math.abs(delta) < 0.005 ? 'estavel' : delta > 0 ? 'alta' : 'baixa'
  return { valorAnterior: anterior, delta, pct, direcao }
}

/* -------------------------- Geração dos meses ------------------------------ */

export function mesesJanela(): string[] {
  const now = new Date()
  const lista: string[] = []
  const cursor = new Date(2026, 0, 1)
  const limite = new Date(now.getFullYear(), now.getMonth() + 12, 1)
  while (cursor <= limite) {
    lista.push(`${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}`)
    cursor.setMonth(cursor.getMonth() + 1)
  }
  return lista
}

export const TODAS_CATEGORIAS = CATEGORIAS
