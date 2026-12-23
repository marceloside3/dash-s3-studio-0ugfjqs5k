import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  BookOpen,
  LayoutDashboard,
  LogOut,
  Scale,
  Settings,
  Users,
  UsersRound,
  Wallet,
} from 'lucide-react'
import {
  calcularCascata,
  calcularVariacao,
  dreLogout,
  formatBRL,
  formatPct,
  ALIQUOTA_SIMPLES_PADRAO,
  getAliquotas,
  getDreSession,
  listLancamentos,
  mesAnterior,
  mesCurto,
  mesLabel,
  type CascataMes,
  type DreLancamento,
  type DrePapel,
  type Variacao,
} from '@/services/dre'
import MonthSelect from '@/components/dre/MonthSelect'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { CascataDetalhada } from '@/components/dre/CascataDetalhada'
import { WaterfallChart } from '@/components/dre/WaterfallChart'
import { CompararMeses } from '@/components/dre/CompararMeses'

const MESES_ABREV = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
]

interface KpiComVariacao {
  label: string
  valor: number
  var: Variacao
  formato: 'moeda' | 'pct'
}

function CardKpi({ kpi }: { kpi: KpiComVariacao }) {
  const subiu = kpi.var.direcao === 'alta'
  const cor =
    kpi.var.direcao === 'estavel' ? 'text-slate-500' : subiu ? 'text-emerald-600' : 'text-rose-600'
  return (
    <Card className="border-none shadow-lg shadow-rose-200/50 bg-white">
      <CardHeader className="pb-1">
        <CardTitle className="text-sm text-[#5a5a5a]">{kpi.label}</CardTitle>
      </CardHeader>
      <CardContent>
        <p className="text-2xl font-bold text-[#2a2a2a]">
          {kpi.formato === 'pct' ? formatPct(kpi.valor) : formatBRL(kpi.valor)}
        </p>
        <p className={`text-xs mt-1 ${cor}`}>
          {kpi.var.direcao === 'estavel'
            ? 'sem variação vs. mês anterior'
            : `${subiu ? '▲' : '▼'} ${formatPct(Math.abs(kpi.var.pct))} vs. mês anterior`}
        </p>
      </CardContent>
    </Card>
  )
}

export default function DreGerencial() {
  const session = getDreSession()
  const navigate = useNavigate()
  const papel: DrePapel = session?.papel ?? 'financeiro'
  const podeVerTudo = papel === 'admin' || papel === 'socio'

  // Sessão inexistente/vencida: vai ao login em vez de renderizar como
  // "financeiro" fantasma (chamadas sairiam como convidado).
  useEffect(() => {
    if (!session) {
      dreLogout()
      navigate('/login', { replace: true })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    let alive = true
    setLoading(true)
    // allSettled: uma chamada falha não zera os dados que a outra trouxe.
    Promise.allSettled([listLancamentos(), getAliquotas()])
      .then(([resLanc, resAliq]) => {
        if (!alive) return
        if (resLanc.status === 'fulfilled') {
          setItens(Array.isArray(resLanc.value) ? resLanc.value : [])
          setErro('')
        } else if (getErrorMessage(resLanc.reason).includes('expirou')) {
          dreLogout()
          navigate('/login', { replace: true })
          return
        } else {
          setErro('Não foi possível carregar os lançamentos. Recarregue a página.')
        }
        if (resAliq.status === 'fulfilled') {
          setAliquotas(resAliq.value ?? {})
        }
      })
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [])

  const [mes, setMes] = useState(() => {
    const now = new Date()
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  })
  const [itens, setItens] = useState<DreLancamento[]>([])
  const [aliquotas, setAliquotas] = useState<Record<string, number>>({})
  const [loading, setLoading] = useState(true)
  const [erro, setErro] = useState('')

  // Cascarata do mês selecionado e do anterior (para variação MoM), com o
  // imposto Simples automático: alíquota do mês × receita bruta.
  const aliquotaMes = aliquotas[mes] ?? ALIQUOTA_SIMPLES_PADRAO
  const cascata = useMemo(
    () =>
      calcularCascata(
        mes,
        itens.filter((i) => i?.mes === mes),
        aliquotaMes,
      ),
    [mes, itens, aliquotaMes],
  )
  const aliquotaMesAnterior = aliquotas[mesAnterior(mes)] ?? ALIQUOTA_SIMPLES_PADRAO
  const cascataAnterior = useMemo(
    () =>
      calcularCascata(
        mesAnterior(mes),
        itens.filter((i) => i?.mes === mesAnterior(mes)),
        aliquotaMesAnterior,
      ),
    [mes, itens, aliquotaMesAnterior],
  )

  const kpis: KpiComVariacao[] = [
    {
      label: 'Receita bruta',
      valor: cascata.receitaBruta,
      var: calcularVariacao(cascata.receitaBruta, cascataAnterior.receitaBruta),
      formato: 'moeda',
    },
    {
      label: 'EBITDA',
      valor: cascata.ebitda,
      var: calcularVariacao(cascata.ebitda, cascataAnterior.ebitda),
      formato: 'moeda',
    },
    {
      label: 'Lucro líquido',
      valor: cascata.lucroLiquido,
      var: calcularVariacao(cascata.lucroLiquido, cascataAnterior.lucroLiquido),
      formato: 'moeda',
    },
    {
      label: 'Margem líquida',
      valor: cascata.margemLiquida,
      var: calcularVariacao(cascata.margemLiquida, cascataAnterior.margemLiquida),
      formato: 'pct',
    },
  ]

  // Evolução mensal: últimos 12 meses com lançamentos (janela Jan/2026 → hoje+12).
  const evolucao = useMemo(() => {
    const agora = new Date()
    const lista: { label: string; receita: number; lucro: number }[] = []
    const cursor = new Date(2026, 0, 1)
    const limite = new Date(agora.getFullYear(), agora.getMonth(), 1)
    while (cursor <= limite) {
      const key = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}`
      const c = calcularCascata(
        key,
        itens.filter((i) => i?.mes === key),
        aliquotas[key] ?? ALIQUOTA_SIMPLES_PADRAO,
      )
      lista.push({ label: mesCurto(key), receita: c.receitaBruta, lucro: c.lucroLiquido })
      cursor.setMonth(cursor.getMonth() + 1)
    }
    return lista
  }, [itens, aliquotas])

  if (loading) {
    return (
      <div className="min-h-dvh bg-[#f7ebef] p-6 space-y-4">
        <Skeleton className="h-8 w-64 bg-white/60" />
        <div className="grid md:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-28 bg-white/60" />
          ))}
        </div>
        <Skeleton className="h-72 bg-white/60" />
      </div>
    )
  }

  if (erro) {
    return (
      <div className="min-h-dvh bg-[#f7ebef] flex items-center justify-center p-6">
        <Card className="max-w-sm border-none shadow-lg shadow-rose-200/50 bg-white text-center">
          <CardHeader>
            <CardTitle className="text-lg font-bold text-[#2a2a2a]">
              Não foi possível carregar o DRE
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-[#5a5a5a]">{erro}</p>
            <Button
              onClick={() => window.location.reload()}
              className="bg-[#ea3d83] hover:bg-[#d5306f] text-white"
            >
              Recarregar
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="min-h-dvh bg-[#f7ebef] p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" asChild aria-label="Voltar">
              <Link to="/">
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              </Link>
            </Button>
            <div>
              <h1 className="text-2xl font-bold text-[#2a2a2a]">DRE Gerencial</h1>
              <p className="text-sm text-[#5a5a5a]">
                Competência: {mesLabel(mes)} — receita e despesa pelo mês em que aconteceram.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="secondary" className="capitalize bg-white/80">
              {session?.nome ?? 'Financeiro'} · {papel}
            </Badge>
            <MonthSelect
              value={mes}
              onChange={setMes}
              className="w-44 bg-white"
              ariaLabel="Mês do DRE"
            />
            <Button asChild variant="outline" className="border-[#ea3d83] text-[#ea3d83]">
              <Link to="/dre/caixa">
                <Wallet className="w-4 h-4 mr-1" aria-hidden="true" /> Fluxo de Caixa
              </Link>
            </Button>
            {(papel === 'admin' || papel === 'socio') && (
              <Button asChild variant="outline" className="border-[#ea3d83] text-[#ea3d83]">
                <Link to="/dre/lancamentos">
                  <BookOpen className="w-4 h-4 mr-1" aria-hidden="true" /> Lançamentos
                </Link>
              </Button>
            )}
            {papel === 'financeiro' && (
              <Button asChild variant="outline" className="border-[#ea3d83] text-[#ea3d83]">
                <Link to="/dre/lancamentos">
                  <BookOpen className="w-4 h-4 mr-1" aria-hidden="true" /> Lançar gastos
                </Link>
              </Button>
            )}
            <Button asChild variant="outline" className="border-[#ea3d83] text-[#ea3d83]">
              <Link to="/dre/conferencia">
                <Scale className="w-4 h-4 mr-1" aria-hidden="true" /> Conferência
              </Link>
            </Button>
            {(papel === 'admin' || papel === 'socio') && (
              <Button asChild variant="outline" className="border-[#ea3d83] text-[#ea3d83]">
                <Link to="/dre/configuracoes">
                  <Settings className="w-4 h-4 mr-1" aria-hidden="true" /> Configurações
                </Link>
              </Button>
            )}
            {papel === 'admin' && (
              <Button asChild variant="outline" className="border-[#ea3d83] text-[#ea3d83]">
                <Link to="/dre/acessos">
                  <Users className="w-4 h-4 mr-1" aria-hidden="true" /> Acessos
                </Link>
              </Button>
            )}
            <Button variant="ghost" size="sm" onClick={dreLogout} aria-label="Sair do DRE">
              <LogOut className="w-4 h-4" aria-hidden="true" />
            </Button>
          </div>
        </div>

        {/* Atalho para o painel executivo */}
        {podeVerTudo && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate('/painel')}
            className="text-[#5a5a5a]"
          >
            <LayoutDashboard className="w-4 h-4 mr-1" aria-hidden="true" /> Ir ao Painel Executivo
          </Button>
        )}

        {/* 4 KPIs com variação vs. mês anterior */}
        <div className="grid md:grid-cols-4 gap-4">
          {kpis.map((k) => (
            <CardKpi key={k.label} kpi={k} />
          ))}
        </div>

        {/* Evolução mensal */}
        <Card className="border-none shadow-lg shadow-rose-200/50 bg-white">
          <CardHeader>
            <CardTitle className="text-base font-bold text-[#2a2a2a]">
              Evolução mensal — Receita × Lucro líquido
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div
              className="h-72"
              role="img"
              aria-label="Gráfico de evolução mensal de receita e lucro líquido"
            >
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={evolucao}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                  <YAxis
                    tick={{ fontSize: 12 }}
                    tickFormatter={(v) => `${Math.round(Number(v) / 1000)}k`}
                  />
                  <Tooltip formatter={(v) => formatBRL(Number(v))} />
                  <Line
                    type="monotone"
                    dataKey="receita"
                    name="Receita bruta"
                    stroke="#10b981"
                    strokeWidth={2}
                  />
                  <Line
                    type="monotone"
                    dataKey="lucro"
                    name="Lucro líquido"
                    stroke="#ea3d83"
                    strokeWidth={2}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* DRE detalhado */}
        <Card className="border-none shadow-lg shadow-rose-200/50 bg-white">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle className="text-base font-bold text-[#2a2a2a]">
              Demonstrativo do mês
            </CardTitle>
            <Dialog>
              <DialogTrigger asChild>
                <Button className="bg-[#ea3d83] hover:bg-[#d5306f] text-white">
                  Ver DRE detalhado
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-3xl max-h-[85dvh] overflow-y-auto">
                <DialogHeader>
                  <DialogTitle>DRE detalhado — {mesLabel(mes)}</DialogTitle>
                  <DialogDescription>
                    Cascata completa, com % sobre a receita líquida. Clique numa categoria para ver
                    os lançamentos dela.
                  </DialogDescription>
                </DialogHeader>
                <CascataDetalhada cascata={cascata} />
                <WaterfallChart cascata={cascata} />
                <CompararMeses itens={itens} mesBase={mes} aliquotas={aliquotas} />
              </DialogContent>
            </Dialog>
          </CardHeader>
          <CardContent>
            <CascataDetalhada cascata={cascata} />
          </CardContent>
        </Card>

        {papel === 'admin' && (
          <p className="text-xs text-[#5a5a5a] flex items-center gap-1">
            <UsersRound className="w-3 h-3 inline" aria-hidden="true" />
            Como Super Admin você gerencia os acessos em "Acessos".
          </p>
        )}
      </div>
    </div>
  )
}
