import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { ArrowLeft, CalendarDays, Wallet } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Skeleton } from '@/components/ui/skeleton'
import { MarcarPagoDialog } from '@/components/dre/MarcarPagoDialog'
import { CaixaSaldoChart } from '@/components/dre/CaixaSaldoChart'
import { CaixaDemonstrativo } from '@/components/dre/CaixaDemonstrativo'
import {
  aPagarProximos7Dias,
  aReceberAtrasado,
  calcularResumo,
  construirBuckets,
  filtrarFluxos,
  fluxosDe,
  formatData,
  hojeISO,
  serieSaldoMensal,
  statusClasse,
  STATUS_LABEL,
  type VisaoCaixa,
} from '@/services/caixa'
import { formatBRL, listLancamentos, type DreLancamento } from '@/services/dre'
import { listContas, type DreConta } from '@/services/dre'

const PRESETS = [
  { key: 'mes', label: 'Este mês' },
  { key: '90d', label: 'Próximos 90 dias' },
  { key: 'ano', label: 'Ano atual' },
  { key: 'tudo', label: 'Tudo' },
]

function presetRange(key: string): { de: string; ate: string } {
  const hoje = new Date()
  const k = hojeISO()
  if (key === 'mes') {
    return { de: k.slice(0, 7) + '-01', ate: k.slice(0, 7) + '-31' }
  }
  if (key === '90d') {
    const fim = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + 90)
    return {
      de: k,
      ate: `${fim.getFullYear()}-${String(fim.getMonth() + 1).padStart(2, '0')}-${String(fim.getDate()).padStart(2, '0')}`,
    }
  }
  if (key === 'ano') {
    return { de: `${hoje.getFullYear()}-01-01`, ate: `${hoje.getFullYear()}-12-31` }
  }
  return { de: '', ate: '' }
}

const DreCaixa = () => {
  const [itens, setItens] = useState<DreLancamento[]>([])
  const [contas, setContas] = useState<DreConta[]>([])
  const [loading, setLoading] = useState(true)
  const [visao, setVisao] = useState<VisaoCaixa>('mensal')
  const [preset, setPreset] = useState('90d')
  const [de, setDe] = useState('')
  const [ate, setAte] = useState('')
  const [conta, setConta] = useState('')
  const [pagoAberto, setPagoAberto] = useState<DreLancamento | null>(null)

  const aplicarPreset = useCallback((k: string) => {
    setPreset(k)
    const r = presetRange(k)
    setDe(r.de)
    setAte(r.ate)
  }, [])

  useEffect(() => {
    aplicarPreset('90d')
  }, [aplicarPreset])

  const carregar = useCallback(async () => {
    setLoading(true)
    try {
      const all = await listLancamentos()
      setItens(all)
      try {
        setContas(await listContas())
      } catch {
        setContas([])
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao carregar o fluxo de caixa')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    carregar()
  }, [carregar])

  const fluxos = useMemo(() => fluxosDe(itens), [itens])
  const fluxosFiltrados = useMemo(
    () =>
      filtrarFluxos(fluxos, {
        de,
        ate,
        conta,
      }),
    [fluxos, de, ate, conta],
  )
  const contasIdsAtivas = useMemo(
    () => contas.filter((c) => c.ativa !== false).map((c) => c.id),
    [contas],
  )
  const saldoBaseFiltrado = useMemo(() => {
    if (conta) {
      const c = contas.find((x) => x.id === conta)
      return c && c.ativa !== false ? c.saldo_inicial || 0 : 0
    }
    return contasIdsAtivas.reduce((s, id) => {
      const c = contas.find((x) => x.id === id)
      return s + (c?.saldo_inicial || 0)
    }, 0)
  }, [conta, contas, contasIdsAtivas])

  const resumo = useMemo(
    () => calcularResumo(fluxosFiltrados, contas, new Date()),
    [fluxosFiltrados, contas],
  )
  const buckets = useMemo(
    () => construirBuckets(fluxosFiltrados, visao, saldoBaseFiltrado),
    [fluxosFiltrados, visao, saldoBaseFiltrado],
  )
  const pontos = useMemo(
    () => serieSaldoMensal(fluxosFiltrados, saldoBaseFiltrado),
    [fluxosFiltrados, saldoBaseFiltrado],
  )
  const atrasados = useMemo(() => aReceberAtrasado(itens), [itens])
  const proximos7 = useMemo(() => aPagarProximos7Dias(itens), [itens])

  const nomeConta = (id?: string) => contas.find((c) => c.id === id)?.nome || ''

  return (
    <div className="min-h-dvh bg-[#ededed]">
      <header className="border-b bg-background">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-4">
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
              <h1 className="truncate text-lg font-bold tracking-tight">Fluxo de Caixa</h1>
            </div>
          </div>
          <nav aria-label="Seções do DRE" className="flex gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link to="/dre">DRE Gerencial</Link>
            </Button>
            <Button variant="outline" size="sm" asChild>
              <Link to="/dre/lancamentos">Lançamentos</Link>
            </Button>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-6 py-6 space-y-6">
        {/* Filtros */}
        <Card>
          <CardContent className="flex flex-wrap items-end gap-4 pt-6">
            <div className="space-y-1">
              <Label htmlFor="caixa-periodo">Período</Label>
              <Select value={preset} onValueChange={aplicarPreset}>
                <SelectTrigger id="caixa-periodo" className="w-44 bg-white">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PRESETS.map((p) => (
                    <SelectItem key={p.key} value={p.key}>
                      {p.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="caixa-de">De</Label>
              <Input
                id="caixa-de"
                type="date"
                value={de}
                onChange={(e) => {
                  setDe(e.target.value)
                  setPreset('custom')
                }}
                className="w-40 bg-white"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="caixa-ate">Até</Label>
              <Input
                id="caixa-ate"
                type="date"
                value={ate}
                onChange={(e) => {
                  setAte(e.target.value)
                  setPreset('custom')
                }}
                className="w-40 bg-white"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="caixa-conta">Conta bancária</Label>
              <Select
                value={conta || 'todas'}
                onValueChange={(v) => setConta(v === 'todas' ? '' : v)}
              >
                <SelectTrigger id="caixa-conta" className="w-52 bg-white">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="todas">Todas as contas</SelectItem>
                  {contas.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Visão</Label>
              <Tabs value={visao} onValueChange={(v) => setVisao(v as VisaoCaixa)}>
                <TabsList>
                  <TabsTrigger value="diaria">Diária</TabsTrigger>
                  <TabsTrigger value="semanal">Semanal</TabsTrigger>
                  <TabsTrigger value="mensal">Mensal</TabsTrigger>
                </TabsList>
              </Tabs>
            </div>
          </CardContent>
        </Card>

        {/* Cards de resumo */}
        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-28 rounded-xl" />
            ))}
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Card>
              <CardHeader className="pb-1">
                <CardTitle className="flex items-center gap-2 text-sm font-medium text-[#8a8a8a]">
                  <Wallet className="h-4 w-4 text-[#ea3d83]" aria-hidden="true" />
                  Saldo atual
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold tracking-tight">{formatBRL(resumo.saldoAtual)}</p>
                <p className="text-xs text-[#8a8a8a]">Contas + pagamentos realizados</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-1">
                <CardTitle className="text-sm font-medium text-[#8a8a8a]">
                  Entradas do mês
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold tracking-tight text-emerald-600">
                  + {formatBRL(resumo.entradasMes)}
                </p>
                <p className="text-xs text-[#8a8a8a]">Recebimentos realizados no mês</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-1">
                <CardTitle className="text-sm font-medium text-[#8a8a8a]">Saídas do mês</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold tracking-tight text-rose-600">
                  {/* saidasMes chega positivo; o "−" só entra quando há valor —
                      evita "− -R$ 0,00" (sinal duplicado / -0). */}
                  {resumo.saidasMes > 0 ? `− ${formatBRL(resumo.saidasMes)}` : formatBRL(0)}
                </p>
                <p className="text-xs text-[#8a8a8a]">Pagamentos realizados no mês</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-1">
                <CardTitle className="text-sm font-medium text-[#8a8a8a]">
                  Saldo projetado
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex items-baseline gap-2">
                  <span className="text-xs text-[#8a8a8a]">30d</span>
                  <p
                    className={`text-xl font-bold tracking-tight ${
                      resumo.projetado30 < 0 ? 'text-rose-600' : ''
                    }`}
                  >
                    {formatBRL(resumo.projetado30)}
                  </p>
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-xs text-[#8a8a8a]">60d</span>
                  <p
                    className={`text-xl font-bold tracking-tight ${
                      resumo.projetado60 < 0 ? 'text-rose-600' : ''
                    }`}
                  >
                    {formatBRL(resumo.projetado60)}
                  </p>
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-xs text-[#8a8a8a]">90d</span>
                  <p
                    className={`text-xl font-bold tracking-tight ${
                      resumo.projetado90 < 0 ? 'text-rose-600' : ''
                    }`}
                  >
                    {formatBRL(resumo.projetado90)}
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Gráfico realizado × projetado */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Saldo realizado × projetado</CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-72 w-full" />
            ) : pontos.length === 0 ? (
              <p className="text-sm text-[#8a8a8a]">
                Sem lançamentos com data de caixa no período.
              </p>
            ) : (
              <CaixaSaldoChart pontos={pontos} />
            )}
          </CardContent>
        </Card>

        {/* Demonstrativo */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <CalendarDays className="h-4 w-4 text-[#ea3d83]" aria-hidden="true" />
              Demonstrativo do caixa
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {loading ? (
              <Skeleton className="h-40 w-full" />
            ) : buckets.length === 0 ? (
              <p className="text-sm text-[#8a8a8a]">
                Nenhum movimento com data de pagamento/vencimento no período.
              </p>
            ) : (
              buckets.map((b) => <CaixaDemonstrativo key={b.key} bucket={b} />)
            )}
          </CardContent>
        </Card>

        {/* Listas */}
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base text-rose-600">A receber atrasado</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {atrasados.length === 0 ? (
                <p className="text-sm text-[#8a8a8a]">Nada atrasado. 🎉</p>
              ) : (
                atrasados.map((l) => (
                  <div
                    key={l.id}
                    className="flex items-center justify-between gap-3 rounded-lg border p-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {l.descricao || l.cliente_fornecedor || 'Recebimento'}
                      </p>
                      <p className="text-xs text-[#8a8a8a]">
                        Venceu em {formatData(l.data_vencimento)}
                        {l.cliente_fornecedor ? ` · ${l.cliente_fornecedor}` : ''}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="text-sm font-semibold text-rose-600">
                        {formatBRL(l.valor)}
                      </span>
                      <Button size="sm" variant="outline" onClick={() => setPagoAberto(l)}>
                        Registrar
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">A pagar nos próximos 7 dias</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {proximos7.length === 0 ? (
                <p className="text-sm text-[#8a8a8a]">
                  Nenhum pagamento vencendo nos próximos 7 dias.
                </p>
              ) : (
                proximos7.map((l) => (
                  <div
                    key={l.id}
                    className="flex items-center justify-between gap-3 rounded-lg border p-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {l.descricao || nomeConta(l.conta) || 'Pagamento'}
                      </p>
                      <p className="text-xs text-[#8a8a8a]">
                        Vence em {formatData(l.data_vencimento)}
                        {l.cliente_fornecedor ? ` · ${l.cliente_fornecedor}` : ''}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Badge variant="secondary" className={statusClasse(l.status)}>
                        {STATUS_LABEL[l.status ?? ''] ?? 'A pagar'}
                      </Badge>
                      <span className="text-sm font-semibold">{formatBRL(l.valor)}</span>
                      <Button size="sm" variant="outline" onClick={() => setPagoAberto(l)}>
                        Pagar
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </main>

      <MarcarPagoDialog
        item={pagoAberto}
        onOpenChange={(o) => !o && setPagoAberto(null)}
        onDone={carregar}
      />
    </div>
  )
}

export default DreCaixa
