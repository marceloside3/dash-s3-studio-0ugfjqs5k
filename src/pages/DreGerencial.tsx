import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, BookOpen, LayoutDashboard, LogOut, Users, UsersRound } from 'lucide-react'
import {
  DESPESA_CATEGORIAS,
  dreLogout,
  formatBRL,
  getDreSession,
  listLancamentos,
  listMesesFechados,
  type DreLancamento,
  type DrePapel,
} from '@/services/dre'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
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

export default function DreGerencial() {
  const session = getDreSession()
  const navigate = useNavigate()
  const papel: DrePapel = session?.papel ?? 'financeiro'
  const podeVerTudo = papel === 'admin' || papel === 'socio'

  const [ano, setAno] = useState(new Date().getFullYear())
  const [itens, setItens] = useState<DreLancamento[]>([])
  const [fechados, setFechados] = useState<string[]>([])
  const [loading, setLoading] = useState(true)

  const [erro, setErro] = useState('')

  useEffect(() => {
    let alive = true
    setLoading(true)
    Promise.all([listLancamentos(), listMesesFechados()])
      .then(([its, fech]) => {
        if (!alive) return
        setItens(its)
        setFechados(fech.map((f) => f.mes))
        setErro('')
      })
      .catch(() => {
        // Falha de rede/sessão expirada não pode derrubar a página —
        // mostra mensagem e a visão anual segue com zeros.
        if (alive) setErro('Não foi possível carregar os lançamentos. Recarregue a página.')
      })
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [])

  const anoStr = String(ano)

  const porMes = useMemo(() => {
    const map = new Map<string, { receita: number; despesa: number }>()
    for (const i of itens) {
      // Registros antigos/quebrados podem chegar sem mes — não podem derrubar a página.
      if (!i?.mes || typeof i.mes !== 'string' || !i.mes.startsWith(anoStr)) continue
      const cur = map.get(i.mes) || { receita: 0, despesa: 0 }
      if (i.tipo === 'receita') cur.receita += i.valor
      else cur.despesa += i.valor
      map.set(i.mes, cur)
    }
    return map
  }, [itens, anoStr])

  const anual = useMemo(
    () =>
      MESES_ABREV.map((label, idx) => {
        const mesKey = `${anoStr}-${String(idx + 1).padStart(2, '0')}`
        const d = porMes.get(mesKey) || { receita: 0, despesa: 0 }
        return {
          mes: mesKey,
          label,
          receita: d.receita,
          despesa: d.despesa,
          resultado: d.receita - d.despesa,
          fechado: fechados.includes(mesKey),
        }
      }),
    [porMes, fechados, anoStr],
  )

  const totaisAno = useMemo(
    () =>
      anual.reduce(
        (acc, m) => ({
          receita: acc.receita + m.receita,
          despesa: acc.despesa + m.despesa,
          resultado: acc.resultado + m.resultado,
        }),
        { receita: 0, despesa: 0, resultado: 0 },
      ),
    [anual],
  )

  const despesasAnoPorCategoria = useMemo(() => {
    const map = new Map<string, number>()
    for (const i of itens) {
      if (i.tipo !== 'despesa' || !i?.mes || !i.mes.startsWith(anoStr)) continue
      const cat = i.categoria || 'Sem categoria'
      map.set(cat, (map.get(cat) || 0) + (Number(i.valor) || 0))
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1])
  }, [itens, anoStr])

  const margem = totaisAno.receita > 0 ? (totaisAno.resultado / totaisAno.receita) * 100 : 0

  if (loading) {
    return <div className="min-h-dvh bg-[#f7ebef] p-6 text-sm text-[#5a5a5a]">Carregando…</div>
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
              <h1 className="text-2xl font-bold text-[#2a2a2a]">DRE Gerencial {ano}</h1>
              <p className="text-sm text-[#5a5a5a]">
                100% manual — nada é sincronizado com o Google Sheets.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="secondary" className="capitalize bg-white/80">
              {session?.nome ?? 'Financeiro'} · {papel}
            </Badge>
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

        {/* Cards de total */}
        <div className="grid md:grid-cols-4 gap-4">
          <Card className="border-none shadow-lg shadow-rose-200/50 bg-white">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-[#5a5a5a]">Receita do ano</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold text-emerald-600">{formatBRL(totaisAno.receita)}</p>
            </CardContent>
          </Card>
          <Card className="border-none shadow-lg shadow-rose-200/50 bg-white">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-[#5a5a5a]">Despesa do ano</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold text-rose-600">{formatBRL(totaisAno.despesa)}</p>
            </CardContent>
          </Card>
          <Card className="border-none shadow-lg shadow-rose-200/50 bg-white">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-[#5a5a5a]">Resultado do ano</CardTitle>
            </CardHeader>
            <CardContent>
              <p
                className={`text-2xl font-bold ${
                  totaisAno.resultado >= 0 ? 'text-emerald-600' : 'text-rose-600'
                }`}
              >
                {formatBRL(totaisAno.resultado)}
              </p>
            </CardContent>
          </Card>
          <Card className="border-none shadow-lg shadow-rose-200/50 bg-white">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-[#5a5a5a]">Margem do ano</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold text-[#2a2a2a]">{margem.toFixed(1)}%</p>
            </CardContent>
          </Card>
        </div>

        {/* Visão anual — 12 meses lado a lado */}
        <Card className="border-none shadow-lg shadow-rose-200/50 bg-white">
          <CardHeader>
            <CardTitle className="text-base font-bold text-[#2a2a2a]">
              Visão anual — 12 meses
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Mês</TableHead>
                  <TableHead className="text-right">Receita</TableHead>
                  <TableHead className="text-right">Despesa</TableHead>
                  <TableHead className="text-right">Resultado</TableHead>
                  <TableHead>Situação</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {anual.map((m) => (
                  <TableRow key={m.mes}>
                    <TableCell className="text-sm font-medium">{m.label}</TableCell>
                    <TableCell className="text-sm text-right">{formatBRL(m.receita)}</TableCell>
                    <TableCell className="text-sm text-right">{formatBRL(m.despesa)}</TableCell>
                    <TableCell
                      className={`text-sm text-right font-medium ${
                        m.resultado >= 0 ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      {formatBRL(m.resultado)}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="secondary"
                        className={
                          m.fechado ? 'bg-slate-100 text-slate-600' : 'bg-amber-100 text-amber-700'
                        }
                      >
                        {m.fechado ? 'Fechado' : 'Aberto'}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
                <TableRow className="bg-[#f7ebef]/60 font-semibold">
                  <TableCell className="text-sm">Total {ano}</TableCell>
                  <TableCell className="text-sm text-right">
                    {formatBRL(totaisAno.receita)}
                  </TableCell>
                  <TableCell className="text-sm text-right">
                    {formatBRL(totaisAno.despesa)}
                  </TableCell>
                  <TableCell className="text-sm text-right">
                    {formatBRL(totaisAno.resultado)}
                  </TableCell>
                  <TableCell />
                </TableRow>
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        {/* Gráficos de evolução */}
        <div className="grid lg:grid-cols-2 gap-4">
          <Card className="border-none shadow-lg shadow-rose-200/50 bg-white">
            <CardHeader>
              <CardTitle className="text-base font-bold text-[#2a2a2a]">
                Evolução mensal (Receita × Despesa)
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-64" role="img" aria-label="Gráfico de receita e despesa por mês">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={anual}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                    <YAxis
                      tick={{ fontSize: 12 }}
                      tickFormatter={(v) => `${Math.round(v / 1000)}k`}
                    />
                    <Tooltip
                      formatter={(v) => formatBRL(Number(v))}
                      labelFormatter={(l) => `Mês: ${l}`}
                    />
                    <Bar dataKey="receita" name="Receita" fill="#10b981" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="despesa" name="Despesa" fill="#ea3d83" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
          <Card className="border-none shadow-lg shadow-rose-200/50 bg-white">
            <CardHeader>
              <CardTitle className="text-base font-bold text-[#2a2a2a]">
                Resultado do mês ao longo do ano
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-64" role="img" aria-label="Gráfico de resultado por mês">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={anual}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                    <YAxis
                      tick={{ fontSize: 12 }}
                      tickFormatter={(v) => `${Math.round(v / 1000)}k`}
                    />
                    <Tooltip formatter={(v) => formatBRL(Number(v))} />
                    <Line
                      type="monotone"
                      dataKey="resultado"
                      name="Resultado"
                      stroke="#ea3d83"
                      strokeWidth={2}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Despesas por categoria no ano */}
        <Card className="border-none shadow-lg shadow-rose-200/50 bg-white">
          <CardHeader>
            <CardTitle className="text-base font-bold text-[#2a2a2a]">
              Despesas do ano por categoria
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {despesasAnoPorCategoria.length === 0 && (
              <p className="text-sm text-[#5a5a5a]">Nenhuma despesa lançada em {ano}.</p>
            )}
            {despesasAnoPorCategoria.map(([cat, val]) => (
              <div key={cat} className="flex items-center justify-between text-sm">
                <span className="text-[#2a2a2a]">{cat}</span>
                <span className="font-medium text-[#5a5a5a]">{formatBRL(val)}</span>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Categorias oficiais — referência */}
        <p className="text-xs text-[#5a5a5a]">
          Categorias de despesa: {DESPESA_CATEGORIAS.join(' · ')}
        </p>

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
