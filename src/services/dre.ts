import pb from '@/lib/pocketbase/client'

export type DrePapel = 'admin' | 'socio' | 'financeiro'

export interface DreUsuario {
  id: string
  nome: string
  email: string
  papel: DrePapel
  ativo: boolean
}

export interface DreLancamento {
  id: string
  tipo: 'receita' | 'despesa'
  categoria: string
  descricao: string
  valor: number
  mes: string // "YYYY-MM"
  natureza: 'recorrente' | 'variavel'
  ativo: boolean
  created: string
}

export interface DreSugestao {
  cliente: string
  valor: number
}

export interface DreLoginResult {
  token: string
  usuario: { id: string; nome: string; email: string; papel: DrePapel }
}

const DRE_SESSION_KEY = 'dre_session'

/**
 * Sessão salva pelo dreLogin como { token, usuario }. Aqui devolvemos SEMPRE o
 * objeto usuario (id/nome/email/papel) — ler o wrapper inteiro fazia papel vir
 * undefined e todo o app assumir 'financeiro' (Lucas via só "Lançar gastos").
 */
export function getDreSession(): DreLoginResult['usuario'] | null {
  try {
    const raw = localStorage.getItem(DRE_SESSION_KEY)
    if (!raw) return null
    const data = JSON.parse(raw) as Partial<DreLoginResult>
    const usuario = data?.usuario
    if (!usuario?.id || !usuario.papel) return null
    return usuario
  } catch {
    return null
  }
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
  localStorage.setItem(
    DRE_SESSION_KEY,
    JSON.stringify({ token: data.token, usuario: data.usuario }),
  )
  pb.authStore.save(data.token, {
    ...data.usuario,
    collectionId: '',
    collectionName: 'dre_usuarios',
  } as never)
  return data
}

export function dreLogout() {
  localStorage.removeItem(DRE_SESSION_KEY)
  pb.authStore.clear()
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

export async function getDreSugestoes(): Promise<DreSugestao[]> {
  const res = (await pb.send('/backend/v1/dre/sugestoes', { method: 'GET' })) as unknown as {
    sugestoes: DreSugestao[]
  }
  return res.sugestoes || []
}

export async function listLancamentos(mes?: string): Promise<DreLancamento[]> {
  const records = await pb.collection('dre_lancamentos').getFullList({
    sort: '-created',
    filter: mes ? `mes = "${mes}"` : undefined,
  })
  return records as unknown as DreLancamento[]
}

export async function createLancamento(input: {
  tipo: 'receita' | 'despesa'
  categoria: string
  descricao: string
  valor: number
  mes: string
  natureza: 'recorrente' | 'variavel'
}): Promise<DreLancamento> {
  const rec = await pb.collection('dre_lancamentos').create(input)
  return rec as unknown as DreLancamento
}

export async function updateLancamento(
  id: string,
  patch: Partial<Pick<DreLancamento, 'descricao' | 'valor' | 'categoria' | 'natureza'>>,
): Promise<void> {
  await pb.collection('dre_lancamentos').update(id, patch)
}

export async function deleteLancamento(id: string): Promise<void> {
  await pb.collection('dre_lancamentos').delete(id)
}

export async function duplicarProximoMes(item: DreLancamento): Promise<DreLancamento> {
  // Registro antigo/quebrado pode chegar sem mes — não pode derrubar a página.
  if (!item?.mes || typeof item.mes !== 'string') {
    throw new Error('Lançamento sem competência (mes) — não é possível duplicar')
  }
  const [y, m] = item.mes.split('-').map(Number)
  const next = new Date(Date.UTC(y, m, 1)) // m é 1-based aqui; Date.UTC usa 0-based
  const nextMes = `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, '0')}`
  return createLancamento({
    tipo: item.tipo,
    categoria: item.categoria,
    descricao: item.descricao,
    valor: item.valor,
    mes: nextMes,
    natureza: item.natureza,
  })
}

export interface MesFechado {
  id: string
  mes: string
  fechado_por: string
  created: string
}

export async function listMesesFechados(): Promise<MesFechado[]> {
  const records = await pb.collection('dre_meses_fechados').getFullList({ sort: '-mes' })
  return records as unknown as MesFechado[]
}

export async function fecharMes(mes: string): Promise<void> {
  await pb.collection('dre_meses_fechados').create({ mes })
}

export async function reabrirMes(id: string): Promise<void> {
  await pb.collection('dre_meses_fechados').delete(id)
}

export const DESPESA_CATEGORIAS = [
  'Folha',
  'Impostos',
  'Ferramentas',
  'Marketing',
  'Operacional',
  'Outros',
] as const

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

export function mesLabel(mes: string): string {
  const partes = String(mes || '')
    .split('-')
    .map(Number)
  if (partes.length !== 2 || !partes[0] || !partes[1] || partes[1] < 1 || partes[1] > 12) {
    return String(mes || '')
  }
  const d = new Date(partes[0], partes[1] - 1, 1)
  return d.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
}
