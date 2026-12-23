import { useState } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { formatBRL, formatData, type BucketCaixa } from '@/services/caixa'
import { nomeCategoria } from '@/services/dreCategorias'
import { STATUS_LABEL, statusClasse } from '@/services/caixa'
import { Badge } from '@/components/ui/badge'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'

/** Uma linha clicável do demonstrativo + os lançamentos que a compõem. */
function LinhaComDetalhe({
  label,
  valor,
  itens,
  destaque,
  colSpan = 3,
  indent,
}: {
  label: string
  valor: number
  itens: BucketCaixa['linhas'][number]['itens']
  destaque?: boolean
  colSpan?: number
  indent?: boolean
}) {
  const [aberta, setAberta] = useState(false)
  const temItens = itens.length > 0
  return (
    <>
      <TableRow
        className={destaque ? 'bg-[#f7ebef]/60 font-semibold' : temItens ? 'cursor-pointer' : ''}
        onClick={temItens ? () => setAberta((v) => !v) : undefined}
      >
        <TableCell colSpan={colSpan} className={indent ? 'pl-8' : undefined}>
          {temItens ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                setAberta((v) => !v)
              }}
              className="inline-flex items-center gap-1 text-left hover:text-[#ea3d83] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#ea3d83] rounded"
              aria-expanded={aberta}
            >
              {aberta ? (
                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              {label}
            </button>
          ) : (
            label
          )}
        </TableCell>
        <TableCell
          className={`text-sm text-right font-medium ${
            valor < 0 ? 'text-rose-600' : 'text-[#2a2a2a]'
          }`}
        >
          {formatBRL(valor)}
        </TableCell>
      </TableRow>
      {aberta &&
        (itens.length === 0 ? (
          <TableRow>
            <TableCell colSpan={colSpan + 1} className="text-sm text-[#8a8a8a] italic pl-8">
              Nenhum lançamento nesta linha.
            </TableCell>
          </TableRow>
        ) : (
          itens.map((l) => (
            <TableRow key={l.id} className="bg-white">
              <TableCell colSpan={2} className="text-sm pl-8 text-[#5a5a5a]">
                {l.descricao || nomeCategoria(l.categoria)}
                {l.subcategoria ? ` — ${l.subcategoria}` : ''}
                {l.cliente_fornecedor ? ` · ${l.cliente_fornecedor}` : ''}
              </TableCell>
              <TableCell className="text-sm">
                <Badge variant="secondary" className={statusClasse(l.status)}>
                  {STATUS_LABEL[l.status ?? ''] ?? '—'}
                </Badge>
                <span className="ml-2 text-xs text-[#8a8a8a]">
                  {formatData(l.data_pagamento || l.data_vencimento)}
                </span>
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
    </>
  )
}

/** Demonstrativo mensal/semanal/diário de um bucket do caixa. */
export function CaixaDemonstrativo({ bucket }: { bucket: BucketCaixa }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead colSpan={3} className="text-sm">
            {bucket.label}
          </TableHead>
          <TableHead className="text-right text-sm">Valor</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <LinhaComDetalhe label="Saldo inicial" valor={bucket.saldoInicial} itens={[]} colSpan={3} />
        {bucket.linhas.map((linha) => (
          <LinhaComDetalhe
            key={linha.key}
            label={linha.label}
            valor={linha.valor}
            itens={linha.itens}
            destaque={linha.key === 'caixa-op' || linha.key === 'saldo-final'}
          />
        ))}
      </TableBody>
    </Table>
  )
}
