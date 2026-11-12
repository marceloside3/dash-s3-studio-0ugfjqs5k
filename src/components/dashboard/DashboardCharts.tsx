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
  { client: 'Tachyonix', revenue: 25000, allocated_cost: 9165.0 },
  { client: 'Kidszone', revenue: 25000, allocated_cost: 4093.85 },
  { client: 'Província', revenue: 7500, allocated_cost: 2420.92 },
  { client: 'Deepsoft', revenue: 5200, allocated_cost: 4172.08 },
  { client: 'Peri', revenue: 5000, allocated_cost: 3230.89 },
  { client: 'Padoca', revenue: 3500, allocated_cost: 796.68 },
  { client: 'B4', revenue: 3000, allocated_cost: 1531.4 },
]

const defaultTeam = [
  { member: 'Lucas Santos', allocated_hours: 188, capacity_hours: 160 },
  { member: 'Natália Oliveira', allocated_hours: 105, capacity_hours: 160 },
  { member: 'CS (Contratação)', allocated_hours: 100, capacity_hours: 160 },
  { member: 'Bruno', allocated_hours: 62, capacity_hours: 112 },
  { member: 'Yuri', allocated_hours: 56, capacity_hours: 160 },
  { member: 'Luciana Sendyk', allocated_hours: 54, capacity_hours: 80 },
  { member: 'Gabriel', allocated_hours: 52, capacity_hours: 160 },
  { member: 'Wesley', allocated_hours: 30, capacity_hours: 160 },
  { member: 'Natalia Botelho', allocated_hours: 21.7, capacity_hours: 160 },
]

export function DashboardCharts({ clients, team }: DashboardChartsProps) {
  // Filter active clients for Chart 1 (excluding internal ghost rows)
  const clientData = React.useMemo(() => {
    if (!clients || clients.length === 0) return defaultClients
    const isGhost = (name: string | undefined) => {
      const lower = (name || '').toLowerCase().trim()
      return (
        lower === 'site3 studio' ||
        lower === 'side3 studio' ||
        lower === 'site três studio' ||
        lower === 'site tres studio' ||
        lower === 'total contratos' ||
        lower.startsWith('total')
      )
    }
    const active = clients.filter(
      (c) => !isGhost(c.client) && (c.status || '').toLowerCase() === 'ativo' && c.revenue > 0,
    )
    if (active.length === 0) return defaultClients
    return active.map((c) => ({
      client: c.client,
      revenue: c.revenue,
      allocated_cost: c.allocated_cost,
    }))
  }, [clients])

  // Process team data for Chart 2 (Horizontal bars) — ALL synced people, no slice/top-N filter
  const teamData = React.useMemo(() => {
    if (!team || team.length === 0) return defaultTeam
    return team.map((t) => {
      let displayName = t.member
      if (t.member.includes('CONTRATAÇÃO')) {
        displayName = 'CS (Contratação)'
      }

      return {
        member: displayName,
        allocated_hours: t.allocated_hours,
        capacity_hours: t.capacity_hours,
      }
    })
  }, [team])

  // Axis sizing so EVERY name renders fully visible (never hidden/truncated):
  // width reserved for labels scales with the longest name present in the data
  const yAxisWidth = React.useMemo(() => {
    const longest = teamData.reduce((max, t) => Math.max(max, (t.member || '').length), 0)
    // ~6.4px per char at fontSize 11 semibold + padding
    return Math.min(Math.max(Math.ceil(longest * 6.4) + 26, 120), 260)
  }, [teamData])

  // Height grows with the team so tick labels never collide (recharts would omit them)
  const teamChartHeight = Math.max(320, teamData.length * 30 + 50)

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 mb-8">
      {/* Chart Box 1: Rentabilidade por Contrato */}
      <div className="bg-white border border-[#d8d8d8] p-5 sm:p-6 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between mb-1">
            <h3 className="text-[13px] font-extrabold uppercase tracking-[0.04em] text-black">
              Rentabilidade por Contrato
            </h3>
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#8a8a8a] bg-[#f5f5f5] px-2 py-0.5">
              Faturamento vs. Custo
            </span>
          </div>
          <p className="text-[11.5px] text-[#5a5a5a] mb-4">
            Comparativo de receita mensal faturada (R$) contra o custo operacional da equipe alocada
            (R$)
          </p>
        </div>

        <div className="relative h-[290px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={clientData} margin={{ top: 15, right: 15, left: 10, bottom: 25 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e5e5" />
              <XAxis
                dataKey="client"
                tick={{ fontSize: 11, fill: '#333333', fontWeight: 600 }}
                axisLine={{ stroke: '#d8d8d8' }}
                tickLine={false}
                interval={0}
                angle={-15}
                textAnchor="end"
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
                align="center"
                iconType="square"
                iconSize={10}
                wrapperStyle={{
                  fontSize: '10px',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  paddingBottom: '12px',
                }}
              />
              <Bar name="Faturamento (R$)" dataKey="revenue" fill="#ea3d83" radius={[3, 3, 0, 0]} />
              <Bar
                name="Custo Alocado (R$)"
                dataKey="allocated_cost"
                fill="#111111"
                radius={[3, 3, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Chart Box 2: Equipe — Capacidade & Ocupação Calibrada */}
      <div className="bg-white border border-[#d8d8d8] p-5 sm:p-6 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between mb-1">
            <h3 className="text-[13px] font-extrabold uppercase tracking-[0.04em] text-black">
              Equipe — Capacidade & Ocupação Calibrada
            </h3>
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#ea3d83] bg-[rgba(234,61,131,0.08)] px-2 py-0.5">
              Horas Reais
            </span>
          </div>
          <p className="text-[11.5px] text-[#5a5a5a] mb-4">
            Horas alocadas reais em projetos vs. Capacidade máxima contratada (com nomes completos)
          </p>
        </div>

        <div className="relative w-full" style={{ height: teamChartHeight }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              layout="vertical"
              data={teamData}
              margin={{ top: 10, right: 20, left: 0, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e5e5e5" />
              <XAxis
                type="number"
                tick={{ fontSize: 11, fill: '#5a5a5a' }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v) => `${v}h`}
              />
              <YAxis
                type="category"
                dataKey="member"
                tick={{ fontSize: 11, fill: '#222222', fontWeight: 600 }}
                axisLine={{ stroke: '#d8d8d8' }}
                tickLine={false}
                interval={0}
                width={yAxisWidth}
              />
              <Tooltip
                formatter={(val: number | undefined) => (val !== undefined ? `${val}h` : '')}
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
                align="center"
                iconType="square"
                iconSize={10}
                wrapperStyle={{
                  fontSize: '10px',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  paddingBottom: '12px',
                }}
              />
              <Bar name="Horas Alocadas" dataKey="allocated_hours" radius={[0, 3, 3, 0]}>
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
                radius={[0, 3, 3, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  )
}
