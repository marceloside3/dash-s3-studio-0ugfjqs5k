import { useMemo } from 'react'
import {
  CartesianGrid,
  ReferenceLine,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { formatBRL, type PontoSaldo } from '@/services/caixa'

/**
 * Saldo de caixa — linha cheia = realizado (por data de pagamento), tracejada =
 * projetado (por vencimento). Mês com saldo projetado negativo fica vermelho
 * (ponto + eixo X).
 */
export function CaixaSaldoChart({ pontos }: { pontos: PontoSaldo[] }) {
  const negativos = useMemo(
    () => new Set(pontos.filter((p) => (p.projetado ?? 0) < 0).map((p) => p.label)),
    [pontos],
  )

  return (
    <div
      className="h-72"
      role="img"
      aria-label="Gráfico de saldo de caixa realizado e projetado; meses com projeção negativa destacados em vermelho"
    >
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={pontos} margin={{ top: 10, right: 16, bottom: 4, left: 4 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 12 }}
            tickFormatter={(label: string) => (negativos.has(label) ? `${label} ⚠` : label)}
          />
          <YAxis
            tick={{ fontSize: 12 }}
            tickFormatter={(v) => `${Math.round(Number(v) / 1000)}k`}
          />
          <Tooltip
            formatter={(v, name) => [
              formatBRL(Number(v)),
              name === 'projetado' ? 'Saldo projetado' : 'Saldo realizado',
            ]}
            labelFormatter={(label) =>
              negativos.has(String(label)) ? `${label} — projetado negativo` : String(label)
            }
          />
          <ReferenceLine y={0} stroke="#94a3b8" strokeDasharray="4 4" />
          <Line
            type="monotone"
            dataKey="realizado"
            name="realizado"
            stroke="#ea3d83"
            strokeWidth={2}
            connectNulls={false}
            dot={{ r: 2 }}
          />
          <Line
            type="monotone"
            dataKey="projetado"
            name="projetado"
            stroke="#ea3d83"
            strokeWidth={2}
            strokeDasharray="6 4"
            connectNulls={false}
            dot={(props: { payload?: { projetado?: number | null }; cx?: number; cy?: number }) => {
              const { payload, cx, cy } = props
              if (payload?.projetado == null || cx == null || cy == null) return <g key="" />
              const neg = (payload.projetado ?? 0) < 0
              return (
                <circle
                  key={`${cx}-${cy}`}
                  cx={cx}
                  cy={cy}
                  r={4}
                  fill={neg ? '#dc2626' : '#ea3d83'}
                  stroke="#fff"
                />
              )
            }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}
