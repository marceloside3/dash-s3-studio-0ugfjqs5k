import { useEffect, useMemo, useState, useCallback } from 'react'
import { Link } from 'react-router-dom'
import pb from '@/lib/pocketbase/client'
import { useAuth } from '@/contexts/AuthContext'
import { useRealtime } from '@/hooks/use-realtime'
import type { TeamOccupation, DashboardMetrics, TeamAllocationRecord } from '@/types/dashboard'
import {
  Users,
  Clock,
  LogOut,
  AlertTriangle,
  Handshake,
  UserPlus,
  CalendarDays,
  ArrowLeft,
} from 'lucide-react'

/**
 * Alocação do Time — matriz pessoa × cliente (heatmap) com as horas
 * alocadas de cada colaborador em cada cliente ativo.
 *
 * Fonte de dados: coleção `team_allocation` (um registro por pessoa ×
 * cliente, sincronizado pelo backend a partir da ABA "alocação time" da
 * planilha — colunas dinâmicas, sem intervalo fixo) + `team_occupation`
 * (capacidade contratada e vínculo de cada pessoa, da aba principal).
 * Nenhum valor financeiro é exibido nesta tela.
 *
 * A construção da matriz é defensiva: qualquer registro ausente, vazio ou
 * malformado (nome vazio/nulo, horas não numéricas, campos faltando) é
 * ignorado ou tratado como zero — nunca derruba o render (tela branca).
 */

const PINK = '#ea3d83'

const toNum = (v: unknown): number => {
  if (typeof v === 'number' && Number.isFinite(v)) return v
  if (typeof v === 'string') {
    const n = Number(v.replace(',', '.').trim())
    if (Number.isFinite(n)) return n
  }
  return 0
}

const asStr = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')

const formatHours = (h: number) =>
  h > 0 ? (Number.isInteger(h) ? `${h}h` : `${h.toFixed(1).replace('.', ',')}h`) : '—'

interface MatrixData {
  clientNames: string[]
  rows: {
    member: string
    role: string
    bondType: string
    capacityHours: number
    allocatedHours: number
    occupationPct: number
    perClient: Record<string, number>
  }[]
  columnTotals: Record<string, number>
  grandTotal: number
  totalCapacity: number
  maxCell: number
}

const NUMERIC_ONLY = /^\d+([.,]\d+)?$/

const buildMatrix = (
  team: TeamOccupation[] | null | undefined,
  rawAllocations: TeamAllocationRecord[] | null | undefined,
): MatrixData => {
  // Defesas: entradas nulas/indefinidas viram listas vazias; registro com
  // "nome" puramente numérico é lixo de sync antigo (ID da coluna A) e um
  // registro sem cliente não tem coluna — nunca viram linha/coluna.
  const teamList = Array.isArray(team) ? team : []
  const allocations = (Array.isArray(rawAllocations) ? rawAllocations : []).filter(
    (a) =>
      !!a &&
      asStr(a?.member) !== '' &&
      asStr(a?.client) !== '' &&
      !NUMERIC_ONLY.test(asStr(a.member)),
  )
  // Casamento de pessoas por nome normalizado (sem acento/caixa): a aba de
  // alocação pode escrever "Natalia Botelho" sem acento enquanto a aba
  // principal traz "Natália Botelho" — é a mesma pessoa.
  const normName = (s: string): string =>
    asStr(s)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .trim()
  const clientSet = new Map<string, number>()
  const capacityByNorm = new Map<string, TeamOccupation>()
  for (const t of teamList) {
    if (!t || asStr(t.member) === '') continue
    capacityByNorm.set(normName(t.member), t)
  }

  // Canonicaliza o nome de cada alocação para o nome da aba principal
  // (mesma pessoa grafada com/sem acento), preservando o nome original
  // quando a pessoa não existe na aba principal.
  const canonicalName = new Map<string, string>()
  for (const a of allocations) {
    const key = normName(a.member)
    if (!canonicalName.has(key)) {
      const t = capacityByNorm.get(key)
      canonicalName.set(key, t ? asStr(t.member) : asStr(a.member))
    }
  }

  const rows: MatrixData['rows'] = []
  const columnTotals: Record<string, number> = {}
  let grandTotal = 0
  let totalCapacity = 0
  let maxCell = 0

  // Pessoas na ordem da aba principal, seguidas de eventuais exclusivas
  // da aba de alocação (na ordem em que chegam)
  const seen = new Set<string>()
  const orderedTeam: { member: string; role: string; bond: string; cap: number; occPct: number }[] =
    []
  for (const t of teamList) {
    if (!t || asStr(t.member) === '') continue
    if (seen.has(normName(t.member))) continue
    seen.add(normName(t.member))
    orderedTeam.push({
      member: asStr(t.member),
      role: asStr(t.role),
      bond: asStr(t.bond_type),
      cap: toNum(t.capacity_hours),
      occPct: toNum(t.occupation_pct),
    })
  }
  for (const a of allocations) {
    const key = normName(a.member)
    if (!seen.has(key)) {
      seen.add(key)
      orderedTeam.push({
        member: canonicalName.get(key) || asStr(a.member),
        role: '',
        bond: 'Time interno',
        cap: 0,
        occPct: 0,
      })
    }
  }

  // Índice de alocações por pessoa (nome normalizado) para o lookup por linha
  const allocByMember = new Map<string, TeamAllocationRecord[]>()
  for (const a of allocations) {
    const key = normName(a.member)
    const list = allocByMember.get(key) || []
    list.push(a)
    allocByMember.set(key, list)
  }

  for (const t of orderedTeam) {
    const key = normName(t.member)
    const perClient: Record<string, number> = {}
    let rowTotal = 0
    for (const a of allocByMember.get(key) || []) {
      const h = toNum(a.hours)
      if (h <= 0) continue
      const client = asStr(a.client)
      perClient[client] = (perClient[client] || 0) + h
      const order = toNum(a.client_order)
      if (!clientSet.has(client) || (clientSet.get(client) || 0) > order) {
        clientSet.set(client, order)
      }
      if (h > maxCell) maxCell = h
      columnTotals[client] = (columnTotals[client] || 0) + h
      rowTotal += h
      grandTotal += h
    }

    rows.push({
      member: t.member,
      role: t.role,
      bondType: t.bond,
      capacityHours: t.cap,
      allocatedHours: rowTotal,
      occupationPct: t.occPct,
      perClient,
    })
    totalCapacity += t.cap
  }

  // Colunas de cliente ordenadas pela ordem da planilha (client_order)
  const clientNames = [...clientSet.entries()].sort((a, b) => a[1] - b[1]).map(([c]) => c)

  return {
    clientNames,
    rows,
    columnTotals,
    grandTotal,
    totalCapacity,
    maxCell,
  }
}

const cellColor = (hours: number, maxCell: number): string | null => {
  if (hours <= 0 || maxCell <= 0) return null
  const intensity = Math.min(hours / maxCell, 1)
  // de 8% (rosa bem claro) a 100% (rosa pleno)
  const alpha = 0.08 + intensity * 0.92
  return `rgba(234, 61, 131, ${alpha.toFixed(3)})`
}

const textColorFor = (hours: number, maxCell: number): string => {
  if (hours <= 0 || maxCell <= 0) return '#6b6b6b'
  const intensity = hours / maxCell
  return intensity > 0.55 ? '#ffffff' : '#8c1d4d'
}

const getBadge = (bondType: string, occupationPct: number) => {
  if (bondType === 'Vaga')
    return {
      icon: UserPlus,
      label: 'Vaga em aberto',
      cls: 'border-[#d97706] text-[#b45309] bg-[#fffbeb]',
    }
  if (bondType === 'Parceiro')
    return {
      icon: Handshake,
      label: 'Parceiro',
      cls: 'border-[#2563eb] text-[#1d4ed8] bg-[#eff6ff]',
    }
  if (occupationPct > 100)
    return {
      icon: AlertTriangle,
      label: 'Acima de 100%',
      cls: `border-[${PINK}] text-[${PINK}] bg-[#fdf2f8]`,
    }
  return null
}

const BondChip = ({ bondType }: { bondType: string }) => {
  if (bondType === 'Sócio')
    return (
      <span className="ml-1.5 inline-block text-[9px] font-black uppercase tracking-wider text-[#8a8a8a] border border-[#d8d8d8] bg-[#f5f5f5] px-1 py-[1px]">
        Sócio
      </span>
    )
  if (bondType === 'Vaga')
    return (
      <span className="ml-1.5 inline-block text-[9px] font-black uppercase tracking-wider text-[#b45309] border border-[#fcd34d] bg-[#fffbeb] px-1 py-[1px]">
        Contratação
      </span>
    )
  if (bondType === 'Parceiro')
    return (
      <span className="ml-1.5 inline-block text-[9px] font-black uppercase tracking-wider text-[#1d4ed8] border border-[#bfdbfe] bg-[#eff6ff] px-1 py-[1px]">
        Parceiro
      </span>
    )
  return null
}

export default function TeamAllocation() {
  const { logout } = useAuth()
  const [team, setTeam] = useState<TeamOccupation[]>([])
  const [allocations, setAllocations] = useState<TeamAllocationRecord[]>([])
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null)
  const [loading, setLoading] = useState(true)

  const loadData = useCallback(async () => {
    try {
      const teamRes = await pb.collection('team_occupation').getFullList<TeamOccupation>({
        sort: 'order_index,created',
      })
      setTeam(Array.isArray(teamRes) ? teamRes : [])
    } catch (err) {
      console.warn('Erro ao carregar equipe:', err)
      setTeam([])
    }
    try {
      const allocRes = await pb
        .collection('team_allocation')
        .getFullList<TeamAllocationRecord>({ sort: 'order_index,client_order,created' })
      setAllocations(Array.isArray(allocRes) ? allocRes : [])
    } catch (err) {
      console.warn('Erro ao carregar alocação por cliente:', err)
      setAllocations([])
    }
    try {
      const metricsRes = await pb.collection('dashboard_metrics').getList<DashboardMetrics>(1, 1, {
        sort: '-created',
      })
      if (metricsRes.items.length > 0) setMetrics(metricsRes.items[0] || null)
    } catch (err) {
      console.warn('Erro ao carregar métricas:', err)
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  useRealtime<TeamAllocationRecord>('team_allocation', () => {
    loadData()
  })
  useRealtime<TeamOccupation>('team_occupation', () => {
    loadData()
  })
  useRealtime<DashboardMetrics>('dashboard_metrics', (e) => {
    if (e?.record) setMetrics(e.record)
  })

  const matrix = useMemo(() => buildMatrix(team || [], allocations || []), [team, allocations])

  const syncedAt = asStr(metrics?.synced_at)
  const lastSyncDate = syncedAt
    ? (() => {
        const d = new Date(syncedAt)
        return Number.isNaN(d.getTime())
          ? null
          : d.toLocaleString('pt-BR', {
              day: '2-digit',
              month: '2-digit',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            })
      })()
    : null

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#ededed]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 rounded-full border-2 border-[#ea3d83] border-t-transparent animate-spin" />
          <span className="text-xs font-semibold tracking-wider text-[#5a5a5a] uppercase">
            Carregando alocação do time...
          </span>
        </div>
      </div>
    )
  }

  const totalCapacity = matrix.totalCapacity
  const overallPct = totalCapacity > 0 ? (matrix.grandTotal / totalCapacity) * 100 : 0

  return (
    <div className="min-h-screen bg-[#ededed] pb-[60px]">
      <div className="max-w-[1320px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* TOP HEADER */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
          <div>
            <div className="flex items-center gap-2">
              <Link
                to="/"
                title="Voltar ao painel"
                className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#8a8a8a] hover:text-black border border-[#d8d8d8] bg-white px-2 py-1 shadow-sm transition-colors"
              >
                <ArrowLeft className="w-3 h-3" />
                Painel
              </Link>
              <div className="text-[11px] font-bold tracking-[0.14em] uppercase text-[#8a8a8a]">
                Capacidade & Operações · {asStr(metrics?.period_label) || 'Período atual'}
              </div>
            </div>
            <h1 className="text-xl sm:text-2xl font-black uppercase tracking-tight text-black mt-0.5">
              Side3 Studio · Alocação do Time
            </h1>
          </div>
          <div className="flex items-center gap-3 self-end sm:self-auto">
            <button
              onClick={logout}
              title="Sair do painel"
              className="text-[#8a8a8a] hover:text-black p-1 text-xs transition-colors flex items-center gap-1.5 border border-[#d8d8d8] bg-white px-2.5 py-1.5 shadow-sm"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="text-[10px] font-bold uppercase tracking-wider">Sair</span>
            </button>
            <div className="w-[38px] h-[38px] rounded-full bg-[#ea3d83] shrink-0 grid place-items-center text-white font-extrabold text-[14px] shadow-sm">
              S3
            </div>
          </div>
        </div>

        {/* TABS NAVIGATION (visual parity with Painel Executivo) */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6 pb-4 border-b border-[#d8d8d8]">
          <div className="flex items-center gap-1 bg-[#e4e4e4] p-1 border border-[#d0d0d0]">
            <Link
              to="/"
              className="flex items-center gap-2 px-3.5 py-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#6b6b6b] hover:text-black transition-all"
            >
              <CalendarDays className="w-3.5 h-3.5" />
              <span>Painel Geral</span>
            </Link>
            <Link
              to="/"
              className="flex items-center gap-2 px-3.5 py-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#6b6b6b] hover:text-black transition-all"
            >
              <CalendarDays className="w-3.5 h-3.5" />
              <span>Analítico & Histórico</span>
            </Link>
            <button
              type="button"
              className="flex items-center gap-2 px-3.5 py-1.5 text-[11px] font-extrabold uppercase tracking-wider bg-white text-black shadow-sm cursor-default"
            >
              <Users className="w-3.5 h-3.5 text-[#ea3d83]" />
              <span>Alocação do Time</span>
            </button>
          </div>
        </div>

        {/* Resumo geral */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
          <div className="bg-white border border-[#d8d8d8] shadow-sm p-4">
            <div className="flex items-center gap-2 mb-1.5">
              <Users className="w-4 h-4 text-[#ea3d83]" />
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#8a8a8a]">
                Pessoas na alocação
              </span>
            </div>
            <div className="text-2xl font-black text-black">{matrix.rows.length}</div>
            <div className="text-[10px] text-[#8a8a8a] font-medium mt-0.5">
              Inclui sócios, vagas em aberto e parceiros
            </div>
          </div>
          <div className="bg-white border border-[#d8d8d8] shadow-sm p-4">
            <div className="flex items-center gap-2 mb-1.5">
              <Clock className="w-4 h-4 text-[#ea3d83]" />
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#8a8a8a]">
                Horas alocadas (total)
              </span>
            </div>
            <div className="text-2xl font-black text-[#ea3d83]">
              {formatHours(matrix.grandTotal)}
            </div>
            <div className="text-[10px] text-[#8a8a8a] font-medium mt-0.5">
              Soma de todas as alocações por cliente
            </div>
          </div>
          <div className="bg-white border border-[#d8d8d8] shadow-sm p-4">
            <div className="flex items-center gap-2 mb-1.5">
              <Clock className="w-4 h-4 text-[#ea3d83]" />
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#8a8a8a]">
                Capacidade contratada
              </span>
            </div>
            <div className="text-2xl font-black text-black">{formatHours(totalCapacity)}</div>
            <div className="text-[10px] text-[#8a8a8a] font-medium mt-0.5">
              Ocupação geral:{' '}
              <span
                className={overallPct > 100 ? 'text-[#ea3d83] font-bold' : 'font-bold text-black'}
              >
                {totalCapacity > 0 ? overallPct.toFixed(1).replace('.', ',') + '%' : '—'}
              </span>
            </div>
          </div>
        </div>

        {/* MATRIZ DE ALOCAÇÃO */}
        <div className="bg-white border border-[#d8d8d8] shadow-sm p-4 sm:p-5 mb-6">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 mb-4">
            <div>
              <h2 className="text-[13px] font-black uppercase tracking-wide text-black">
                Matriz de Alocação · Pessoa × Cliente
              </h2>
              <p className="text-[11px] text-[#8a8a8a] font-medium mt-0.5">
                Horas mensais alocadas por colaborador em cada cliente ativo — sincronizado da aba
                "alocação time" da planilha. Sem valores financeiros.
              </p>
            </div>
            {/* Legenda */}
            <div className="flex items-center gap-2">
              <span className="text-[9px] font-bold uppercase tracking-wider text-[#8a8a8a]">
                0h
              </span>
              <div className="flex">
                {[0.08, 0.24, 0.4, 0.56, 0.72, 0.88, 1].map((a) => (
                  <div
                    key={a}
                    className="w-4 h-3"
                    style={{ backgroundColor: `rgba(234, 61, 131, ${a})` }}
                  />
                ))}
              </div>
              <span className="text-[9px] font-bold uppercase tracking-wider text-[#8a8a8a]">
                {matrix.maxCell > 0 ? formatHours(matrix.maxCell) : 'máx'}
              </span>
            </div>
          </div>

          {matrix.clientNames.length === 0 ? (
            <div className="p-8 text-center text-[12px] text-[#8a8a8a] font-medium">
              Nenhuma alocação por cliente encontrada nos dados sincronizados ainda. Use o botão
              "Atualizar planilha" no Painel Geral para sincronizar os dados mais recentes.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr>
                    <th className="text-left text-[10px] font-black uppercase tracking-wider text-[#8a8a8a] pb-2 pr-3 align-bottom whitespace-nowrap">
                      Colaborador
                    </th>
                    {matrix.clientNames.map((c) => (
                      <th
                        key={c}
                        className="text-center text-[10px] font-black uppercase tracking-wider text-[#8a8a8a] pb-2 px-1 align-bottom whitespace-nowrap"
                      >
                        {c}
                      </th>
                    ))}
                    <th className="text-center text-[10px] font-black uppercase tracking-wider text-white bg-[#ea3d83] pb-2 px-2 align-bottom whitespace-nowrap">
                      Total
                    </th>
                    <th className="text-center text-[10px] font-black uppercase tracking-wider text-[#8a8a8a] pb-2 px-2 align-bottom whitespace-nowrap">
                      Ocupação
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {matrix.rows.map((row) => {
                    const badge = getBadge(row.bondType, row.occupationPct)
                    return (
                      <tr key={row.member} className="border-t border-[#efefef]">
                        <td className="py-2 pr-3 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[12px] font-bold text-black max-w-[220px] truncate">
                              {row.member}
                            </span>
                            <BondChip bondType={row.bondType} />
                          </div>
                          {row.role && (
                            <div className="text-[10px] text-[#8a8a8a] font-medium mt-0.5 max-w-[260px] truncate">
                              {row.role}
                            </div>
                          )}
                        </td>
                        {matrix.clientNames.map((c) => {
                          const h = row.perClient[c] || 0
                          const bg = cellColor(h, matrix.maxCell)
                          return (
                            <td key={c} className="px-1 py-1 text-center">
                              <div
                                className="mx-auto min-w-[52px] py-1.5 px-1 text-[11.5px] font-bold"
                                style={{
                                  backgroundColor: bg || 'transparent',
                                  color: textColorFor(h, matrix.maxCell),
                                }}
                                title={`${row.member} · ${c}: ${h > 0 ? formatHours(h) : 'sem alocação'}`}
                              >
                                {formatHours(h)}
                              </div>
                            </td>
                          )
                        })}
                        <td className="px-2 py-1 text-center">
                          <div
                            className={`mx-auto min-w-[56px] py-1.5 px-1 text-[11.5px] font-black ${
                              row.allocatedHours > row.capacityHours && row.capacityHours > 0
                                ? 'bg-[#ea3d83] text-white'
                                : 'bg-[#f5f5f5] text-black'
                            }`}
                          >
                            {formatHours(row.allocatedHours)}
                          </div>
                        </td>
                        <td className="px-2 py-1 text-center whitespace-nowrap">
                          <span
                            className={`text-[11px] font-bold ${
                              row.occupationPct > 100 ? 'text-[#ea3d83]' : 'text-[#5a5a5a]'
                            }`}
                          >
                            {row.capacityHours > 0
                              ? row.occupationPct.toFixed(1).replace('.', ',') + '%'
                              : '—'}
                          </span>
                          {badge && (
                            <div
                              className={`mt-0.5 inline-flex items-center gap-0.5 text-[8.5px] font-black uppercase tracking-wide border px-1 py-[1px] ${badge.cls}`}
                            >
                              <badge.icon className="w-2.5 h-2.5" />
                              {badge.label}
                            </div>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                  {/* LINHA DE TOTAIS POR CLIENTE */}
                  <tr className="border-t-2 border-[#d8d8d8]">
                    <td className="py-2 pr-3 text-[11px] font-black uppercase tracking-wider text-[#5a5a5a] whitespace-nowrap">
                      Total por cliente
                    </td>
                    {matrix.clientNames.map((c) => {
                      const tot = matrix.columnTotals[c] || 0
                      const bg = cellColor(tot, matrix.maxCell)
                      return (
                        <td key={c} className="px-1 py-1 text-center">
                          <div
                            className="mx-auto min-w-[52px] py-1.5 px-1 text-[11px] font-black"
                            style={{
                              backgroundColor: bg || 'transparent',
                              color: textColorFor(tot, matrix.maxCell),
                            }}
                            title={`${c}: total ${formatHours(tot)}`}
                          >
                            {formatHours(tot)}
                          </div>
                        </td>
                      )
                    })}
                    <td className="px-2 py-1 text-center">
                      <div className="mx-auto min-w-[56px] py-1.5 px-1 text-[11.5px] font-black bg-[#ea3d83] text-white">
                        {formatHours(matrix.grandTotal)}
                      </div>
                    </td>
                    <td className="px-2 py-1 text-center">
                      <span className="text-[11px] font-black text-black whitespace-nowrap">
                        {totalCapacity > 0 ? overallPct.toFixed(1).replace('.', ',') + '%' : '—'}
                      </span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Observações */}
        <div className="bg-white border border-[#d8d8d8] shadow-sm p-4">
          <h3 className="text-[11px] font-black uppercase tracking-wider text-[#5a5a5a] mb-2">
            Como ler esta matriz
          </h3>
          <ul className="text-[11px] text-[#6b6b6b] font-medium space-y-1 list-disc pl-4">
            <li>
              A intensidade do rosa indica o volume de horas alocadas da pessoa naquele cliente; "—"
              significa sem alocação registrada.
            </li>
            <li>
              A coluna <span className="font-bold text-black">Total</span> soma as horas de cada
              colaborador; fica em rosa quando ultrapassa a capacidade contratada individual (acima
              de 100%).
            </li>
            <li>
              A última linha soma as horas por cliente, e o bloco de resumo no topo compara o total
              geral alocado com a capacidade contratada do time.
            </li>
            <li>Vagas em aberto e parceiros aparecem identificados, mesmo com 0h alocadas.</li>
          </ul>
        </div>

        {/* FOOTER */}
        <footer className="mt-10 pt-5 border-t border-[#d8d8d8] text-center space-y-1.5">
          <div className="text-[11px] text-[#8a8a8a] uppercase tracking-[0.08em] font-semibold">
            Side3 Studio · Alocação do Time · Dados sincronizados da planilha
          </div>
          {lastSyncDate && (
            <div className="text-[10px] text-[#a0a0a0] font-medium">
              Atualizado em {lastSyncDate} via Google Sheets
            </div>
          )}
        </footer>
      </div>
    </div>
  )
}
