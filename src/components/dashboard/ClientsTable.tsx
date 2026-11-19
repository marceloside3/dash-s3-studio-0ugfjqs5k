import React from 'react'
import type { ClientRevenue } from '@/types/dashboard'

interface ClientsTableProps {
  clients: ClientRevenue[]
}

const formatCurrency = (val: number | undefined) => {
  if (val === undefined || isNaN(val)) return 'R$ 0,00'
  return 'R$ ' + val.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

const formatHours = (val: number | undefined) => {
  if (val === undefined || isNaN(val)) return '0,0h'
  return val.toFixed(1).replace('.', ',') + 'h'
}

export function ClientsTable({ clients }: ClientsTableProps) {
  // Exibe clientes ativos + o cliente INTERNO (Side3 Studio, selo próprio),
  // nunca linhas "TOTAL*" nem clientes inativos da planilha.
  const sortedClients = React.useMemo(() => {
    const isTotalRow = (name: string | undefined) => {
      const lower = (name || '').toLowerCase().trim()
      return lower === 'total contratos' || lower.startsWith('total')
    }

    return [...clients]
      .filter((c) => {
        const status = (c.status || '').toLowerCase()
        return !isTotalRow(c.client) && (status === 'ativo' || status === 'interno')
      })
      .sort((a, b) => (a.order_index || 99) - (b.order_index || 99))
  }, [clients])

  // Extract extra columns dynamically from extra_fields
  const dynamicColumns = React.useMemo(() => {
    const colSet = new Set<string>()
    for (const c of clients) {
      if (c.extra_fields && typeof c.extra_fields === 'object') {
        Object.keys(c.extra_fields).forEach((k) => colSet.add(k))
      }
    }
    return Array.from(colSet)
  }, [clients])

  // Calculate totals for active contracts
  const activeClients = sortedClients.filter((c) => c.status === 'Ativo')
  const totalRevenue = activeClients.reduce((acc, c) => acc + (c.revenue || 0), 0)
  const totalHours = activeClients.reduce((acc, c) => acc + (c.hours_month || 0), 0)
  const totalCost = activeClients.reduce((acc, c) => acc + (c.allocated_cost || 0), 0)
  const totalMarginAmount = activeClients.reduce((acc, c) => acc + (c.margin_amount || 0), 0)
  const totalMarginPct = totalRevenue > 0 ? (totalMarginAmount / totalRevenue) * 100 : 0

  return (
    <div className="mb-8">
      {/* Section Header with Hairline */}
      <div className="text-[11px] font-extrabold tracking-[0.14em] uppercase text-black mb-3.5 flex items-center gap-2.5 after:content-[''] after:flex-1 after:h-[1px] after:bg-[#d8d8d8]">
        1. Clientes, Faturamento & Rentabilidade
      </div>

      <div className="bg-white border border-[#d8d8d8] overflow-x-auto">
        <table className="w-full border-collapse text-[12px] text-left">
          <thead>
            <tr>
              <th className="bg-[#f7f7f7] text-[#8a8a8a] font-extrabold text-[10px] uppercase tracking-[0.08em] p-[12px_14px] border-b border-[#d8d8d8] min-w-[150px]">
                Cliente
              </th>
              <th className="bg-[#f7f7f7] text-[#8a8a8a] font-extrabold text-[10px] uppercase tracking-[0.08em] p-[12px_14px] border-b border-[#d8d8d8] min-w-[260px]">
                Escopo de Entrega
              </th>
              <th className="bg-[#f7f7f7] text-[#8a8a8a] font-extrabold text-[10px] uppercase tracking-[0.08em] p-[12px_14px] border-b border-[#d8d8d8] text-right tabular-nums whitespace-nowrap">
                Faturamento
              </th>
              <th className="bg-[#f7f7f7] text-[#8a8a8a] font-extrabold text-[10px] uppercase tracking-[0.08em] p-[12px_14px] border-b border-[#d8d8d8] text-right tabular-nums whitespace-nowrap">
                Horas/Mês
              </th>
              <th className="bg-[#f7f7f7] text-[#8a8a8a] font-extrabold text-[10px] uppercase tracking-[0.08em] p-[12px_14px] border-b border-[#d8d8d8] text-right tabular-nums whitespace-nowrap">
                Custo Alocado
              </th>
              <th className="bg-[#f7f7f7] text-[#8a8a8a] font-extrabold text-[10px] uppercase tracking-[0.08em] p-[12px_14px] border-b border-[#d8d8d8] text-right tabular-nums whitespace-nowrap">
                Margem (R$)
              </th>
              <th className="bg-[#f7f7f7] text-[#8a8a8a] font-extrabold text-[10px] uppercase tracking-[0.08em] p-[12px_14px] border-b border-[#d8d8d8] text-right tabular-nums whitespace-nowrap">
                Margem (%)
              </th>
              <th className="bg-[#f7f7f7] text-[#8a8a8a] font-extrabold text-[10px] uppercase tracking-[0.08em] p-[12px_14px] border-b border-[#d8d8d8] text-center whitespace-nowrap">
                Status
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
            {sortedClients.map((c) => {
              const isPaused = c.status === 'Pausado'
              const isInternal = c.status === 'Interno'
              const isLowMargin = c.margin_pct < 25 && c.margin_pct > 0

              return (
                <tr
                  key={c.id || c.client}
                  className="hover:bg-[#fafafa] transition-colors duration-100"
                >
                  <td className="p-[12px_14px] border-b border-[#eeeeee] align-middle font-bold">
                    <span className={isPaused ? 'text-[#8a8a8a]' : 'text-black'}>{c.client}</span>
                    {isInternal && (
                      <span className="ml-2 inline-block px-[6px] py-[1px] rounded-[4px] text-[9px] font-extrabold uppercase tracking-[0.05em] bg-[rgba(234,61,131,0.12)] text-[#ea3d83] align-middle">
                        Interno
                      </span>
                    )}
                  </td>
                  <td
                    className={`p-[12px_14px] border-b border-[#eeeeee] align-middle text-[11px] ${
                      isPaused ? 'text-[#8a8a8a]' : 'text-[#5a5a5a]'
                    }`}
                  >
                    {c.scope}
                  </td>
                  <td
                    className={`p-[12px_14px] border-b border-[#eeeeee] align-middle text-right tabular-nums font-semibold whitespace-nowrap ${
                      isPaused ? 'text-[#8a8a8a]' : 'text-black'
                    }`}
                  >
                    {formatCurrency(c.revenue)}
                  </td>
                  <td
                    className={`p-[12px_14px] border-b border-[#eeeeee] align-middle text-right tabular-nums font-semibold whitespace-nowrap ${
                      isPaused ? 'text-[#8a8a8a]' : 'text-black'
                    }`}
                  >
                    {formatHours(c.hours_month)}
                  </td>
                  <td
                    className={`p-[12px_14px] border-b border-[#eeeeee] align-middle text-right tabular-nums font-semibold whitespace-nowrap ${
                      isPaused ? 'text-[#8a8a8a]' : 'text-black'
                    }`}
                  >
                    {formatCurrency(c.allocated_cost)}
                  </td>
                  <td
                    className={`p-[12px_14px] border-b border-[#eeeeee] align-middle text-right tabular-nums font-semibold whitespace-nowrap ${
                      isPaused
                        ? 'text-[#8a8a8a]'
                        : isInternal || c.margin_amount < 0
                          ? 'text-[#ea3d83]'
                          : isLowMargin
                            ? 'text-[#d97706]'
                            : 'text-[#16a34a]'
                    }`}
                  >
                    {formatCurrency(c.margin_amount)}
                  </td>
                  <td
                    className={`p-[12px_14px] border-b border-[#eeeeee] align-middle text-right tabular-nums font-bold whitespace-nowrap ${
                      isPaused
                        ? 'text-[#8a8a8a]'
                        : isInternal || c.margin_amount < 0
                          ? 'text-[#ea3d83]'
                          : isLowMargin
                            ? 'text-[#d97706]'
                            : 'text-[#16a34a]'
                    }`}
                  >
                    {isInternal
                      ? `${c.margin_pct.toFixed(1).replace('.', ',')}%`
                      : c.margin_pct > 0
                        ? `${c.margin_pct.toFixed(1).replace('.', ',')}%`
                        : isPaused
                          ? '-'
                          : '0,0%'}
                  </td>
                  <td className="p-[12px_14px] border-b border-[#eeeeee] align-middle text-center whitespace-nowrap">
                    {isInternal ? (
                      <span className="inline-block px-[7px] py-[2px] rounded-[4px] text-[9.5px] font-extrabold uppercase tracking-[0.04em] bg-[rgba(234,61,131,0.12)] text-[#ea3d83]">
                        Interno
                      </span>
                    ) : c.status === 'Ativo' ? (
                      <span className="inline-block px-[7px] py-[2px] rounded-[4px] text-[9.5px] font-extrabold uppercase tracking-[0.04em] bg-[rgba(22,163,74,0.12)] text-[#16a34a]">
                        Ativo
                      </span>
                    ) : (
                      <span className="inline-block px-[7px] py-[2px] rounded-[4px] text-[9.5px] font-extrabold uppercase tracking-[0.04em] bg-[rgba(217,119,6,0.12)] text-[#d97706]">
                        Pausado
                      </span>
                    )}
                  </td>
                  {dynamicColumns.map((colName) => {
                    const extraVal = c.extra_fields?.[colName]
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

            {/* Total Row — espelha a linha TOTAL CONTRATOS da planilha */}
            <tr className="bg-[#f7f7f7] font-extrabold border-t-2 border-black">
              <td
                colSpan={2}
                className="p-[12px_14px] text-black uppercase tracking-wider font-extrabold"
              >
                TOTAL CONTRATOS ATIVOS
              </td>
              <td className="p-[12px_14px] text-right tabular-nums text-[#ea3d83] text-[13px] font-extrabold whitespace-nowrap">
                {formatCurrency(totalRevenue)}
              </td>
              <td className="p-[12px_14px] text-right tabular-nums text-black font-extrabold whitespace-nowrap">
                {formatHours(totalHours)}
              </td>
              <td className="p-[12px_14px] text-right tabular-nums text-black font-extrabold whitespace-nowrap">
                {formatCurrency(totalCost)}
              </td>
              <td className="p-[12px_14px] text-right tabular-nums text-[#16a34a] text-[13px] font-extrabold whitespace-nowrap">
                {formatCurrency(totalMarginAmount)}
              </td>
              <td className="p-[12px_14px] text-right tabular-nums text-[#16a34a] font-extrabold whitespace-nowrap">
                {totalMarginPct.toFixed(1).replace('.', ',')}%
              </td>
              <td></td>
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
