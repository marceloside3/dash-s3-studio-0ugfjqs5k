import { useMemo, useState } from 'react'
import {
  ALIQUOTA_SIMPLES_PADRAO,
  formatBRL,
  mesAnterior,
  type CascataMes,
  type DreLancamento,
} from '@/services/dre'
import { calcularCascata } from '@/services/dre'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

interface Props {
  itens: DreLancamento[]
  mesBase: string
  /** Alíquota Simples por mês ("YYYY-MM" → %) — mesma fonte da cascata principal. */
  aliquotas?: Record<string, number>
}

interface LinhaComp {
  label: string
  a: number
  b: number
  formato: 'moeda' | 'pct'
}

function linhas(a: CascataMes, b: CascataMes): LinhaComp[] {
  return [
    { label: 'Receita bruta', a: a.receitaBruta, b: b.receitaBruta, formato: 'moeda' },
    { label: '(−) Deduções da receita', a: -a.deducoes, b: -b.deducoes, formato: 'moeda' },
    { label: '= Receita líquida', a: a.receitaLiquida, b: b.receitaLiquida, formato: 'moeda' },
    { label: '(−) CSP', a: -a.custoServicos, b: -b.custoServicos, formato: 'moeda' },
    { label: '= Lucro bruto', a: a.lucroBruto, b: b.lucroBruto, formato: 'moeda' },
    { label: '(−) Admin', a: -a.admin, b: -b.admin, formato: 'moeda' },
    { label: '(−) Comercial', a: -a.comercial, b: -b.comercial, formato: 'moeda' },
    { label: '(−) Pró-labore', a: -a.proLabore, b: -b.proLabore, formato: 'moeda' },
    { label: '= EBITDA', a: a.ebitda, b: b.ebitda, formato: 'moeda' },
    { label: '(−) Depreciação', a: -a.depreciacao, b: -b.depreciacao, formato: 'moeda' },
    {
      label: '= Lucro operacional (EBIT)',
      a: a.lucroOperacional,
      b: b.lucroOperacional,
      formato: 'moeda',
    },
    {
      label: '(+/−) Resultado financeiro',
      a: a.resultadoFinanceiro,
      b: b.resultadoFinanceiro,
      formato: 'moeda',
    },
    { label: '= Lucro líquido', a: a.lucroLiquido, b: b.lucroLiquido, formato: 'moeda' },
    { label: 'Margem líquida', a: a.margemLiquida, b: b.margemLiquida, formato: 'pct' },
  ]
}

/** Comparação lado a lado: mês base vs. outro mês escolhido.
 *  Usa o MESMO imposto Simples automático da cascata principal:
 *  alíquota do mês de competência × receita bruta (via calcularCascata). */
export function CompararMeses({ itens, mesBase, aliquotas }: Props) {
  const [outro, setOutro] = useState(mesAnterior(mesBase))
  const cascataBase = useMemo(
    () =>
      calcularCascata(
        mesBase,
        itens.filter((i) => i?.mes === mesBase),
        aliquotas?.[mesBase] ?? ALIQUOTA_SIMPLES_PADRAO,
      ),
    [mesBase, itens, aliquotas],
  )
  const cascataOutro = useMemo(
    () =>
      calcularCascata(
        outro,
        itens.filter((i) => i?.mes === outro),
        aliquotas?.[outro] ?? ALIQUOTA_SIMPLES_PADRAO,
      ),
    [outro, itens, aliquotas],
  )
  const linhasComp = linhas(cascataBase, cascataOutro)
  const mesesDisponiveis = useMemo(() => {
    const set = new Set<string>()
    for (const i of itens) if (i?.mes) set.add(i.mes)
    set.add(mesBase)
    if (!set.has(outro)) set.add(outro)
    return Array.from(set).sort()
  }, [itens, mesBase, outro])

  const fmt = (v: number, formato: 'moeda' | 'pct') =>
    formato === 'pct' ? `${v.toFixed(1)}%` : formatBRL(v)

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-sm">
        <span className="text-[#5a5a5a]">Comparar com:</span>
        <Select value={outro} onValueChange={setOutro}>
          <SelectTrigger className="w-44 bg-white" aria-label="Mês para comparar">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {mesesDisponiveis.map((m) => (
              <SelectItem key={m} value={m} disabled={m === mesBase}>
                {m}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Linha</TableHead>
            <TableHead className="text-right">{mesBase}</TableHead>
            <TableHead className="text-right">{outro}</TableHead>
            <TableHead className="text-right">Δ</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {linhasComp.map((l) => (
            <TableRow key={l.label}>
              <TableCell className="text-sm">{l.label}</TableCell>
              <TableCell className="text-sm text-right">{fmt(l.a, l.formato)}</TableCell>
              <TableCell className="text-sm text-right">{fmt(l.b, l.formato)}</TableCell>
              <TableCell
                className={`text-sm text-right font-medium ${
                  l.a - l.b > 0 ? 'text-emerald-600' : l.a - l.b < 0 ? 'text-rose-600' : ''
                }`}
              >
                {fmt(l.a - l.b, l.formato)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
