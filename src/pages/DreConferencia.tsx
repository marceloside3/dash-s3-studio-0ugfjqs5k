import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { ArrowLeft, Scale } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import MonthSelect from '@/components/dre/MonthSelect'
import { MarcarPagoDialog } from '@/components/dre/MarcarPagoDialog'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import {
  ALIQUOTA_SIMPLES_PADRAO,
  calcularCascata,
  formatBRL,
  formatPct,
  getAliquota,
  listLancamentos,
  mesAtual,
  type DreLancamento,
} from '@/services/dre'
import { fluxosDe } from '@/services/caixa'
import { nomeCategoria } from '@/services/dreCategorias'
import { formatData } from '@/services/caixa'

/**
 * Conferência mensal: imposto calculado no DRE (alíquota × receita bruta da
 * competência) × DAS pago no caixa no período (data de pagamento).
 */
const DreConferencia = () => {
  const [mes, setMes] = useState(mesAtual())
  const [itens, setItens] = useState<DreLancamento[]>([])
  const [aliquota, setAliquota] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [pagoAberto, setPagoAberto] = useState<DreLancamento | null>(null)

  useEffect(() => {
    let alive = true
    setLoading(true)
    // allSettled: se uma chamada falhar, a outra continua alimentando a tela
    // (hoje o imposto aparece como 0% / R$ 0,00 quando algo quebra).
    Promise.allSettled([listLancamentos(), getAliquota(mes)])
      .then(([resLanc, resCfg]) => {
        if (!alive) return
        if (resLanc.status === 'fulfilled') {
          setItens(resLanc.value)
        } else {
          toast.error(
            getErrorMessage(resLanc.reason) || 'Erro ao carregar os lançamentos da conferência',
          )
        }
        if (resCfg.status === 'fulfilled') {
          setAliquota(Number(resCfg.value?.aliquota_simples ?? ALIQUOTA_SIMPLES_PADRAO))
        } else {
          setAliquota(ALIQUOTA_SIMPLES_PADRAO)
          toast.error(getErrorMessage(resCfg.reason) || 'Erro ao carregar a alíquota do mês')
        }
      })
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [mes])

  // Mesma receita bruta e mesma alíquota do DRE do mês (calcularCascata com a
  // alíquota vigente).
  const cascata = useMemo(() => calcularCascata(mes, itens, aliquota ?? 0), [mes, itens, aliquota])

  // DAS pago no caixa: categoria pagamento-impostos-das com data de pagamento
  // (realizado) DENTRO do mês selecionado — independentemente da competência.
  const dasPago = useMemo(() => {
    return fluxosDe(itens).filter(
      (f) =>
        f.realizado && f.item.categoria === 'pagamento-impostos-das' && f.data.slice(0, 7) === mes,
    )
  }, [itens, mes])

  const dasTotal = dasPago.reduce((s, f) => s + f.item.valor, 0)
  // Mesmo cálculo do DRE detalhado: alíquota do mês × receita bruta do mês.
  const impostoCalculado = cascata.impostoSimples
  const diferenca = impostoCalculado - dasTotal // >0 = falta pagar; <0 = pagou a mais

  return (
    <div className="min-h-dvh bg-[#ededed]">
      <header className="border-b bg-background">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 px-6 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <Button variant="ghost" size="icon" asChild aria-label="Voltar ao DRE Gerencial">
              <Link to="/dre">
                <ArrowLeft className="h-5 w-5" aria-hidden="true" />
              </Link>
            </Button>
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#ea3d83]">
                Side3 Studio — DRE
              </p>
              <h1 className="truncate text-lg font-bold tracking-tight">Conferência de impostos</h1>
            </div>
          </div>
          <div className="w-44">
            <MonthSelect value={mes} onChange={setMes} ariaLabel="Competência da conferência" />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl px-6 py-6 space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Scale className="h-4 w-4 text-[#ea3d83]" aria-hidden="true" />
              Simples Nacional — {mes}
            </CardTitle>
            <CardDescription>
              Imposto previsto no DRE (alíquota × receita bruta da competência) comparado ao DAS
              efetivamente pago no caixa no mês.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {loading ? (
              <>
                <Skeleton className="h-16 w-full" />
                <Skeleton className="h-16 w-full" />
              </>
            ) : (
              <>
                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="rounded-lg border p-4">
                    <p className="text-xs text-[#8a8a8a]">
                      Imposto calculado ({formatPct(aliquota ?? ALIQUOTA_SIMPLES_PADRAO)})
                    </p>
                    <p className="mt-1 text-xl font-bold">{formatBRL(impostoCalculado)}</p>
                    <p className="text-xs text-[#8a8a8a]">
                      sobre receita bruta de {formatBRL(cascata.receitaBruta)}
                    </p>
                  </div>
                  <div className="rounded-lg border p-4">
                    <p className="text-xs text-[#8a8a8a]">DAS pago no caixa</p>
                    <p className="mt-1 text-xl font-bold">{formatBRL(dasTotal)}</p>
                    <p className="text-xs text-[#8a8a8a]">
                      {dasPago.length} pagamento{dasPago.length === 1 ? '' : 's'}
                    </p>
                  </div>
                  <div
                    className={`rounded-lg border p-4 ${
                      Math.abs(diferenca) < 0.005
                        ? 'border-emerald-200 bg-emerald-50'
                        : diferenca > 0
                          ? 'border-amber-200 bg-amber-50'
                          : 'border-sky-200 bg-sky-50'
                    }`}
                  >
                    <p className="text-xs text-[#8a8a8a]">Diferença</p>
                    <p className="mt-1 text-xl font-bold">{formatBRL(Math.abs(diferenca))}</p>
                    <p className="text-xs text-[#8a8a8a]">
                      {Math.abs(diferenca) < 0.005
                        ? 'Conferido — sem diferença'
                        : diferenca > 0
                          ? 'A pagar além do já pago'
                          : 'Pago a mais (antecipação/crédito)'}
                    </p>
                  </div>
                </div>

                <div>
                  <p className="mb-2 text-sm font-medium">Pagamentos de DAS no caixa em {mes}</p>
                  {dasPago.length === 0 ? (
                    <p className="text-sm text-[#8a8a8a]">
                      Nenhum pagamento de DAS registrado com data de pagamento neste mês.
                    </p>
                  ) : (
                    <ul className="divide-y rounded-lg border">
                      {dasPago.map((f) => (
                        <li
                          key={f.item.id}
                          className="flex items-center justify-between gap-3 px-3 py-2"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm">
                              {f.item.descricao || nomeCategoria(f.item.categoria)}
                            </p>
                            <p className="text-xs text-[#8a8a8a]">
                              Pago em {formatData(f.data)} · competência {f.item.mes}
                            </p>
                          </div>
                          <span className="text-sm font-semibold">{formatBRL(f.item.valor)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  <p className="mt-2 text-xs text-[#8a8a8a]">
                    Precisa registrar um pagamento? Use a categoria "Pagamento de impostos (DAS)"
                    nos Lançamentos e marque como pago.
                  </p>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </main>

      <MarcarPagoDialog
        item={pagoAberto}
        onOpenChange={(o) => !o && setPagoAberto(null)}
        onDone={async () => {
          /* recarregar */
        }}
      />
    </div>
  )
}

export default DreConferencia
