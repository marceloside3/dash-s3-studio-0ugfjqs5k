import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Plus, Trash2, Copy, Lock, Unlock } from 'lucide-react'
import {
  DESPESA_CATEGORIAS,
  createLancamento,
  deleteLancamento,
  duplicarProximoMes,
  dreLogout,
  fecharMes,
  formatBRL,
  getDreSession,
  listLancamentos,
  listMesesFechados,
  mesAtual,
  mesLabel,
  reabrirMes,
  type DreLancamento,
  type DrePapel,
} from '@/services/dre'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import MonthSelect from '@/components/dre/MonthSelect'
import { useToast } from '@/hooks/use-toast'

const CATEGORIAS_RECEITA = ['Contratos mensais', 'Projetos avulsos', 'Outros']

export default function DreLancamentos() {
  const session = getDreSession()
  const papel: DrePapel = session?.papel ?? 'financeiro'
  const podeReceber = papel === 'admin' || papel === 'socio'
  const { toast } = useToast()

  const [mes, setMes] = useState(mesAtual())
  const [itens, setItens] = useState<DreLancamento[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  const [form, setForm] = useState({
    tipo: 'despesa' as 'receita' | 'despesa',
    categoria: 'Folha',
    descricao: '',
    valor: '',
    natureza: 'recorrente' as 'recorrente' | 'variavel',
    competencia: mesAtual(),
  })

  const [fechados, setFechados] = useState<string[]>([])

  const load = async () => {
    setLoading(true)
    try {
      const [its, fech] = await Promise.all([listLancamentos(mes), listMesesFechados()])
      setItens(its)
      setFechados(fech.map((f) => f.mes))
    } catch {
      toast({ title: 'Erro ao carregar lançamentos', variant: 'destructive' })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mes])

  const mesFechado = fechados.includes(mes)
  const competenciaFechada = fechados.includes(form.competencia)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const competencia = form.competencia || mes
    if (fechados.includes(competencia)) {
      toast({
        title: 'Mês da competência está fechado — reabra para lançar',
        variant: 'destructive',
      })
      return
    }
    const valorNum = Number(form.valor.replace(/\./g, '').replace(',', '.'))
    if (!form.descricao || !valorNum || valorNum <= 0) {
      toast({ title: 'Preencha descrição e valor', variant: 'destructive' })
      return
    }
    if (form.tipo === 'receita' && !podeReceber) {
      toast({ title: 'Financeiro lança apenas gastos', variant: 'destructive' })
      return
    }
    setSaving(true)
    try {
      await createLancamento({
        tipo: form.tipo,
        categoria: form.categoria,
        descricao: form.descricao,
        valor: valorNum,
        mes: competencia,
        natureza: form.natureza,
      })
      // Ao salvar, a listagem passa a mostrar o mês da competência escolhida,
      // para o lançamento aparecer imediatamente onde foi atribuído.
      setForm({ ...form, descricao: '', valor: '', competencia })
      if (competencia !== mes) {
        setMes(competencia)
      } else {
        await load()
      }
      toast({ title: 'Lançamento registrado' })
    } catch {
      toast({ title: 'Erro ao lançar', variant: 'destructive' })
    } finally {
      setSaving(false)
    }
  }

  async function handleDuplicar(item: DreLancamento) {
    try {
      await duplicarProximoMes(item)
      toast({ title: 'Duplicado para o próximo mês' })
      await load()
    } catch {
      toast({ title: 'Erro ao duplicar', variant: 'destructive' })
    }
  }

  // Registros antigos podem chegar sem categoria/natureza — nunca renderizar undefined.
  const safeItem = (item: DreLancamento): DreLancamento => ({
    ...item,
    categoria: item?.categoria || '—',
    descricao: item?.descricao || '—',
    natureza: item?.natureza || 'recorrente',
    valor: Number(item?.valor) || 0,
  })

  async function handleDelete(id: string) {
    try {
      await deleteLancamento(id)
      await load()
    } catch {
      toast({ title: 'Erro ao excluir', variant: 'destructive' })
    }
  }

  const resumo = useMemo(() => {
    const receitas = itens
      .filter((i) => i?.tipo === 'receita')
      .reduce((s, i) => s + (Number(i.valor) || 0), 0)
    const despesas = itens
      .filter((i) => i?.tipo === 'despesa')
      .reduce((s, i) => s + (Number(i.valor) || 0), 0)
    return { receitas, despesas, resultado: receitas - despesas }
  }, [itens])

  const porCategoria = useMemo(() => {
    const m = new Map<string, number>()
    for (const i of itens.filter((x) => x?.tipo === 'despesa')) {
      const cat = i.categoria || 'Sem categoria'
      m.set(cat, (m.get(cat) || 0) + (Number(i.valor) || 0))
    }
    return Array.from(m.entries()).sort((a, b) => b[1] - a[1])
  }, [itens])

  if (loading && itens.length === 0 && !saving) {
    return <div className="min-h-dvh bg-[#f7ebef] p-6 text-sm text-[#5a5a5a]">Carregando…</div>
  }

  return (
    <div className="min-h-dvh bg-[#f7ebef] p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" asChild aria-label="Voltar">
              <Link to="/dre">
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              </Link>
            </Button>
            <div>
              <h1 className="text-2xl font-bold text-[#2a2a2a]">Lançamentos — {mesLabel(mes)}</h1>
              <p className="text-sm text-[#5a5a5a]">
                {papel === 'financeiro'
                  ? 'Registro de gastos do mês (somente despesas).'
                  : 'Gastos e recebíveis do mês — tudo manual.'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <MonthSelect
              value={mes}
              onChange={(v) => setMes(v)}
              className="w-44 bg-white"
              ariaLabel="Mês de referência"
            />
            {mesFechado ? (
              <Button
                variant="outline"
                onClick={async () => {
                  const rec = (await listMesesFechados()).find((f) => f.mes === mes)
                  if (rec) {
                    await reabrirMes(rec.id)
                    await load()
                    toast({ title: 'Mês reaberto' })
                  }
                }}
                className="border-[#ea3d83] text-[#ea3d83]"
              >
                <Unlock className="w-4 h-4 mr-1" aria-hidden="true" /> Reabrir
              </Button>
            ) : (
              <Button
                onClick={async () => {
                  try {
                    await fecharMes(mes)
                    await load()
                    toast({ title: 'Mês fechado' })
                  } catch {
                    toast({ title: 'Erro ao fechar mês', variant: 'destructive' })
                  }
                }}
                className="bg-[#ea3d83] hover:bg-[#d5306f] text-white"
              >
                <Lock className="w-4 h-4 mr-1" aria-hidden="true" /> Fechar mês
              </Button>
            )}
          </div>
        </div>

        {/* Formulário */}
        <Card className="border-none shadow-lg shadow-rose-200/50 bg-white">
          <CardHeader>
            <CardTitle className="text-base font-bold text-[#2a2a2a]">
              Novo lançamento{' '}
              {competenciaFechada && <Badge variant="secondary">competência fechada</Badge>}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="grid md:grid-cols-6 gap-4 items-end">
              <div className="space-y-2">
                <Label htmlFor="tipo">Tipo</Label>
                <Select
                  value={form.tipo}
                  onValueChange={(v) =>
                    setForm({
                      ...form,
                      tipo: v as 'receita' | 'despesa',
                      categoria: v === 'receita' ? 'Contratos mensais' : 'Folha',
                    })
                  }
                  disabled={papel === 'financeiro'}
                >
                  <SelectTrigger id="tipo" className="bg-white">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {podeReceber && <SelectItem value="receita">Receita</SelectItem>}
                    <SelectItem value="despesa">Despesa</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="categoria">Categoria</Label>
                <Select
                  value={form.categoria}
                  onValueChange={(v) => setForm({ ...form, categoria: v })}
                >
                  <SelectTrigger id="categoria" className="bg-white">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(form.tipo === 'receita' ? CATEGORIAS_RECEITA : [...DESPESA_CATEGORIAS]).map(
                      (c) => (
                        <SelectItem key={c} value={c}>
                          {c}
                        </SelectItem>
                      ),
                    )}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="descricao">Descrição</Label>
                <Input
                  id="descricao"
                  value={form.descricao}
                  onChange={(e) => setForm({ ...form, descricao: e.target.value })}
                  placeholder="Ex.: Contrato Aerooh"
                  className="bg-white"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="competencia">Competência (mês)</Label>
                <MonthSelect
                  id="competencia"
                  value={form.competencia}
                  onChange={(v) => setForm({ ...form, competencia: v })}
                  className="bg-white"
                  ariaLabel="Competência do lançamento"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="valor">Valor (R$)</Label>
                <Input
                  id="valor"
                  inputMode="decimal"
                  value={form.valor}
                  onChange={(e) => setForm({ ...form, valor: e.target.value })}
                  placeholder="0,00"
                  className="bg-white"
                />
              </div>
              <div className="flex items-end gap-2">
                <div className="space-y-2 flex-1">
                  <Label htmlFor="natureza">Natureza</Label>
                  <Select
                    value={form.natureza}
                    onValueChange={(v) =>
                      setForm({ ...form, natureza: v as 'recorrente' | 'variavel' })
                    }
                  >
                    <SelectTrigger id="natureza" className="bg-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="recorrente">Recorrente</SelectItem>
                      <SelectItem value="variavel">Variável</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <Button
                  type="submit"
                  disabled={saving || competenciaFechada}
                  className="bg-[#ea3d83] hover:bg-[#d5306f] text-white"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {/* Resumo */}
        <div className="grid md:grid-cols-3 gap-4">
          <Card className="border-none shadow-lg shadow-rose-200/50 bg-white">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-[#5a5a5a]">Receitas do mês</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold text-emerald-600">{formatBRL(resumo.receitas)}</p>
            </CardContent>
          </Card>
          <Card className="border-none shadow-lg shadow-rose-200/50 bg-white">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-[#5a5a5a]">Despesas do mês</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold text-rose-600">{formatBRL(resumo.despesas)}</p>
            </CardContent>
          </Card>
          <Card className="border-none shadow-lg shadow-rose-200/50 bg-white">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-[#5a5a5a]">Resultado</CardTitle>
            </CardHeader>
            <CardContent>
              <p
                className={`text-2xl font-bold ${
                  resumo.resultado >= 0 ? 'text-emerald-600' : 'text-rose-600'
                }`}
              >
                {formatBRL(resumo.resultado)}
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Por categoria */}
        {porCategoria.length > 0 && (
          <Card className="border-none shadow-lg shadow-rose-200/50 bg-white">
            <CardHeader>
              <CardTitle className="text-base font-bold text-[#2a2a2a]">
                Despesas por categoria
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {porCategoria.map(([cat, val]) => (
                <div key={cat} className="flex items-center justify-between text-sm">
                  <span className="text-[#2a2a2a]">{cat}</span>
                  <span className="font-medium text-[#5a5a5a]">{formatBRL(val)}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {/* Tabela */}
        <Card className="border-none shadow-lg shadow-rose-200/50 bg-white">
          <CardHeader>
            <CardTitle className="text-base font-bold text-[#2a2a2a]">
              Lançamentos de {mesLabel(mes)}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Categoria</TableHead>
                  <TableHead>Descrição</TableHead>
                  <TableHead>Natureza</TableHead>
                  <TableHead className="text-right">Valor</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {itens.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center text-sm text-[#5a5a5a] py-8">
                      Nenhum lançamento neste mês.
                    </TableCell>
                  </TableRow>
                )}
                {itens
                  .filter((i) => i?.id)
                  .map((raw) => {
                    const item = safeItem(raw)
                    return (
                      <TableRow key={item.id}>
                        <TableCell>
                          <Badge
                            variant="secondary"
                            className={
                              item.tipo === 'receita'
                                ? 'bg-emerald-100 text-emerald-700'
                                : 'bg-rose-100 text-rose-700'
                            }
                          >
                            {item.tipo === 'receita' ? 'Receita' : 'Despesa'}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-sm">{item.categoria}</TableCell>
                        <TableCell className="text-sm">{item.descricao}</TableCell>
                        <TableCell className="text-sm capitalize">{item.natureza}</TableCell>
                        <TableCell className="text-sm text-right font-medium">
                          {formatBRL(item.valor)}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleDuplicar(item)}
                              aria-label={`Duplicar ${item.descricao} para o próximo mês`}
                              title="Duplicar para o próximo mês"
                            >
                              <Copy className="w-4 h-4" aria-hidden="true" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleDelete(item.id)}
                              aria-label={`Excluir ${item.descricao}`}
                            >
                              <Trash2 className="w-4 h-4 text-destructive" aria-hidden="true" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    )
                  })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <div className="flex justify-end">
          <Button
            variant="ghost"
            size="sm"
            onClick={dreLogout}
            className="text-[#5a5a5a]"
            aria-label="Sair do DRE"
          >
            Sair do DRE
          </Button>
        </div>
      </div>
    </div>
  )
}
