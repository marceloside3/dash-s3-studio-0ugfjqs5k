import React from 'react'
import type { DashboardMetrics, TeamOccupation } from '@/types/dashboard'

interface KpiCardsGridProps {
  metrics: DashboardMetrics | null
  team?: TeamOccupation[]
  /** Saldo de caixa atual + projeção 30 dias do DRE; null = sem dados ("—"). */
  caixa?: { saldoAtual: number; projetado30: number } | null
}

const formatCurrency = (val: number | undefined | null) => {
  if (val === undefined || val === null || isNaN(val)) return '—'
  return 'R$ ' + Math.round(val).toLocaleString('pt-BR')
}

// Compacto: R$ 34,4k / R$ 6,1k
const formatCompact = (val: number) => {
  if (!isFinite(val)) return 'R$ 0'
  if (Math.abs(val) >= 1000) {
    const k = val / 1000
    const label = k.toFixed(1).replace('.', ',').replace(',0', '')
    return 'R$ ' + label + 'k'
  }
  return 'R$ ' + Math.round(val).toLocaleString('pt-BR')
}

// Percentual formatado "49,1" a partir de valores dinâmicos
const formatPct = (val: number | null) => {
  if (val === null || isNaN(val)) return null
  return val.toFixed(1).replace('.', ',')
}

export function KpiCardsGrid({ metrics, team = [], caixa = null }: KpiCardsGridProps) {
  // Sem metrics carregadas do banco, os cartões mostram "—" (estado de
  // carregamento/sem dados) — nunca zeros ou números de fallback que
  // pareçam dados reais.
  const monthlyRevenue = metrics ? (metrics.monthly_revenue ?? 0) : null
  const totalCost = metrics ? (metrics.total_cost ?? 0) : null
  const ebitdaMargin = metrics ? (metrics.ebitda_margin ?? 0) : null
  const netMarginValue = metrics ? (metrics.net_margin_value ?? 0) : null

  // REGRA OFICIAL: folha (E19) e custo fixo (E23) vêm gravados no banco pelo
  // sync (payroll_cost / fixed_cost) — são células da planilha, não somas
  // recalculadas no navegador. Fallback: soma dos salários do time.
  const payrollFromDb = metrics?.payroll_cost || 0
  const fixedFromDb = metrics?.fixed_cost || 0
  const payrollFromTeam = team.reduce((sum, m) => {
    const bond = (m.bond_type || '').toLowerCase()
    if (bond === 'vaga') return sum
    return sum + (m.salary || 0)
  }, 0)
  const payroll = payrollFromDb > 0 ? payrollFromDb : payrollFromTeam
  const costNum = typeof totalCost === 'number' ? totalCost : 0
  const fixedCost = fixedFromDb > 0 ? fixedFromDb : costNum > 0 ? Math.max(costNum - payroll, 0) : 0

  const hasCostBreakdown = !!metrics && payroll > 0 && costNum > 0
  const costSubtitle = hasCostBreakdown
    ? fixedCost > 0
      ? `Folha ${formatCompact(payroll)} + Fixo ${formatCompact(fixedCost)}`
      : `Folha ${formatCompact(payroll)}`
    : null

  // Percentuais sempre recalculados dos dados atuais
  const ebitdaPct =
    monthlyRevenue && ebitdaMargin !== null ? (ebitdaMargin / monthlyRevenue) * 100 : null
  const netPct =
    monthlyRevenue && netMarginValue !== null ? (netMarginValue / monthlyRevenue) * 100 : null
  const hoursAllocated = metrics ? metrics.team_hours_allocated : null
  const hoursCapacity = metrics ? metrics.team_hours_capacity : null
  const occupationPct = metrics ? metrics.team_occupation_pct : null
  const weightedPipeline = metrics ? (metrics.weighted_pipeline ?? 0) : null
  const pipelineTotal = metrics ? (metrics.pipeline_total_value ?? 0) : null
  const activeContracts = metrics ? (metrics.active_contracts_count ?? 0) : null

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-[10px] mb-[30px]">
      {/* Card 1: Faturamento Mensal */}
      <div className="bg-white border border-[#d8d8d8] p-4 text-left flex flex-col justify-between transition-all duration-200">
        <div className="text-[10px] font-extrabold tracking-[0.08em] uppercase text-[#8a8a8a] mb-2">
          Faturamento Mensal
        </div>
        <div className="text-[22px] font-extrabold tracking-[-0.02em] text-[#ea3d83] mb-1">
          {formatCurrency(monthlyRevenue)}
        </div>
        <div className="text-[11px] text-[#5a5a5a] font-medium">
          {activeContracts === null ? '—' : `${activeContracts} contratos ativos vigentes`}
        </div>
      </div>

      {/* Card 2: Custo Operacional Total */}
      <div className="bg-white border border-[#d8d8d8] p-4 text-left flex flex-col justify-between transition-all duration-200">
        <div className="text-[10px] font-extrabold tracking-[0.08em] uppercase text-[#8a8a8a] mb-2">
          Custo Operacional Total
        </div>
        <div className="text-[22px] font-extrabold tracking-[-0.02em] text-[#000000] mb-1">
          {formatCurrency(totalCost)}
        </div>
        <div className="text-[11px] text-[#5a5a5a] font-medium">
          {costSubtitle || (metrics ? '\u00A0' : 'Carregando…')}
        </div>
      </div>

      {/* Card 3: Margem Operacional / EBITDA (Highlighted) */}
      <div className="border border-[rgba(234,61,131,0.28)] bg-gradient-to-b from-[rgba(234,61,131,0.10)] to-white to-60% p-4 text-left flex flex-col justify-between transition-all duration-200">
        <div className="text-[10px] font-extrabold tracking-[0.08em] uppercase text-[#8a8a8a] mb-2">
          Margem Operacional / EBITDA
        </div>
        <div className="text-[22px] font-extrabold tracking-[-0.02em] text-[#ea3d83] mb-1">
          {formatCurrency(ebitdaMargin)}
        </div>
        <div className="text-[11px] text-[#5a5a5a] font-medium">
          {ebitdaPct !== null ? formatPct(ebitdaPct) : '—'}% de margem sobre a receita
        </div>
      </div>

      {/* Card 4: Margem Líquida Real (Highlighted) */}
      <div className="border border-[rgba(234,61,131,0.28)] bg-gradient-to-b from-[rgba(234,61,131,0.10)] to-white to-60% p-4 text-left flex flex-col justify-between transition-all duration-200">
        <div className="text-[10px] font-extrabold tracking-[0.08em] uppercase text-[#8a8a8a] mb-2">
          Margem Líquida Real
        </div>
        <div className="text-[22px] font-extrabold tracking-[-0.02em] text-[#ea3d83] mb-1">
          {formatCurrency(netMarginValue)}
        </div>
        <div className="text-[11px] text-[#5a5a5a] font-medium">
          {netPct !== null
            ? `~${formatPct(netPct)}% após impostos`
            : metrics
              ? '\u00A0'
              : 'Carregando…'}
        </div>
      </div>

      {/* Card 5: Ocupação da Equipe */}
      <div className="bg-white border border-[#d8d8d8] p-4 text-left flex flex-col justify-between transition-all duration-200">
        <div className="text-[10px] font-extrabold tracking-[0.08em] uppercase text-[#8a8a8a] mb-2">
          Ocupação da Equipe
        </div>
        <div className="text-[22px] font-extrabold tracking-[-0.02em] text-[#000000] mb-1">
          {hoursAllocated === null || hoursCapacity === null
            ? '—'
            : `${Math.round(hoursAllocated)}h`}
          {hoursCapacity !== null && (
            <span className="text-[14px] text-[#8a8a8a] font-medium">
              {' '}
              / {Math.round(hoursCapacity)}h
            </span>
          )}
        </div>
        <div className="text-[11px] text-[#5a5a5a] font-medium">
          {occupationPct === null
            ? 'Carregando ocupação…'
            : `${occupationPct.toFixed(1).replace('.', ',')}% de taxa de utilização real`}
        </div>
      </div>

      {/* Card 6: Pipeline Comercial */}
      <div className="bg-white border border-[#d8d8d8] p-4 text-left flex flex-col justify-between transition-all duration-200">
        <div className="text-[10px] font-extrabold tracking-[0.08em] uppercase text-[#8a8a8a] mb-2">
          Pipeline Comercial
        </div>
        <div className="text-[22px] font-extrabold tracking-[-0.02em] text-[#000000] mb-1">
          {formatCurrency(weightedPipeline)}{' '}
          <span className="text-[12px] text-[#ea3d83] font-bold">pond.</span>
        </div>
        <div className="text-[11px] text-[#5a5a5a] font-medium">
          Valor Previsto Real:{' '}
          <strong className="text-black font-bold">
            {pipelineTotal === null ? '—' : formatCurrency(pipelineTotal)}
          </strong>
        </div>
      </div>

      {/* Card 7: Saldo de Caixa (DRE) */}
      <div className="bg-white border border-[#d8d8d8] p-4 text-left flex flex-col justify-between transition-all duration-200">
        <div className="text-[10px] font-extrabold tracking-[0.08em] uppercase text-[#8a8a8a] mb-2">
          Saldo de Caixa
        </div>
        <div className="text-[22px] font-extrabold tracking-[-0.02em] text-[#ea3d83] mb-1">
          {formatCurrency(caixa ? caixa.saldoAtual : null)}
        </div>
        <div className="text-[11px] text-[#5a5a5a] font-medium">
          {caixa ? 'Realizado até hoje (todas as contas)' : '—'}
        </div>
      </div>

      {/* Card 8: Caixa Projetado 30 Dias (DRE) */}
      <div className="bg-white border border-[#d8d8d8] p-4 text-left flex flex-col justify-between transition-all duration-200">
        <div className="text-[10px] font-extrabold tracking-[0.08em] uppercase text-[#8a8a8a] mb-2">
          Caixa Projetado 30 Dias
        </div>
        <div className="text-[22px] font-extrabold tracking-[-0.02em] text-[#ea3d83] mb-1">
          {formatCurrency(caixa ? caixa.projetado30 : null)}
        </div>
        <div className="text-[11px] text-[#5a5a5a] font-medium">
          {caixa ? 'Saldo atual + vencimentos dos próximos 30 dias' : '—'}
        </div>
      </div>
    </div>
  )
}
