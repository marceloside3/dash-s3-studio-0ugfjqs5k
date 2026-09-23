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
  // Sort clients by order_index
  const sortedClients = React.useMemo(() => {
    return [...clients].sort((a, b) => (a.order_index || 99) - (b.order_index || 99))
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
              <th className="bg-[#f7f7f7] text-[#8a8a8a] font-extrabold text-[10px] uppercase tracking-[0.08em] p-[12px_14px] border-b border-[#d8d8d8] whitespace-nowrap">
                Cliente
              </th>
              <th className="bg-[#f7f7f7] text-[#8a8a8a] font-extrabold text-[10px] uppercase tracking-[0.08em] p-[12px_14px] border-b border-[#d8d8d8] whitespace-nowrap">
                Escopo de Entrega
              </th>
              <th className="bg-[#f7f7f7] text-[#8a8a8a] font-extrabold text-[10px] uppercase tracking-[0.08em] p-[12px_14px] border-b border-[#d8d8d8] whitespace-nowrap text-right tabular-nums">
                Faturamento
              </th>
              <th className="bg-[#f7f7f7] text-[#8a8a8a] font-extrabold text-[10px] uppercase tracking-[0.08em] p-[12px_14px] border-b border-[#d8d8d8] whitespace-nowrap text-right tabular-nums">
                Horas/Mês
              </th>
              <th className="bg-[#f7f7f7] text-[#8a8a8a] font-extrabold text-[10px] uppercase tracking-[0.08em] p-[12px_14px] border-b border-[#d8d8d8] whitespace-nowrap text-right tabular-nums">
                Custo Alocado
              </th>
              <th className="bg-[#f7f7f7] text-[#8a8a8a] font-extrabold text-[10px] uppercase tracking-[0.08em] p-[12px_14px] border-b border-[#d8d8d8] whitespace-nowrap text-right tabular-nums">
                Margem (R$)
              </th>
              <th className="bg-[#f7f7f7] text-[#8a8a8a] font-extrabold text-[10px] uppercase tracking-[0.08em] p-[12px_14px] border-b border-[#d8d8d8] whitespace-nowrap text-right tabular-nums">
                Margem (%)
              </th>
              <th className="bg-[#f7f7f7] text-[#8a8a8a] font-extrabold text-[10px] uppercase tracking-[0.08em] p-[12px_14px] border-b border-[#d8d8d8] whitespace-nowrap text-center">
                Status
              </th>
            </tr>
          </thead>
          <tbody>
            {sortedClients.map((c) => {
              const isPaused = c.status === 'Pausado'
              const isLowMargin = c.margin_pct < 25 && c.margin_pct > 0

              return (
                <tr
                  key={c.id || c.client}
                  className="hover:bg-[#fafafa] transition-colors duration-100"
                >
                  <td className="p-[12px_14px] border-b border-[#eeeeee] align-middle">
                    <strong
                      className={isPaused ? 'text-[#8a8a8a] font-bold' : 'text-black font-bold'}
                    >
                      {c.client}
                    </strong>
                  </td>
                  <td
                    className={`p-[12px_14px] border-b border-[#eeeeee] align-middle text-[11px] ${
                      isPaused ? 'text-[#8a8a8a]' : 'text-[#5a5a5a]'
                    }`}
                  >
                    {c.scope}
                  </td>
                  <td
                    className={`p-[12px_14px] border-b border-[#eeeeee] align-middle text-right tabular-nums font-semibold ${
                      isPaused ? 'text-[#8a8a8a]' : 'text-black'
                    }`}
                  >
                    {formatCurrency(c.revenue)}
                  </td>
                  <td
                    className={`p-[12px_14px] border-b border-[#eeeeee] align-middle text-right tabular-nums font-semibold ${
                      isPaused ? 'text-[#8a8a8a]' : 'text-black'
                    }`}
                  >
                    {formatHours(c.hours_month)}
                  </td>
                  <td
                    className={`p-[12px_14px] border-b border-[#eeeeee] align-middle text-right tabular-nums font-semibold ${
                      isPaused ? 'text-[#8a8a8a]' : 'text-black'
                    }`}
                  >
                    {formatCurrency(c.allocated_cost)}
                  </td>
                  <td
                    className={`p-[12px_14px] border-b border-[#eeeeee] align-middle text-right tabular-nums font-semibold ${
                      isPaused
                        ? 'text-[#8a8a8a]'
                        : isLowMargin
                          ? 'text-[#d97706]'
                          : 'text-[#16a34a]'
                    }`}
                  >
                    {formatCurrency(c.margin_amount)}
                  </td>
                  <td
                    className={`p-[12px_14px] border-b border-[#eeeeee] align-middle text-right tabular-nums font-bold ${
                      isPaused
                        ? 'text-[#8a8a8a]'
                        : isLowMargin
                          ? 'text-[#d97706]'
                          : 'text-[#16a34a]'
                    }`}
                  >
                    {c.margin_pct > 0
                      ? `${c.margin_pct.toFixed(1).replace('.', ',')}%`
                      : isPaused
                        ? '-'
                        : '0,0%'}
                  </td>
                  <td className="p-[12px_14px] border-b border-[#eeeeee] align-middle text-center">
                    {c.status === 'Ativo' ? (
                      <span className="inline-block px-[7px] py-[2px] rounded-[4px] text-[9.5px] font-extrabold uppercase tracking-[0.04em] bg-[rgba(22,163,74,0.12)] text-[#16a34a]">
                        Ativo
                      </span>
                    ) : (
                      <span className="inline-block px-[7px] py-[2px] rounded-[4px] text-[9.5px] font-extrabold uppercase tracking-[0.04em] bg-[rgba(217,119,6,0.12)] text-[#d97706]">
                        Pausado
                      </span>
                    )}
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
                TOTAL CONTRATOS ATIVOS
              </td>
              <td className="p-[12px_14px] text-right tabular-nums text-[#ea3d83] text-[14px] font-extrabold">
                {formatCurrency(totalRevenue)}
              </td>
              <td className="p-[12px_14px] text-right tabular-nums text-black font-extrabold">
                {formatHours(totalHours)}
              </td>
              <td className="p-[12px_14px] text-right tabular-nums text-black font-extrabold">
                {formatCurrency(totalCost)}
              </td>
              <td className="p-[12px_14px] text-right tabular-nums text-[#16a34a] text-[14px] font-extrabold">
                {formatCurrency(totalMarginAmount)}
              </td>
              <td className="p-[12px_14px] text-right tabular-nums text-[#16a34a] font-extrabold">
                {totalMarginPct.toFixed(1).replace('.', ',')}%
              </td>
              <td></td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  )
}
