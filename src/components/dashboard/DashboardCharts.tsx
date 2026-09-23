import React from 'react'
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
  Cell,
} from 'recharts'
import type { ClientRevenue, TeamOccupation } from '@/types/dashboard'

interface DashboardChartsProps {
  clients: ClientRevenue[]
  team: TeamOccupation[]
}

const defaultClients = [
  { client: 'Tachyonix', revenue: 25000, allocated_cost: 9802.35 },
  { client: 'Kidszone', revenue: 25000, allocated_cost: 4093.85 },
  { client: 'Província', revenue: 7500, allocated_cost: 2420.92 },
  { client: 'Deepsoft', revenue: 5200, allocated_cost: 4172.08 },
  { client: 'Peri', revenue: 5000, allocated_cost: 3230.89 },
  { client: 'Padoca', revenue: 3500, allocated_cost: 0 },
  { client: 'B4', revenue: 3000, allocated_cost: 2806.1 },
]

const defaultTeam = [
  { member: 'Lucas', allocated_hours: 202, capacity_hours: 160 },
  { member: 'Nat\u00e1lia O.', allocated_hours: 105, capacity_hours: 160 },
  { member: 'CS Vaga', allocated_hours: 100, capacity_hours: 160 },
  { member: 'Bruno', allocated_hours: 62, capacity_hours: 112 },
  { member: 'Yuri', allocated_hours: 56, capacity_hours: 160 },
  { member: 'Luciana', allocated_hours: 54, capacity_hours: 80 },
  { member: 'Gabriel', allocated_hours: 52, capacity_hours: 160 },
  { member: 'Wesley', allocated_hours: 30, capacity_hours: 160 },
  { member: 'Nat\u00e1lia B.', allocated_hours: 21.7, capacity_hours: 160 },
]

export function DashboardCharts({ clients, team }: DashboardChartsProps) {
  // Filter active clients for Chart 1
  const clientData = React.useMemo(() => {
    if (!clients || clients.length === 0) return defaultClients
    const active = clients.filter((c) => c.status === 'Ativo' && c.revenue > 0)
    if (active.length === 0) return defaultClients
    return active.map((c) => ({
      client: c.client,
      revenue: c.revenue,
      allocated_cost: c.allocated_cost,
    }))
  }, [clients])

  // Process team data for Chart 2 (Horizontal bars)
  const teamData = React.useMemo(() => {
    if (!team || team.length === 0) return defaultTeam
    // Ignore 0 capacity or 0 allocated partner rows from chart
    const relevant = team.filter((t) => t.capacity_hours > 0 || t.allocated_hours > 0)
    if (relevant.length === 0) return defaultTeam
    return relevant.map((t) => {
      let shortName = t.member.split(' ')[0]
      if (t.member.includes('Oliveira')) shortName = 'Nat\u00e1lia O.'
      else if (t.member.includes('Botelho')) shortName = 'Nat\u00e1lia B.'
      else if (t.member.includes('CONTRATA\u00c7\u00c3O')) shortName = 'CS Vaga'
      else if (t.member.includes('Sendyk')) shortName = 'Luciana'

      return {
        member: shortName,
        allocated_hours: t.allocated_hours,
        capacity_hours: t.capacity_hours,
      }
    })
  }, [team])

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-8">
      {/* Chart Box 1: Rentabilidade por Contrato */}
      <div className="bg-white border border-[#d8d8d8] p-[18px_16px]">
        <h3 className="text-[13px] font-extrabold uppercase tracking-[0.04em] text-black mb-1">
          Rentabilidade por Contrato
        </h3>
        <p className="text-[11.5px] text-[#5a5a5a] mb-3.5">
          Faturamento (R$) vs. Custo Operacional Alocado (R$)
        </p>
        <div className="relative h-[240px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={clientData} margin={{ top: 10, right: 10, left: -15, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e5e5" />
              <XAxis
                dataKey="client"
                tick={{ fontSize: 10, fill: '#5a5a5a', fontWeight: 600 }}
                axisLine={{ stroke: '#d8d8d8' }}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 10, fill: '#5a5a5a' }}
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
                }}
              />
              <Legend
                verticalAlign="top"
                align="center"
                iconType="square"
                iconSize={10}
                wrapperStyle={{
                  fontSize: '10px',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  paddingBottom: '8px',
                }}
              />
              <Bar name="Faturamento (R$)" dataKey="revenue" fill="#ea3d83" radius={[4, 4, 0, 0]} />
              <Bar
                name="Custo Alocado (R$)"
                dataKey="allocated_cost"
                fill="#000000"
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Chart Box 2: Ocupação Calibrada do Time */}
      <div className="bg-white border border-[#d8d8d8] p-[18px_16px]">
        <h3 className="text-[13px] font-extrabold uppercase tracking-[0.04em] text-black mb-1">
          Ocupação Calibrada do Time
        </h3>
        <p className="text-[11.5px] text-[#5a5a5a] mb-3.5">
          Horas Alocadas Reais vs. Horas Contratadas
        </p>
        <div className="relative h-[240px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              layout="vertical"
              data={teamData}
              margin={{ top: 10, right: 15, left: 10, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e5e5e5" />
              <XAxis
                type="number"
                tick={{ fontSize: 10, fill: '#5a5a5a' }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v) => `${v}h`}
              />
              <YAxis
                type="category"
                dataKey="member"
                tick={{ fontSize: 10, fill: '#5a5a5a', fontWeight: 600 }}
                axisLine={{ stroke: '#d8d8d8' }}
                tickLine={false}
                width={70}
              />
              <Tooltip
                formatter={(val: number | undefined) => (val !== undefined ? `${val}h` : '')}
                contentStyle={{
                  backgroundColor: '#ffffff',
                  borderColor: '#d8d8d8',
                  borderRadius: 0,
                  fontSize: '11px',
                  fontWeight: 600,
                }}
              />
              <Legend
                verticalAlign="top"
                align="center"
                iconType="square"
                iconSize={10}
                wrapperStyle={{
                  fontSize: '10px',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  paddingBottom: '8px',
                }}
              />
              <Bar name="Horas Alocadas" dataKey="allocated_hours" radius={[0, 4, 4, 0]}>
                {teamData.map((entry, index) => (
                  <Cell
                    key={`cell-${index}`}
                    fill={entry.allocated_hours > 160 ? '#ea3d83' : '#222222'}
                  />
                ))}
              </Bar>
              <Bar
                name="Capacidade Contratada"
                dataKey="capacity_hours"
                fill="#d8d8d8"
                radius={[0, 4, 4, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  )
}
