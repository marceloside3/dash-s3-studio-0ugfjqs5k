import React from 'react'
import type { PipelineOpportunity } from '@/types/dashboard'

interface PipelineTableProps {
  pipeline: PipelineOpportunity[]
}

const formatCurrency = (val: number | undefined) => {
  if (val === undefined || isNaN(val)) return 'R$ 0,00'
  return 'R$ ' + val.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

export function PipelineTable({ pipeline }: PipelineTableProps) {
  const sortedPipeline = React.useMemo(() => {
    return [...pipeline].sort((a, b) => (a.order_index || 99) - (b.order_index || 99))
  }, [pipeline])

  // Summary
  const totalForecast = sortedPipeline.reduce((acc, p) => acc + (p.forecast_value || 0), 0)
  const totalWeighted = sortedPipeline.reduce((acc, p) => acc + (p.weighted_value || 0), 0)
  const avgProb = totalForecast > 0 ? (totalWeighted / totalForecast) * 100 : 0

  // Total demanded hours
  const totalHoursDemanded = sortedPipeline.reduce((acc, p) => {
    if (!p.estimated_hours) return acc
    const num = parseFloat(p.estimated_hours.replace(/[^\d.]/g, ''))
    return isNaN(num) ? acc : acc + num
  }, 0)

  return (
    <div className="mb-8">
      {/* Section Header */}
      <div className="text-[11px] font-extrabold tracking-[0.14em] uppercase text-black mb-3.5 flex items-center gap-2.5 after:content-[''] after:flex-1 after:h-[1px] after:bg-[#d8d8d8]">
        3. Pipeline Comercial & Projeção
      </div>

      <div className="bg-white border border-[#d8d8d8] overflow-x-auto">
        <table className="w-full border-collapse text-[12px] text-left">
          <thead>
            <tr>
              <th className="bg-[#f7f7f7] text-[#8a8a8a] font-extrabold text-[10px] uppercase tracking-[0.08em] p-[12px_14px] border-b border-[#d8d8d8] whitespace-nowrap">
                Oportunidade / Conta
              </th>
              <th className="bg-[#f7f7f7] text-[#8a8a8a] font-extrabold text-[10px] uppercase tracking-[0.08em] p-[12px_14px] border-b border-[#d8d8d8] whitespace-nowrap">
                Status / Etapa do Funil
              </th>
              <th className="bg-[#f7f7f7] text-[#8a8a8a] font-extrabold text-[10px] uppercase tracking-[0.08em] p-[12px_14px] border-b border-[#d8d8d8] whitespace-nowrap text-right tabular-nums">
                Valor Previsto (Real)
              </th>
              <th className="bg-[#f7f7f7] text-[#8a8a8a] font-extrabold text-[10px] uppercase tracking-[0.08em] p-[12px_14px] border-b border-[#d8d8d8] whitespace-nowrap text-right tabular-nums">
                Probabilidade
              </th>
              <th className="bg-[#f7f7f7] text-[#8a8a8a] font-extrabold text-[10px] uppercase tracking-[0.08em] p-[12px_14px] border-b border-[#d8d8d8] whitespace-nowrap text-right tabular-nums">
                Valor Ponderado
              </th>
              <th className="bg-[#f7f7f7] text-[#8a8a8a] font-extrabold text-[10px] uppercase tracking-[0.08em] p-[12px_14px] border-b border-[#d8d8d8] whitespace-nowrap text-center">
                Previsão
              </th>
              <th className="bg-[#f7f7f7] text-[#8a8a8a] font-extrabold text-[10px] uppercase tracking-[0.08em] p-[12px_14px] border-b border-[#d8d8d8] whitespace-nowrap text-right tabular-nums">
                Horas Estimadas
              </th>
            </tr>
          </thead>
          <tbody>
            {sortedPipeline.map((p) => {
              const prob = p.probability_pct || 0
              let probColor = 'text-[#16a34a]'
              if (prob < 30) probColor = 'text-[#8a8a8a]'
              else if (prob < 60) probColor = 'text-[#d97706]'

              return (
                <tr
                  key={p.id || p.opportunity}
                  className="hover:bg-[#fafafa] transition-colors duration-100"
                >
                  <td className="p-[12px_14px] border-b border-[#eeeeee] align-middle">
                    <strong className="text-black font-bold">{p.opportunity}</strong>
                  </td>
                  <td className="p-[12px_14px] border-b border-[#eeeeee] align-middle text-[11px] text-[#5a5a5a]">
                    {p.stage}
                  </td>
                  <td className="p-[12px_14px] border-b border-[#eeeeee] align-middle text-right tabular-nums font-semibold text-black">
                    {formatCurrency(p.forecast_value)}
                  </td>
                  <td
                    className={`p-[12px_14px] border-b border-[#eeeeee] align-middle text-right tabular-nums font-bold ${probColor}`}
                  >
                    {prob}%
                  </td>
                  <td className="p-[12px_14px] border-b border-[#eeeeee] align-middle text-right tabular-nums font-bold text-[#ea3d83]">
                    {formatCurrency(p.weighted_value)}
                  </td>
                  <td className="p-[12px_14px] border-b border-[#eeeeee] align-middle text-center text-[11px] text-[#5a5a5a]">
                    {p.forecast_date || '-'}
                  </td>
                  <td className="p-[12px_14px] border-b border-[#eeeeee] align-middle text-right tabular-nums font-semibold text-black">
                    {p.estimated_hours || '0h'}
                  </td>
                </tr>
              )
            })}

            {/* Total Row */}
            <tr className="bg-[#f7f7f7] font-extrabold border-t-2 border-black">
              <td
                colSpan={2}
                className="p-[12px_14px] text-black uppercase tracking-wider font-extrabold"
              >
                TOTAL DO PIPELINE COMERCIAL
              </td>
              <td className="p-[12px_14px] text-right tabular-nums text-black text-[14px] font-extrabold">
                {formatCurrency(totalForecast)}
              </td>
              <td className="p-[12px_14px] text-right tabular-nums text-black font-extrabold">
                {avgProb.toFixed(1).replace('.', ',')}% méd
              </td>
              <td className="p-[12px_14px] text-right tabular-nums text-[#ea3d83] text-[14px] font-extrabold">
                {formatCurrency(totalWeighted)}
              </td>
              <td></td>
              <td className="p-[12px_14px] text-right tabular-nums text-[#16a34a] font-extrabold">
                +{Math.round(totalHoursDemanded)}h demandadas
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  )
}
