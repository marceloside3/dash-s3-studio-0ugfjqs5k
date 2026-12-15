import { useMemo } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { formatBRL, mesCurto, type CascataMes } from '@/services/dre'

interface PontoCascata {
  name: string
  /** Valor absoluto da barra (para o gráfico). */
  valor: number
  /** Valor assinado, para o tooltip. */
  assinado: number
  cor: string
  /** Base do barra (acumulado) e topo — recharts não tem waterfall nativo. */
  base: number
  subtrai: boolean
}

function pontosDaCascata(c: CascataMes, labelMes: string): PontoCascata[] {
  const pts: PontoCascata[] = []
  let acumulado = 0

  pts.push({
    name: `Rec. bruta\n${labelMes}`,
    valor: c.receitaBruta,
    assinado: c.receitaBruta,
    cor: '#10b981',
    base: 0,
    subtrai: false,
  })
  acumulado = c.receitaBruta

  const passo = (nome: string, delta: number, cor: string) => {
    const novo = acumulado + delta
    pts.push({
      name: nome,
      valor: Math.abs(delta),
      assinado: delta,
      cor,
      base: Math.min(acumulado, novo),
      subtrai: delta < 0,
    })
    acumulado = novo
  }

  passo('Deduções', -c.deducoes, '#f97316')
  pts.push({
    name: 'Rec. líquida',
    valor: c.receitaLiquida,
    assinado: c.receitaLiquida,
    cor: '#10b981',
    base: 0,
    subtrai: false,
  })
  acumulado = c.receitaLiquida
  passo('CSP', -c.custoServicos, '#f97316')
  pts.push({
    name: 'Lucro bruto',
    valor: c.lucroBruto,
    assinado: c.lucroBruto,
    cor: '#10b981',
    base: 0,
    subtrai: false,
  })
  acumulado = c.lucroBruto
  passo('Admin', -c.admin, '#f97316')
  passo('Comercial', -c.comercial, '#f97316')
  passo('Pró-labore', -c.proLabore, '#f97316')
  pts.push({
    name: 'EBITDA',
    valor: c.ebitda,
    assinado: c.ebitda,
    cor: '#10b981',
    base: 0,
    subtrai: false,
  })
  acumulado = c.ebitda
  passo('Depreciação', -c.depreciacao, '#f97316')
  pts.push({
    name: 'EBIT',
    valor: c.lucroOperacional,
    assinado: c.lucroOperacional,
    cor: '#10b981',
    base: 0,
    subtrai: false,
  })
  acumulado = c.lucroOperacional
  passo('Res. fin.', c.resultadoFinanceiro, c.resultadoFinanceiro >= 0 ? '#10b981' : '#f97316')
  pts.push({
    name: 'Lucro líq.',
    valor: c.lucroLiquido,
    assinado: c.lucroLiquido,
    cor: '#0ea5e9',
    base: 0,
    subtrai: false,
  })

  return pts
}

/** Gráfico de cascata (waterfall) da receita bruta até o lucro líquido. */
export function WaterfallChart({ cascata }: { cascata: CascataMes }) {
  const dados = useMemo(() => pontosDaCascata(cascata, mesCurto(cascata.mes)), [cascata])

  return (
    <div
      className="h-72"
      role="img"
      aria-label="Gráfico de cascata da receita bruta ao lucro líquido"
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={dados} margin={{ top: 12, right: 12, left: 0, bottom: 24 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis
            dataKey="name"
            tick={{ fontSize: 10 }}
            interval={0}
            angle={-30}
            textAnchor="end"
            height={56}
          />
          <YAxis
            tick={{ fontSize: 11 }}
            tickFormatter={(v) => `${Math.round(Number(v) / 1000)}k`}
          />
          <Tooltip
            formatter={(_, __, item) => {
              const p = item?.payload as PontoCascata | undefined
              return formatBRL(p?.assinado ?? 0)
            }}
          />
          <ReferenceLine y={0} stroke="#cbd5e1" />
          <Bar dataKey="valor" stackId="a" radius={[3, 3, 0, 0]}>
            {dados.map((p, i) => (
              <Cell key={i} fill={p.cor} fillOpacity={p.subtrai ? 0.85 : 1} />
            ))}
          </Bar>
          {/* Barra invisível que "empurra" cada segmento até a sua base. */}
          <Bar dataKey="base" stackId="a" fill="transparent" legendType="none" />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
