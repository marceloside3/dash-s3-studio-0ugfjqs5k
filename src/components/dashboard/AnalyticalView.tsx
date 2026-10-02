import React, { useState } from 'react'
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts'
import type { WeeklySnapshot } from '@/types/dashboard'
import {
  TrendingUp,
  TrendingDown,
  Minus,
  Camera,
  Calendar,
  Users,
  Clock,
  DollarSign,
  ChevronDown,
  ChevronUp,
  Info,
  CheckCircle2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'

interface AnalyticalViewProps {
  snapshots: WeeklySnapshot[]
  loading: boolean
  syncingSnapshot: boolean
  onTakeSnapshot: () => Promise<void>
  snapshotNotice: string | null
}

const formatCurrency = (val: number | undefined) => {
  if (val === undefined || isNaN(val)) return 'R$ 0'
  return 'R$ ' + Math.round(val).toLocaleString('pt-BR')
}

function calcGrowth(curr: number, prev: number | undefined): { pct: number; diff: number } | null {
  if (prev === undefined || prev === null || prev === 0) return null
  const diff = curr - prev
  const pct = (diff / Math.abs(prev)) * 100
  return { pct, diff }
}

export function AnalyticalView({
  snapshots,
  loading,
  syncingSnapshot,
  onTakeSnapshot,
  snapshotNotice,
}: AnalyticalViewProps) {
  const [expandedSnapshotId, setExpandedSnapshotId] = useState<string | null>(null)
  const [activeTabMetric, setActiveTabMetric] = useState<'financial' | 'operational'>('financial')

  // Snapshots are passed in newest first (snapshot_date DESC)
  const latestSnapshot = snapshots[0] || null
  const previousSnapshot = snapshots[1] || null

  // Growth calculations week vs previous week
  const revGrowth = latestSnapshot
    ? calcGrowth(latestSnapshot.monthly_revenue, previousSnapshot?.monthly_revenue)
    : null
  const costGrowth = latestSnapshot
    ? calcGrowth(latestSnapshot.total_cost, previousSnapshot?.total_cost)
    : null
  const marginGrowth = latestSnapshot
    ? calcGrowth(latestSnapshot.net_margin_value, previousSnapshot?.net_margin_value)
    : null
  const occGrowth = latestSnapshot
    ? calcGrowth(latestSnapshot.team_occupation_pct, previousSnapshot?.team_occupation_pct)
    : null
  const hoursGrowth = latestSnapshot
    ? calcGrowth(latestSnapshot.team_hours_allocated, previousSnapshot?.team_hours_allocated)
    : null
  const teamGrowth = latestSnapshot
    ? calcGrowth(latestSnapshot.team_members_count, previousSnapshot?.team_members_count)
    : null

  // Chronological chart data (oldest to newest)
  const chartData = React.useMemo(() => {
    // Chronological order: oldest to newest
    const list = [...snapshots].sort(
      (a, b) => new Date(a.snapshot_date).getTime() - new Date(b.snapshot_date).getTime(),
    )
    return list.map((s) => {
      const d = new Date(s.snapshot_date)
      const dateFormatted = d.toLocaleDateString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
      })
      const timeFormatted = d.toLocaleTimeString('pt-BR', {
        hour: '2-digit',
        minute: '2-digit',
      })
      const weekPart = s.reference_label.replace('Semana ', 'Sem ').split(' · ')[0] || s.week_key
      const displayName = `${weekPart} (${dateFormatted})`

      return {
        id: s.id,
        name: displayName,
        fullLabel: `${s.reference_label} (${dateFormatted} ${timeFormatted})`,
        date: dateFormatted,
        time: timeFormatted,
        revenue: Math.round(s.monthly_revenue),
        cost: Math.round(s.total_cost),
        ebitda: Math.round(s.ebitda_margin),
        netMargin: Math.round(s.net_margin_value),
        netMarginPct: Number((s.net_margin_pct || 0).toFixed(1)),
        occupationPct: Number((s.team_occupation_pct || 0).toFixed(1)),
        hoursAllocated: Math.round(s.team_hours_allocated),
        hoursCapacity: Math.round(s.team_hours_capacity),
        activeContracts: s.active_contracts_count,
        teamMembers: s.team_members_count,
      }
    })
  }, [snapshots])

  const renderGrowthBadge = (
    growth: { pct: number; diff: number } | null,
    invertColors = false,
    unit = '%',
  ) => {
    if (!growth) {
      return (
        <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-[#8a8a8a] bg-[#f5f5f5] px-2 py-0.5">
          <Minus className="w-3 h-3" />
          <span>Primeiro registro</span>
        </span>
      )
    }

    const isPositive = growth.pct > 0
    const isZero = Math.abs(growth.pct) < 0.05
    if (isZero) {
      return (
        <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-[#8a8a8a] bg-[#f5f5f5] px-2 py-0.5">
          <Minus className="w-3 h-3" />
          <span>Estável vs sem. anterior</span>
        </span>
      )
    }

    // Usually positive is good (green), except for costs where decrease is good
    const isGood = invertColors ? !isPositive : isPositive
    const colorClasses = isGood
      ? 'text-[#16a34a] bg-green-50 border-green-200'
      : 'text-[#ea3d83] bg-[rgba(234,61,131,0.08)] border-[rgba(234,61,131,0.2)]'

    return (
      <span
        className={`inline-flex items-center gap-1 text-[10.5px] font-bold px-2 py-0.5 border ${colorClasses}`}
      >
        {isPositive ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
        <span>
          {isPositive ? '+' : ''}
          {growth.pct.toFixed(1).replace('.', ',')}
          {unit} vs sem. ant.
        </span>
      </span>
    )
  }

  return (
    <div className="space-y-8 animate-fade-in">
      {/* Top action / announcement bar */}
      <div className="bg-white border border-[#d8d8d8] p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[10px] font-bold tracking-[0.14em] uppercase text-[#ea3d83] bg-[rgba(234,61,131,0.08)] px-2 py-0.5">
              Histórico & Relatórios Estáticos
            </span>
            <span className="text-[11px] text-[#8a8a8a] font-medium hidden sm:inline">
              · Automatizado toda segunda-feira às 06:00
            </span>
          </div>
          <h2 className="text-lg sm:text-xl font-black uppercase tracking-tight text-black">
            Painel Analítico de Evolução Semanal
          </h2>
          <p className="text-[12px] text-[#5a5a5a] mt-1 max-w-2xl">
            Acompanhe o crescimento semana a semana de faturamento, custo, margem líquida, ocupação
            da equipe e carteira de clientes a partir de fotos imutáveis do painel.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
          <Button
            type="button"
            onClick={onTakeSnapshot}
            disabled={syncingSnapshot || loading}
            className="rounded-none bg-[#ea3d83] hover:bg-[#d63375] text-white text-[11px] font-extrabold uppercase tracking-wider px-4 h-9 shadow-sm flex items-center justify-center gap-2"
          >
            <Camera className={`w-3.5 h-3.5 ${syncingSnapshot ? 'animate-spin' : ''}`} />
            {syncingSnapshot ? 'Salvando nova foto...' : 'Bater foto agora'}
          </Button>
        </div>
      </div>

      {snapshotNotice && (
        <div className="bg-white border-l-4 border-l-[#ea3d83] border-[#d8d8d8] p-4 flex items-center gap-3 text-[12px] text-[#222222] font-semibold animate-fade-in shadow-sm">
          <CheckCircle2 className="w-4 h-4 text-[#ea3d83] shrink-0" />
          <span>{snapshotNotice}</span>
        </div>
      )}

      {/* Empty State */}
      {snapshots.length === 0 ? (
        <div className="bg-white border border-[#d8d8d8] p-10 sm:p-14 text-center max-w-2xl mx-auto space-y-4">
          <div className="w-14 h-14 mx-auto rounded-full bg-[rgba(234,61,131,0.08)] border border-[rgba(234,61,131,0.2)] flex items-center justify-center text-[#ea3d83]">
            <Camera className="w-7 h-7" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-extrabold uppercase tracking-tight text-black">
              Nenhum relatório semanal registrado ainda
            </h3>
            <p className="text-[12.5px] text-[#5a5a5a] leading-relaxed max-w-md mx-auto">
              O agendamento automático bate a primeira foto estática toda segunda-feira às 06:00
              (horário de Brasília). Você pode registrar a foto da semana atual agora mesmo para
              iniciar o histórico!
            </p>
          </div>
          <div className="pt-2">
            <Button
              type="button"
              onClick={onTakeSnapshot}
              disabled={syncingSnapshot}
              className="rounded-none bg-[#ea3d83] hover:bg-[#d63375] text-white text-[11px] font-bold uppercase tracking-wider px-5 h-9"
            >
              <Camera className="w-3.5 h-3.5 mr-2" />
              Bater primeira foto agora
            </Button>
          </div>
        </div>
      ) : (
        <>
          {/* COMPARATIVE CARDS (Semana Atual vs Anterior) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-[10px]">
            {/* Card 1: Faturamento */}
            <div className="bg-white border border-[#d8d8d8] p-4 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[10px] font-extrabold tracking-[0.08em] uppercase text-[#8a8a8a]">
                    Faturamento Mensal
                  </span>
                  {renderGrowthBadge(revGrowth)}
                </div>
                <div className="text-[22px] font-extrabold tracking-[-0.02em] text-[#ea3d83] mb-1">
                  {formatCurrency(latestSnapshot?.monthly_revenue)}
                </div>
              </div>
              <div className="text-[11px] text-[#5a5a5a] font-medium pt-2 border-t border-[#f0f0f0] mt-2 flex items-center justify-between">
                <span>Semana ant:</span>
                <strong className="text-black">
                  {previousSnapshot
                    ? formatCurrency(previousSnapshot.monthly_revenue)
                    : 'Sem registro'}
                </strong>
              </div>
            </div>

            {/* Card 2: Custo Operacional */}
            <div className="bg-white border border-[#d8d8d8] p-4 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[10px] font-extrabold tracking-[0.08em] uppercase text-[#8a8a8a]">
                    Custo Operacional Total
                  </span>
                  {renderGrowthBadge(costGrowth, true)}
                </div>
                <div className="text-[22px] font-extrabold tracking-[-0.02em] text-black mb-1">
                  {formatCurrency(latestSnapshot?.total_cost)}
                </div>
              </div>
              <div className="text-[11px] text-[#5a5a5a] font-medium pt-2 border-t border-[#f0f0f0] mt-2 flex items-center justify-between">
                <span>Semana ant:</span>
                <strong className="text-black">
                  {previousSnapshot ? formatCurrency(previousSnapshot.total_cost) : 'Sem registro'}
                </strong>
              </div>
            </div>

            {/* Card 3: Margem Líquida Real */}
            <div className="border border-[rgba(234,61,131,0.28)] bg-gradient-to-b from-[rgba(234,61,131,0.10)] to-white to-60% p-4 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[10px] font-extrabold tracking-[0.08em] uppercase text-[#8a8a8a]">
                    Margem Líquida Real
                  </span>
                  {renderGrowthBadge(marginGrowth)}
                </div>
                <div className="text-[22px] font-extrabold tracking-[-0.02em] text-[#ea3d83] mb-1">
                  {formatCurrency(latestSnapshot?.net_margin_value)}{' '}
                  <span className="text-[13px] font-bold text-[#8a8a8a]">
                    (
                    {latestSnapshot?.net_margin_pct
                      ? latestSnapshot.net_margin_pct.toFixed(1).replace('.', ',')
                      : '0'}
                    %)
                  </span>
                </div>
              </div>
              <div className="text-[11px] text-[#5a5a5a] font-medium pt-2 border-t border-[#f0f0f0] mt-2 flex items-center justify-between">
                <span>Semana ant:</span>
                <strong className="text-black">
                  {previousSnapshot
                    ? formatCurrency(previousSnapshot.net_margin_value)
                    : 'Sem registro'}
                </strong>
              </div>
            </div>

            {/* Card 4: Ocupação da Equipe */}
            <div className="bg-white border border-[#d8d8d8] p-4 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[10px] font-extrabold tracking-[0.08em] uppercase text-[#8a8a8a]">
                    Ocupação da Equipe
                  </span>
                  {renderGrowthBadge(occGrowth, false, '%')}
                </div>
                <div className="text-[22px] font-extrabold tracking-[-0.02em] text-black mb-1">
                  {latestSnapshot?.team_occupation_pct.toFixed(1).replace('.', ',')}%
                </div>
              </div>
              <div className="text-[11px] text-[#5a5a5a] font-medium pt-2 border-t border-[#f0f0f0] mt-2 flex items-center justify-between">
                <span>Semana ant:</span>
                <strong className="text-black">
                  {previousSnapshot
                    ? `${previousSnapshot.team_occupation_pct.toFixed(1).replace('.', ',')}%`
                    : 'Sem registro'}
                </strong>
              </div>
            </div>

            {/* Card 5: Horas Demandadas vs Capacidade */}
            <div className="bg-white border border-[#d8d8d8] p-4 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[10px] font-extrabold tracking-[0.08em] uppercase text-[#8a8a8a]">
                    Horas Alocadas / Capacidade
                  </span>
                  {renderGrowthBadge(hoursGrowth, false, '%')}
                </div>
                <div className="text-[22px] font-extrabold tracking-[-0.02em] text-black mb-1">
                  {Math.round(latestSnapshot?.team_hours_allocated || 0)}h{' '}
                  <span className="text-[14px] text-[#8a8a8a] font-medium">
                    / {Math.round(latestSnapshot?.team_hours_capacity || 0)}h
                  </span>
                </div>
              </div>
              <div className="text-[11px] text-[#5a5a5a] font-medium pt-2 border-t border-[#f0f0f0] mt-2 flex items-center justify-between">
                <span>Semana ant:</span>
                <strong className="text-black">
                  {previousSnapshot
                    ? `${Math.round(previousSnapshot.team_hours_allocated)}h`
                    : 'Sem registro'}
                </strong>
              </div>
            </div>

            {/* Card 6: Carteira & Equipe */}
            <div className="bg-white border border-[#d8d8d8] p-4 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[10px] font-extrabold tracking-[0.08em] uppercase text-[#8a8a8a]">
                    Contratos & Funcionários
                  </span>
                  {renderGrowthBadge(teamGrowth, false, '%')}
                </div>
                <div className="text-[22px] font-extrabold tracking-[-0.02em] text-black mb-1">
                  {latestSnapshot?.active_contracts_count || 0}{' '}
                  <span className="text-[13px] text-[#5a5a5a] font-semibold">contratos</span> ·{' '}
                  {latestSnapshot?.team_members_count || 0}{' '}
                  <span className="text-[13px] text-[#5a5a5a] font-semibold">membros</span>
                </div>
              </div>
              <div className="text-[11px] text-[#5a5a5a] font-medium pt-2 border-t border-[#f0f0f0] mt-2 flex items-center justify-between">
                <span>Semana ant:</span>
                <strong className="text-black">
                  {previousSnapshot
                    ? `${previousSnapshot.active_contracts_count} contr. · ${previousSnapshot.team_members_count} memb.`
                    : 'Sem registro'}
                </strong>
              </div>
            </div>
          </div>

          {/* HISTORICAL CHARTS */}
          <div className="bg-white border border-[#d8d8d8] p-5 sm:p-6 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#f0f0f0]">
              <div>
                <div className="text-[10px] font-bold tracking-[0.14em] uppercase text-[#8a8a8a]">
                  Tendência Histórica
                </div>
                <h3 className="text-[14px] font-extrabold uppercase tracking-[0.04em] text-black">
                  Curva de Evolução Semana a Semana
                </h3>
              </div>
              <div className="flex items-center gap-1 bg-[#f5f5f5] p-1 border border-[#e5e5e5]">
                <button
                  type="button"
                  onClick={() => setActiveTabMetric('financial')}
                  className={`text-[10.5px] font-extrabold uppercase tracking-wider px-3 py-1 transition-colors ${
                    activeTabMetric === 'financial'
                      ? 'bg-white text-black shadow-sm'
                      : 'text-[#8a8a8a] hover:text-black'
                  }`}
                >
                  Financeiro (R$)
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTabMetric('operational')}
                  className={`text-[10.5px] font-extrabold uppercase tracking-wider px-3 py-1 transition-colors ${
                    activeTabMetric === 'operational'
                      ? 'bg-white text-black shadow-sm'
                      : 'text-[#8a8a8a] hover:text-black'
                  }`}
                >
                  Operacional & Ocupação (%)
                </button>
              </div>
            </div>

            {chartData.length < 2 && (
              <div className="bg-[#fafafa] border border-[#e5e5e5] p-3 text-[11px] text-[#5a5a5a] flex items-center gap-2">
                <Info className="w-4 h-4 text-[#ea3d83] shrink-0" />
                <span>
                  Atualmente há <strong>1 foto registrada</strong>. As linhas do gráfico formarão
                  uma curva de tendência completa conforme novas fotografias forem sendo acumuladas.
                </span>
              </div>
            )}

            <div className="h-[320px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                {activeTabMetric === 'financial' ? (
                  <LineChart data={chartData} margin={{ top: 15, right: 20, left: 15, bottom: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e5e5" />
                    <XAxis
                      dataKey="name"
                      tick={{ fontSize: 11, fill: '#333333', fontWeight: 600 }}
                      axisLine={{ stroke: '#d8d8d8' }}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: '#5a5a5a' }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => `R$ ${v / 1000}k`}
                    />
                    <Tooltip
                      formatter={(val: number | undefined) =>
                        val !== undefined
                          ? `R$ ${val.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`
                          : ''
                      }
                      contentStyle={{
                        backgroundColor: '#ffffff',
                        borderColor: '#d8d8d8',
                        borderRadius: 0,
                        fontSize: '11px',
                        fontWeight: 600,
                        boxShadow: '0 4px 12px rgba(0,0,0,0.08)',
                      }}
                    />
                    <Legend
                      verticalAlign="top"
                      align="right"
                      iconType="plainline"
                      iconSize={14}
                      wrapperStyle={{
                        fontSize: '10.5px',
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        paddingBottom: '16px',
                      }}
                    />
                    <Line
                      type="monotone"
                      name="Faturamento Mensal"
                      dataKey="revenue"
                      stroke="#ea3d83"
                      strokeWidth={3}
                      dot={{ r: 4, fill: '#ea3d83' }}
                      activeDot={{ r: 6 }}
                    />
                    <Line
                      type="monotone"
                      name="Custo Operacional"
                      dataKey="cost"
                      stroke="#111111"
                      strokeWidth={2}
                      dot={{ r: 3, fill: '#111111' }}
                    />
                    <Line
                      type="monotone"
                      name="Margem Líquida Real"
                      dataKey="netMargin"
                      stroke="#16a34a"
                      strokeWidth={2}
                      strokeDasharray="4 4"
                      dot={{ r: 3, fill: '#16a34a' }}
                    />
                  </LineChart>
                ) : (
                  <LineChart data={chartData} margin={{ top: 15, right: 20, left: 15, bottom: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e5e5" />
                    <XAxis
                      dataKey="name"
                      tick={{ fontSize: 11, fill: '#333333', fontWeight: 600 }}
                      axisLine={{ stroke: '#d8d8d8' }}
                      tickLine={false}
                    />
                    <YAxis
                      yAxisId="pct"
                      orientation="left"
                      tick={{ fontSize: 11, fill: '#5a5a5a' }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => `${v}%`}
                    />
                    <YAxis
                      yAxisId="hours"
                      orientation="right"
                      tick={{ fontSize: 11, fill: '#8a8a8a' }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => `${v}h`}
                    />
                    <Tooltip
                      formatter={(val: number | undefined, name: string | undefined) => {
                        if (val === undefined) return ''
                        if (name?.includes('Horas')) return `${val}h`
                        return `${val}%`
                      }}
                      contentStyle={{
                        backgroundColor: '#ffffff',
                        borderColor: '#d8d8d8',
                        borderRadius: 0,
                        fontSize: '11px',
                        fontWeight: 600,
                        boxShadow: '0 4px 12px rgba(0,0,0,0.08)',
                      }}
                    />
                    <Legend
                      verticalAlign="top"
                      align="right"
                      iconType="plainline"
                      iconSize={14}
                      wrapperStyle={{
                        fontSize: '10.5px',
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        paddingBottom: '16px',
                      }}
                    />
                    <Line
                      yAxisId="pct"
                      type="monotone"
                      name="Taxa de Ocupação da Equipe"
                      dataKey="occupationPct"
                      stroke="#ea3d83"
                      strokeWidth={3}
                      dot={{ r: 4, fill: '#ea3d83' }}
                    />
                    <Line
                      yAxisId="pct"
                      type="monotone"
                      name="Margem Líquida %"
                      dataKey="netMarginPct"
                      stroke="#16a34a"
                      strokeWidth={2}
                      dot={{ r: 3, fill: '#16a34a' }}
                    />
                    <Line
                      yAxisId="hours"
                      type="monotone"
                      name="Horas Alocadas"
                      dataKey="hoursAllocated"
                      stroke="#222222"
                      strokeWidth={2}
                      strokeDasharray="4 4"
                      dot={{ r: 3, fill: '#222222' }}
                    />
                  </LineChart>
                )}
              </ResponsiveContainer>
            </div>
          </div>

          {/* HISTORICAL SNAPSHOTS TABLE / LIST */}
          <div className="bg-white border border-[#d8d8d8]">
            <div className="p-5 sm:p-6 border-b border-[#d8d8d8] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-[10px] font-bold tracking-[0.14em] uppercase text-[#ea3d83]">
                  Arquivo Histórico Imutável
                </div>
                <h3 className="text-[14px] font-extrabold uppercase tracking-[0.04em] text-black">
                  Relatórios Semanais Armazenados ({snapshots.length})
                </h3>
              </div>
              <span className="text-[11px] text-[#5a5a5a]">
                Cada foto é preservada permanentemente · Clique em uma linha para inspecionar os
                detalhes
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-[12px] border-collapse">
                <thead>
                  <tr className="bg-[#fafafa] border-b border-[#d8d8d8] text-[10px] font-extrabold uppercase tracking-wider text-[#8a8a8a]">
                    <th className="py-3 px-4">Semana / Período</th>
                    <th className="py-3 px-4">Data da Foto</th>
                    <th className="py-3 px-4 text-right">Faturamento</th>
                    <th className="py-3 px-4 text-right">Custo Total</th>
                    <th className="py-3 px-4 text-right">Margem Líquida</th>
                    <th className="py-3 px-4 text-center">Ocupação</th>
                    <th className="py-3 px-4 text-center">Contratos / Time</th>
                    <th className="py-3 px-4 text-center">Origem</th>
                    <th className="py-3 px-4 text-center">Detalhes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f0f0f0]">
                  {snapshots.map((snap, index) => {
                    const isExpanded = expandedSnapshotId === snap.id
                    const snapDate = new Date(snap.snapshot_date).toLocaleString('pt-BR', {
                      day: '2-digit',
                      month: '2-digit',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })

                    return (
                      <React.Fragment key={snap.id}>
                        <tr
                          onClick={() => setExpandedSnapshotId(isExpanded ? null : snap.id)}
                          className={`cursor-pointer hover:bg-[#fafafa] transition-colors ${
                            index === 0 ? 'bg-[rgba(234,61,131,0.02)]' : ''
                          }`}
                        >
                          <td className="py-3.5 px-4 font-bold text-black flex items-center gap-2">
                            <span>{snap.reference_label}</span>
                            {index === 0 && (
                              <span className="text-[9px] font-black uppercase tracking-wider text-white bg-[#ea3d83] px-1.5 py-0.5">
                                Mais recente
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-[#5a5a5a] font-mono text-[11px]">
                            {snapDate}
                          </td>
                          <td className="py-3.5 px-4 text-right font-extrabold text-[#ea3d83]">
                            {formatCurrency(snap.monthly_revenue)}
                          </td>
                          <td className="py-3.5 px-4 text-right font-bold text-[#111111]">
                            {formatCurrency(snap.total_cost)}
                          </td>
                          <td className="py-3.5 px-4 text-right font-bold text-[#16a34a]">
                            {formatCurrency(snap.net_margin_value)}{' '}
                            <span className="text-[10.5px] text-[#8a8a8a]">
                              ({snap.net_margin_pct ? snap.net_margin_pct.toFixed(1) : '0'}%)
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-center">
                            <span
                              className={`inline-block px-2 py-0.5 text-[10.5px] font-bold ${
                                snap.team_occupation_pct > 80
                                  ? 'bg-[rgba(234,61,131,0.12)] text-[#ea3d83]'
                                  : 'bg-[#f5f5f5] text-black'
                              }`}
                            >
                              {snap.team_occupation_pct.toFixed(1).replace('.', ',')}%
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-center text-[#5a5a5a] text-[11px]">
                            {snap.active_contracts_count} / {snap.team_members_count}
                          </td>
                          <td className="py-3.5 px-4 text-center text-[10px] uppercase font-bold text-[#8a8a8a]">
                            {snap.source === 'manual_trigger' ? 'Manual' : 'Cron'}
                          </td>
                          <td className="py-3.5 px-4 text-center">
                            <button
                              type="button"
                              className="text-[#8a8a8a] hover:text-black p-1 transition-colors"
                              title="Ver composição"
                            >
                              {isExpanded ? (
                                <ChevronUp className="w-4 h-4" />
                              ) : (
                                <ChevronDown className="w-4 h-4" />
                              )}
                            </button>
                          </td>
                        </tr>

                        {/* EXPANDED DETAILS */}
                        {isExpanded && (
                          <tr className="bg-[#fcfcfc] border-b border-[#e5e5e5]">
                            <td colSpan={9} className="p-5 sm:p-6">
                              <div className="space-y-5 animate-fade-in">
                                <div className="flex items-center justify-between pb-2 border-b border-[#e5e5e5]">
                                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-black">
                                    Composição Detalhada · {snap.reference_label}
                                  </div>
                                  <div className="text-[10px] text-[#8a8a8a] uppercase font-semibold">
                                    ID Registro: {snap.id} · Chave: {snap.week_key}
                                  </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                  {/* Clients Summary */}
                                  <div className="bg-white border border-[#d8d8d8] p-4">
                                    <div className="text-[11px] font-bold uppercase tracking-wider text-black mb-3 pb-2 border-b border-[#f0f0f0] flex items-center justify-between">
                                      <span>
                                        Clientes Registrados (
                                        {snap.clients_summary?.length ||
                                          snap.active_contracts_count}
                                        )
                                      </span>
                                      <span className="text-[#ea3d83] font-extrabold">
                                        {formatCurrency(snap.monthly_revenue)}
                                      </span>
                                    </div>
                                    {snap.clients_summary && snap.clients_summary.length > 0 ? (
                                      <div className="max-h-56 overflow-y-auto space-y-2 text-[11px]">
                                        {snap.clients_summary.map((c, i) => (
                                          <div
                                            key={i}
                                            className="flex items-center justify-between py-1 border-b border-[#f5f5f5]"
                                          >
                                            <div>
                                              <span className="font-bold text-black">
                                                {c.client}
                                              </span>
                                              <span className="text-[#8a8a8a] text-[10px] ml-2">
                                                {c.scope || c.status}
                                              </span>
                                            </div>
                                            <div className="text-right">
                                              <div className="font-bold text-[#ea3d83]">
                                                {formatCurrency(c.revenue)}
                                              </div>
                                              <div className="text-[9.5px] text-[#8a8a8a]">
                                                mg. {c.margin_pct ? c.margin_pct.toFixed(0) : '0'}%
                                              </div>
                                            </div>
                                          </div>
                                        ))}
                                      </div>
                                    ) : (
                                      <div className="text-[11px] text-[#8a8a8a] italic py-2">
                                        Resumo detalhado de clientes não gravado neste snapshot.
                                      </div>
                                    )}
                                  </div>

                                  {/* Team Summary */}
                                  <div className="bg-white border border-[#d8d8d8] p-4">
                                    <div className="text-[11px] font-bold uppercase tracking-wider text-black mb-3 pb-2 border-b border-[#f0f0f0] flex items-center justify-between">
                                      <span>
                                        Ocupação por Integrante (
                                        {snap.team_summary?.length || snap.team_members_count})
                                      </span>
                                      <span className="text-black font-extrabold">
                                        {Math.round(snap.team_hours_allocated)}h alocadas
                                      </span>
                                    </div>
                                    {snap.team_summary && snap.team_summary.length > 0 ? (
                                      <div className="max-h-56 overflow-y-auto space-y-2 text-[11px]">
                                        {snap.team_summary.map((t, i) => (
                                          <div
                                            key={i}
                                            className="flex items-center justify-between py-1 border-b border-[#f5f5f5]"
                                          >
                                            <div>
                                              <span className="font-bold text-black">
                                                {t.member}
                                              </span>
                                              <span className="text-[#8a8a8a] text-[10px] ml-2">
                                                {t.role}
                                              </span>
                                            </div>
                                            <div className="text-right">
                                              <div
                                                className={`font-bold ${
                                                  t.occupation_pct > 100
                                                    ? 'text-[#ea3d83]'
                                                    : 'text-black'
                                                }`}
                                              >
                                                {Math.round(t.allocated_hours)}h /{' '}
                                                {Math.round(t.capacity_hours)}h
                                              </div>
                                              <div className="text-[9.5px] text-[#8a8a8a]">
                                                {t.occupation_pct.toFixed(0)}% ocupação
                                              </div>
                                            </div>
                                          </div>
                                        ))}
                                      </div>
                                    ) : (
                                      <div className="text-[11px] text-[#8a8a8a] italic py-2">
                                        Resumo detalhado de equipe não gravado neste snapshot.
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
