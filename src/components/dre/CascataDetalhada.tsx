import { Fragment, useState } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { formatBRL, formatPct, type CascataMes } from '@/services/dre'
import { nomeCategoria, type CategoriaId } from '@/services/dreCategorias'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'

interface LinhaDre {
  key: string
  label: string
  valor: number
  /** 'subtotal' = linha resultado (Receita líquida, Lucro bruto…); 'info' = abaixo da linha. */
  estilo: 'normal' | 'subtracao' | 'adicao' | 'subtotal' | 'info'
  categoria?: CategoriaId
}

function linhasDaCascata(c: CascataMes): LinhaDre[] {
  return [
    {
      key: 'receita-bruta',
      label: 'Receita bruta',
      valor: c.receitaBruta,
      estilo: 'normal',
      categoria: 'receita-bruta',
    },
    {
      key: 'deducoes',
      label: '(−) Deduções da receita',
      valor: -c.deducoes,
      estilo: 'subtracao',
      categoria: 'deducoes-receita',
    },
    {
      key: 'receita-liquida',
      label: '= Receita líquida',
      valor: c.receitaLiquida,
      estilo: 'subtotal',
    },
    {
      key: 'csp',
      label: '(−) Custo dos serviços prestados',
      valor: -c.custoServicos,
      estilo: 'subtracao',
      categoria: 'custo-servicos',
    },
    { key: 'lucro-bruto', label: '= Lucro bruto', valor: c.lucroBruto, estilo: 'subtotal' },
    { key: 'margem-bruta', label: 'Margem bruta', valor: c.margemBruta, estilo: 'info' },
    {
      key: 'admin',
      label: '(−) Despesas administrativas',
      valor: -c.admin,
      estilo: 'subtracao',
      categoria: 'despesas-administrativas',
    },
    {
      key: 'comercial',
      label: '(−) Despesas comerciais',
      valor: -c.comercial,
      estilo: 'subtracao',
      categoria: 'despesas-comerciais',
    },
    {
      key: 'pro-labore',
      label: '(−) Pró-labore dos sócios',
      valor: -c.proLabore,
      estilo: 'subtracao',
      categoria: 'pro-labore',
    },
    { key: 'ebitda', label: '= EBITDA', valor: c.ebitda, estilo: 'subtotal' },
    { key: 'margem-ebitda', label: 'Margem EBITDA', valor: c.margemEbitda, estilo: 'info' },
    {
      key: 'depreciacao',
      label: '(−) Depreciação',
      valor: -c.depreciacao,
      estilo: 'subtracao',
      categoria: 'depreciacao',
    },
    {
      key: 'ebit',
      label: '= Lucro operacional (EBIT)',
      valor: c.lucroOperacional,
      estilo: 'subtotal',
    },
    {
      key: 'res-fin',
      label: '(+/−) Resultado financeiro',
      valor: c.resultadoFinanceiro,
      estilo: c.resultadoFinanceiro >= 0 ? 'adicao' : 'subtracao',
      categoria: 'resultado-financeiro',
    },
    { key: 'lucro-liq', label: '= Lucro líquido', valor: c.lucroLiquido, estilo: 'subtotal' },
    { key: 'margem-liq', label: 'Margem líquida', valor: c.margemLiquida, estilo: 'info' },
    {
      key: 'dist',
      label: '(−) Distribuição de lucros e retiradas',
      valor: -c.distribuicaoLucros,
      estilo: 'info',
      categoria: 'distribuicao-lucros',
    },
    {
      key: 'saldo',
      label: 'Saldo após distribuição',
      valor: c.saldoAposDistribuicao,
      estilo: 'info',
    },
  ]
}

/** Chaves de MARGEM: mostram só o % — sem valor em R$ (pedido do usuário). */
const MARGENS_SOMENTE_PCT = new Set(['margem-bruta', 'margem-ebitda', 'margem-liq'])

/** % da linha sobre a receita líquida.
 *  Linhas de margem já guardam % — mostra direto. "Saldo após distribuição"
 *  e "Distribuição" guardam VALOR em R$, então o % é calculado aqui. */
function pctSobreReceitaLiquida(linha: LinhaDre, c: CascataMes): string {
  if (MARGENS_SOMENTE_PCT.has(linha.key)) return formatPct(linha.valor)
  if (c.receitaLiquida <= 0) return '—'
  return formatPct((Math.abs(linha.valor) / c.receitaLiquida) * 100)
}

export function CascataDetalhada({ cascata }: { cascata: CascataMes }) {
  const [aberta, setAberta] = useState<CategoriaId | null>(null)
  const linhas = linhasDaCascata(cascata)

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Linha</TableHead>
          <TableHead className="text-right">% s/ rec. líq.</TableHead>
          <TableHead className="text-right">Valor</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {linhas.map((linha) => {
          const podeAbrir = Boolean(linha.categoria)
          const expandida = aberta !== null && aberta === linha.categoria
          const lancamentos = linha.categoria
            ? (cascata.porCategoria.get(linha.categoria)?.lancamentos ?? [])
            : []
          return (
            <Fragment key={linha.key}>
              <TableRow
                className={
                  linha.estilo === 'subtotal'
                    ? 'bg-[#f7ebef]/60 font-semibold'
                    : linha.estilo === 'info'
                      ? 'text-[#5a5a5a] italic'
                      : ''
                }
              >
                <TableCell className="text-sm">
                  {podeAbrir ? (
                    <button
                      type="button"
                      onClick={() => setAberta(expandida ? null : (linha.categoria ?? null))}
                      className="inline-flex items-center gap-1 text-left hover:text-[#ea3d83] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#ea3d83] rounded"
                      aria-expanded={expandida}
                    >
                      {expandida ? (
                        <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      {linha.label}
                    </button>
                  ) : (
                    linha.label
                  )}
                </TableCell>
                <TableCell className="text-sm text-right text-[#5a5a5a]">
                  {pctSobreReceitaLiquida(linha, cascata)}
                </TableCell>
                <TableCell
                  className={`text-sm text-right font-medium ${
                    linha.valor < 0 ? 'text-rose-600' : 'text-[#2a2a2a]'
                  }`}
                >
                  {MARGENS_SOMENTE_PCT.has(linha.key) ? '—' : formatBRL(linha.valor)}
                </TableCell>
              </TableRow>
              {expandida &&
                linha.categoria === 'deducoes-receita' &&
                cascata.impostoSimples > 0 && (
                  <TableRow className="bg-white">
                    <TableCell className="text-sm pl-8 text-[#5a5a5a]">
                      Imposto Simples Nacional (
                      {cascata.receitaBruta > 0
                        ? formatPct((cascata.impostoSimples / cascata.receitaBruta) * 100)
                        : '—'}
                      ) — automático
                    </TableCell>
                    <TableCell className="text-sm text-right text-[#8a8a8a]">saída</TableCell>
                    <TableCell className="text-sm text-right text-rose-600">
                      − {formatBRL(cascata.impostoSimples)}
                    </TableCell>
                  </TableRow>
                )}
              {expandida &&
                (lancamentos.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={3} className="text-sm text-[#8a8a8a] italic pl-8">
                      Nenhum lançamento nesta categoria no mês.
                    </TableCell>
                  </TableRow>
                ) : (
                  lancamentos.map((l) => (
                    <TableRow key={l.id} className="bg-white">
                      <TableCell className="text-sm pl-8 text-[#5a5a5a]">
                        {l.descricao || nomeCategoria(l.categoria)}
                        {l.subcategoria ? ` — ${l.subcategoria}` : ''}
                      </TableCell>
                      <TableCell className="text-sm text-right text-[#8a8a8a]">
                        {l.tipo === 'entrada' ? 'entrada' : 'saída'}
                      </TableCell>
                      <TableCell
                        className={`text-sm text-right ${
                          l.tipo === 'entrada' ? 'text-emerald-600' : 'text-rose-600'
                        }`}
                      >
                        {l.tipo === 'entrada' ? '+' : '−'} {formatBRL(l.valor)}
                      </TableCell>
                    </TableRow>
                  ))
                ))}
            </Fragment>
          )
        })}
      </TableBody>
    </Table>
  )
}
