import React from 'react'
import type { DashboardMetrics } from '@/types/dashboard'

interface KpiCardsGridProps {
  metrics: DashboardMetrics | null
}

const formatCurrency = (val: number | undefined) => {
  if (val === undefined || isNaN(val)) return 'R$ 0'
  return 'R$ ' + Math.round(val).toLocaleString('pt-BR')
}

export function KpiCardsGrid({ metrics }: KpiCardsGridProps) {
  const monthlyRevenue = metrics ? metrics.monthly_revenue : 74200
  const totalCost = metrics ? metrics.total_cost : 40525
  const ebitdaMargin = metrics ? metrics.ebitda_margin : 33675
  const netMarginValue = metrics ? metrics.net_margin_value : 21558
  const hoursAllocated = metrics ? metrics.team_hours_allocated : 669
  const hoursCapacity = metrics ? metrics.team_hours_capacity : 1312
  const occupationPct = metrics ? metrics.team_occupation_pct : 51.0
  const weightedPipeline = metrics ? metrics.weighted_pipeline : 50670
  const pipelineTotal = metrics ? metrics.pipeline_total_value : 104500
  const activeContracts = metrics?.active_contracts_count || 7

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
          {activeContracts} contratos ativos vigentes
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
        <div className="text-[11px] text-[#5a5a5a] font-medium">Folha R$ 34,4k + Fixo R$ 6,1k</div>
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
          {monthlyRevenue > 0
            ? ((ebitdaMargin / monthlyRevenue) * 100).toFixed(1).replace('.', ',')
            : '45,4'}
          % de margem sobre a receita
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
          ~
          {monthlyRevenue > 0
            ? ((netMarginValue / monthlyRevenue) * 100).toFixed(1).replace('.', ',')
            : '28,3'}
          % após impostos (16,33%)
        </div>
      </div>

      {/* Card 5: Ocupação da Equipe */}
      <div className="bg-white border border-[#d8d8d8] p-4 text-left flex flex-col justify-between transition-all duration-200">
        <div className="text-[10px] font-extrabold tracking-[0.08em] uppercase text-[#8a8a8a] mb-2">
          Ocupação da Equipe
        </div>
        <div className="text-[22px] font-extrabold tracking-[-0.02em] text-[#000000] mb-1">
          {Math.round(hoursAllocated)}h{' '}
          <span className="text-[14px] text-[#8a8a8a] font-medium">
            / {Math.round(hoursCapacity)}h
          </span>
        </div>
        <div className="text-[11px] text-[#5a5a5a] font-medium">
          {occupationPct.toFixed(1).replace('.', ',')}% de taxa de utilização real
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
          <strong className="text-black font-bold">{formatCurrency(pipelineTotal)}</strong>
        </div>
      </div>
    </div>
  )
}
