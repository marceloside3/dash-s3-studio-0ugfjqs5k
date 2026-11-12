import React from 'react'
import type { TeamOccupation } from '@/types/dashboard'

interface TeamTableProps {
  team: TeamOccupation[]
}

const formatCurrency = (val: number | undefined) => {
  if (val === undefined || isNaN(val)) return 'R$ 0,00'
  return 'R$ ' + val.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

const formatHours = (val: number | undefined) => {
  if (val === undefined || isNaN(val)) return '0,0h'
  return val.toFixed(1).replace('.', ',') + 'h'
}

export function TeamTable({ team }: TeamTableProps) {
  const sortedTeam = React.useMemo(() => {
    return [...team].sort((a, b) => (a.order_index || 99) - (b.order_index || 99))
  }, [team])

  // Extract extra columns dynamically from extra_fields
  const dynamicColumns = React.useMemo(() => {
    const colSet = new Set<string>()
    for (const t of team) {
      if (t.extra_fields && typeof t.extra_fields === 'object') {
        Object.keys(t.extra_fields).forEach((k) => colSet.add(k))
      }
    }
    return Array.from(colSet)
  }, [team])

  // Total summary
  const totalSalary = sortedTeam.reduce((acc, t) => acc + (t.salary || 0), 0)
  const totalCapacity = sortedTeam.reduce((acc, t) => acc + (t.capacity_hours || 0), 0)
  const totalAllocated = sortedTeam.reduce((acc, t) => acc + (t.allocated_hours || 0), 0)
  const totalOccupationPct = totalCapacity > 0 ? (totalAllocated / totalCapacity) * 100 : 0
  const avgHourlyCost = totalCapacity > 0 ? totalSalary / totalCapacity : 0

  return (
    <div className="mb-8">
      {/* Section Header */}
      <div className="text-[11px] font-extrabold tracking-[0.14em] uppercase text-black mb-3.5 flex items-center gap-2.5 after:content-[''] after:flex-1 after:h-[1px] after:bg-[#d8d8d8]">
        2. Equipe, Capacidade & Ocupação Calibrada
      </div>

      <div className="bg-white border border-[#d8d8d8] overflow-x-auto">
        <table className="w-full border-collapse text-[12px] text-left">
          <thead>
            <tr>
              <th className="bg-[#f7f7f7] text-[#8a8a8a] font-extrabold text-[10px] uppercase tracking-[0.08em] p-[12px_14px] border-b border-[#d8d8d8] min-w-[180px]">
                Colaborador
              </th>
              <th className="bg-[#f7f7f7] text-[#8a8a8a] font-extrabold text-[10px] uppercase tracking-[0.08em] p-[12px_14px] border-b border-[#d8d8d8] min-w-[200px]">
                Função / Especialidade
              </th>
              <th className="bg-[#f7f7f7] text-[#8a8a8a] font-extrabold text-[10px] uppercase tracking-[0.08em] p-[12px_14px] border-b border-[#d8d8d8] min-w-[100px]">
                Vínculo
              </th>
              <th className="bg-[#f7f7f7] text-[#8a8a8a] font-extrabold text-[10px] uppercase tracking-[0.08em] p-[12px_14px] border-b border-[#d8d8d8] text-right tabular-nums whitespace-nowrap">
                Remuneração
              </th>
              <th className="bg-[#f7f7f7] text-[#8a8a8a] font-extrabold text-[10px] uppercase tracking-[0.08em] p-[12px_14px] border-b border-[#d8d8d8] text-right tabular-nums whitespace-nowrap">
                Capacidade
              </th>
              <th className="bg-[#f7f7f7] text-[#8a8a8a] font-extrabold text-[10px] uppercase tracking-[0.08em] p-[12px_14px] border-b border-[#d8d8d8] text-right tabular-nums whitespace-nowrap">
                Custo-Hora
              </th>
              <th className="bg-[#f7f7f7] text-[#8a8a8a] font-extrabold text-[10px] uppercase tracking-[0.08em] p-[12px_14px] border-b border-[#d8d8d8] text-right tabular-nums whitespace-nowrap">
                Alocado
              </th>
              <th className="bg-[#f7f7f7] text-[#8a8a8a] font-extrabold text-[10px] uppercase tracking-[0.08em] p-[12px_14px] border-b border-[#d8d8d8] min-w-[140px]">
                Ocupação Real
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
            {sortedTeam.map((t) => {
              const occ = t.occupation_pct || 0
              const isOverload = occ > 100
              const isPartner = t.bond_type === 'Parceiro' || t.salary === 0
              const fillPct = Math.min(occ, 100)

              return (
                <tr
                  key={t.id || t.member}
                  className="hover:bg-[#fafafa] transition-colors duration-100"
                >
                  <td
                    className="p-[12px_14px] border-b border-[#eeeeee] align-middle font-bold text-black whitespace-nowrap"
                    title={t.member}
                  >
                    {t.member}
                  </td>
                  <td className="p-[12px_14px] border-b border-[#eeeeee] align-middle text-[11px] text-[#5a5a5a]">
                    {t.role}
                  </td>
                  <td className="p-[12px_14px] border-b border-[#eeeeee] align-middle">
                    {t.bond_type === 'Sócio' ? (
                      <span className="inline-block px-[7px] py-[2px] rounded-[4px] text-[9.5px] font-extrabold uppercase tracking-[0.04em] bg-[rgba(234,61,131,0.10)] text-[#ea3d83]">
                        Sócio
                      </span>
                    ) : t.bond_type === 'Vaga' ? (
                      <span className="inline-block px-[7px] py-[2px] rounded-[4px] text-[9.5px] font-extrabold uppercase tracking-[0.04em] bg-[rgba(234,61,131,0.10)] text-[#ea3d83]">
                        Vaga
                      </span>
                    ) : isPartner ? (
                      <span className="inline-block px-[7px] py-[2px] rounded-[4px] text-[9.5px] font-extrabold uppercase tracking-[0.04em] bg-[#f3f4f6] text-[#5a5a5a]">
                        Parceiro
                      </span>
                    ) : (
                      <span className="inline-block px-[7px] py-[2px] rounded-[4px] text-[9.5px] font-extrabold uppercase tracking-[0.04em] bg-[#f3f4f6] text-[#5a5a5a]">
                        Time interno
                      </span>
                    )}
                  </td>
                  <td className="p-[12px_14px] border-b border-[#eeeeee] align-middle text-right tabular-nums font-semibold text-black whitespace-nowrap">
                    {formatCurrency(t.salary)}
                  </td>
                  <td className="p-[12px_14px] border-b border-[#eeeeee] align-middle text-right tabular-nums font-semibold text-black whitespace-nowrap">
                    {Math.round(t.capacity_hours)}h
                  </td>
                  <td className="p-[12px_14px] border-b border-[#eeeeee] align-middle text-right tabular-nums font-semibold text-black whitespace-nowrap">
                    {formatCurrency(t.hourly_cost)}
                  </td>
                  <td
                    className={`p-[12px_14px] border-b border-[#eeeeee] align-middle text-right tabular-nums font-bold whitespace-nowrap ${
                      isOverload ? 'text-[#ea3d83]' : 'text-black'
                    }`}
                  >
                    {formatHours(t.allocated_hours)}
                  </td>
                  <td className="p-[12px_14px] border-b border-[#eeeeee] align-middle">
                    <div className="flex justify-between text-[10px] font-bold text-black mb-1">
                      <span>{occ.toFixed(1).replace('.', ',')}%</span>
                    </div>
                    <div className="w-full h-[5px] bg-[#e5e5e5] rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          isOverload ? 'bg-[#dc2626]' : occ < 50 ? 'bg-[#ea3d83]' : 'bg-[#16a34a]'
                        }`}
                        style={{ width: `${fillPct}%` }}
                      />
                    </div>
                  </td>
                  <td className="p-[12px_14px] border-b border-[#eeeeee] align-middle text-center whitespace-nowrap">
                    {t.status === 'Sobrecarga' ? (
                      <span className="inline-block px-[7px] py-[2px] rounded-[4px] text-[9.5px] font-extrabold uppercase tracking-[0.04em] bg-[rgba(220,38,38,0.12)] text-[#dc2626]">
                        Sobrecarga
                      </span>
                    ) : (
                      <span className="inline-block px-[7px] py-[2px] rounded-[4px] text-[9.5px] font-extrabold uppercase tracking-[0.04em] bg-[rgba(220,38,38,0.06)] text-[#16a34a]">
                        Disponível
                      </span>
                    )}
                  </td>
                  {dynamicColumns.map((colName) => {
                    const extraVal = t.extra_fields?.[colName]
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
                colSpan={3}
                className="p-[12px_14px] text-black uppercase tracking-wider font-extrabold"
              >
                TOTAL GERAL DA EQUIPE
              </td>
              <td className="p-[12px_14px] text-right tabular-nums text-[#ea3d83] text-[13px] font-extrabold whitespace-nowrap">
                {formatCurrency(totalSalary)}
              </td>
              <td className="p-[12px_14px] text-right tabular-nums text-black font-extrabold whitespace-nowrap">
                {Math.round(totalCapacity)}h
              </td>
              <td className="p-[12px_14px] text-right tabular-nums text-black font-extrabold whitespace-nowrap">
                {formatCurrency(avgHourlyCost)} méd
              </td>
              <td className="p-[12px_14px] text-right tabular-nums text-black font-extrabold whitespace-nowrap">
                {formatHours(totalAllocated)}
              </td>
              <td className="p-[12px_14px]">
                <div className="flex justify-between text-[10px] font-extrabold text-black mb-1">
                  <span>{totalOccupationPct.toFixed(1).replace('.', ',')}%</span>
                </div>
                <div className="w-full h-[5px] bg-[#e5e5e5] rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#16a34a] transition-all duration-500"
                    style={{ width: `${Math.min(totalOccupationPct, 100)}%` }}
                  />
                </div>
              </td>
              <td className="p-[12px_14px] text-center whitespace-nowrap">
                <span className="inline-block px-[7px] py-[2px] rounded-[4px] text-[9.5px] font-extrabold uppercase tracking-[0.04em] bg-[rgba(22,163,74,0.12)] text-[#16a34a]">
                  Equilibrado
                </span>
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
