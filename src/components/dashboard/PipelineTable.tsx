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

  // Extract extra columns dynamically from extra_fields
  const dynamicColumns = React.useMemo(() => {
    const colSet = new Set<string>()
    for (const p of pipeline) {
      if (p.extra_fields && typeof p.extra_fields === 'object') {
        Object.keys(p.extra_fields).forEach((k) => colSet.add(k))
      }
    }
    return Array.from(colSet)
  }, [pipeline])

  // Summary
  const totalForecast = sortedPipeline.reduce((acc, p) => acc + (p.forecast_value || 0), 0)
  const totalWeighted = sortedPipeline.reduce((acc, p) => acc + (p.weighted_value || 0), 0)
  const avgProb = totalForecast > 0 ? (totalWeighted / totalForecast) * 100 : 0

  // Total demanded hours
  const totalHoursDemanded = sortedPipeline.reduce((acc, p) => {
    if (!p.estimated_hours) return acc
    // Handle pt-BR formatted strings with comma decimal (e.g. "100,0h", "82,0h", "100h/mês")
    let clean = String(p.estimated_hours).replace(/[^\d,.]/g, '')
    if (clean.includes(',') && clean.includes('.')) {
      clean = clean.replace(/\./g, '').replace(',', '.')
    } else if (clean.includes(',')) {
      clean = clean.replace(',', '.')
    }
    const num = parseFloat(clean)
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
              <th className="bg-[#f7f7f7] text-[#8a8a8a] font-extrabold text-[10px] uppercase tracking-[0.08em] p-[12px_14px] border-b border-[#d8d8d8] min-w-[170px]">
                Oportunidade / Conta
              </th>
              <th className="bg-[#f7f7f7] text-[#8a8a8a] font-extrabold text-[10px] uppercase tracking-[0.08em] p-[12px_14px] border-b border-[#d8d8d8] min-w-[280px]">
                Status / Etapa do Funil
              </th>
              <th className="bg-[#f7f7f7] text-[#8a8a8a] font-extrabold text-[10px] uppercase tracking-[0.08em] p-[12px_14px] border-b border-[#d8d8d8] text-right tabular-nums whitespace-nowrap">
                Valor Previsto (Real)
              </th>
              <th className="bg-[#f7f7f7] text-[#8a8a8a] font-extrabold text-[10px] uppercase tracking-[0.08em] p-[12px_14px] border-b border-[#d8d8d8] text-right tabular-nums whitespace-nowrap">
                Probabilidade
              </th>
              <th className="bg-[#f7f7f7] text-[#8a8a8a] font-extrabold text-[10px] uppercase tracking-[0.08em] p-[12px_14px] border-b border-[#d8d8d8] text-right tabular-nums whitespace-nowrap">
                Valor Ponderado
              </th>
              <th className="bg-[#f7f7f7] text-[#8a8a8a] font-extrabold text-[10px] uppercase tracking-[0.08em] p-[12px_14px] border-b border-[#d8d8d8] text-center whitespace-nowrap">
                Previsão
              </th>
              <th className="bg-[#f7f7f7] text-[#8a8a8a] font-extrabold text-[10px] uppercase tracking-[0.08em] p-[12px_14px] border-b border-[#d8d8d8] text-right tabular-nums whitespace-nowrap">
                Horas Estimadas
              </th>
              {dynamicColumns.map((colName) => (
                <th
                  key={colName}
                  className="bg-[#f7f7f7] text-[#ea3d83] font-extrabold text-[10px] uppercase tracking-[0.08em] p-[12px_14px] border-b border-[#d8d8d8] text-left whitespace-nowrap"
                >
                  {colName}
                </th>
              ))}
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
                  <td className="p-[12px_14px] border-b border-[#eeeeee] align-middle font-bold text-black">
                    {p.opportunity}
                  </td>
                  <td className="p-[12px_14px] border-b border-[#eeeeee] align-middle text-[11px] text-[#5a5a5a]">
                    {p.stage}
                  </td>
                  <td className="p-[12px_14px] border-b border-[#eeeeee] align-middle text-right tabular-nums font-semibold text-black whitespace-nowrap">
                    {formatCurrency(p.forecast_value)}
                  </td>
                  <td
                    className={`p-[12px_14px] border-b border-[#eeeeee] align-middle text-right tabular-nums font-bold whitespace-nowrap ${probColor}`}
                  >
                    {prob}%
                  </td>
                  <td className="p-[12px_14px] border-b border-[#eeeeee] align-middle text-right tabular-nums font-bold text-[#ea3d83] whitespace-nowrap">
                    {formatCurrency(p.weighted_value)}
                  </td>
                  <td className="p-[12px_14px] border-b border-[#eeeeee] align-middle text-center text-[11px] text-[#5a5a5a] whitespace-nowrap">
                    {p.forecast_date || '-'}
                  </td>
                  <td className="p-[12px_14px] border-b border-[#eeeeee] align-middle text-right tabular-nums font-semibold text-black whitespace-nowrap">
                    {p.estimated_hours || '0h'}
                  </td>
                  {dynamicColumns.map((colName) => {
                    const extraVal = p.extra_fields?.[colName]
                    return (
                      <td
                        key={colName}
                        className="p-[12px_14px] border-b border-[#eeeeee] align-middle text-[11px] text-[#5a5a5a] whitespace-nowrap font-medium"
                      >
                        {extraVal !== undefined && extraVal !== null && extraVal !== ''
                          ? String(extraVal)
                          : '-'}
                      </td>
                    )
                  })}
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
              <td className="p-[12px_14px] text-right tabular-nums text-black text-[13px] font-extrabold whitespace-nowrap">
                {formatCurrency(totalForecast)}
              </td>
              <td className="p-[12px_14px] text-right tabular-nums text-black font-extrabold whitespace-nowrap">
                {avgProb.toFixed(1).replace('.', ',')}% méd
              </td>
              <td className="p-[12px_14px] text-right tabular-nums text-[#ea3d83] text-[13px] font-extrabold whitespace-nowrap">
                {formatCurrency(totalWeighted)}
              </td>
              <td></td>
              <td className="p-[12px_14px] text-right tabular-nums text-[#16a34a] font-extrabold whitespace-nowrap">
                +{totalHoursDemanded.toFixed(1).replace('.', ',')}h demandadas
              </td>
              {dynamicColumns.map((colName) => (
                <td key={colName} className="p-[12px_14px] border-b border-[#eeeeee]"></td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  )
}
