import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, Plus, Trash2, Copy, Lock, Unlock, Pencil, X, CheckCircle2 } from 'lucide-react'
import {
  createLancamento,
  updateLancamento,
  deleteLancamento,
  duplicarProximoMes,
  dreLogout,
  fecharMes,
  formatBRL,
  getDreSession,
  listContas,
  listLancamentos,
  listMesesFechados,
  mesAtual,
  mesLabel,
  reabrirMes,
  type DreConta,
  type DreLancamento,
  type DrePapel,
} from '@/services/dre'
import { STATUS_LABEL, statusClasse, hojeISO, formatDataCurta } from '@/services/caixa'
import { statusEfetivo } from '@/services/dre'
import { MarcarPagoDialog } from '@/components/dre/MarcarPagoDialog'

// Opções do seletor de status no formulário — "Atrasado" é derivado no
// cliente (venceu e sem data de pagamento), não gravado manualmente.
const STATUS_OPCOES = (tipo: TipoLancamento) =>
  tipo === 'entrada'
    ? [
        { value: 'a_receber', label: 'A receber' },
        { value: 'recebido', label: 'Recebido' },
        { value: 'atrasado', label: 'Atrasado' },
      ]
    : [
        { value: 'a_pagar', label: 'A pagar' },
        { value: 'pago', label: 'Pago' },
        { value: 'atrasado', label: 'Atrasado' },
      ]
import {
  CATEGORIAS,
  categoriaDe,
  nomeCategoria,
  tiposAceitos,
  type CategoriaId,
  type TipoLancamento,
} from '@/services/dreCategorias'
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
import { getErrorMessage } from '@/lib/pocketbase/errors'

export default function DreLancamentos() {
  const navigate = useNavigate()
  const session = getDreSession()
  const papel: DrePapel = session?.papel ?? 'financeiro'
  const podeReceber = papel === 'admin' || papel === 'socio'
  const { toast } = useToast()

  // Sessão venceu no meio do uso: volta ao login com aviso, em vez de operar
  // como convidado (listas vazias, create 400 sem detalhe de campo).
  const encerrarSessao = (mensagem: string) => {
    dreLogout()
    toast({ title: mensagem, variant: 'destructive' })
    navigate('/login', { replace: true })
  }

  const [mes, setMes] = useState(mesAtual())
  const [itens, setItens] = useState<DreLancamento[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  // status tipado com o mesmo union de DreLancamentoInput — enviar "atrasado"
  // cru no update é o que o serviço aceita (o hook/serviço resolve).
  type StatusForm = NonNullable<DreLancamento['status']>
  const [form, setForm] = useState({
    tipo: 'saida' as TipoLancamento,
    categoria: 'custo-servicos' as CategoriaId,
    subcategoria: '',
    descricao: '',
    valor: '',
    data: '',
    data_vencimento: '',
    data_pagamento: '',
    status: 'a_pagar' as StatusForm,
    conta: '',
    cliente_fornecedor: '',
    competencia: mesAtual(),
  })
  const [contas, setContas] = useState<DreConta[]>([])

  const [fechados, setFechados] = useState<string[]>([])
  const [editandoId, setEditandoId] = useState<string | null>(null)
  const [pagoItem, setPagoItem] = useState<DreLancamento | null>(null)

  const load = async () => {
    setLoading(true)
    try {
      const [its, fech] = await Promise.all([listLancamentos(mes), listMesesFechados()])
      setItens(its)
      setFechados(fech.map((f) => f.mes))
    } catch (err) {
      if (getErrorMessage(err).includes('expirou')) {
        encerrarSessao('Sessão expirada — entre novamente')
        return
      }
      toast({ title: 'Erro ao carregar lançamentos', variant: 'destructive' })
    } finally {
      setLoading(false)
    }
    try {
      setContas(await listContas())
    } catch {
      setContas([])
    }
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mes])

  const mesFechado = fechados.includes(mes)
  const competenciaFechada = fechados.includes(form.competencia)

  // Subcategorias da categoria escolhida — sempre array (blindagem).
  const subcategoriasForm = useMemo(
    () => categoriaDe(form.categoria)?.subcategorias ?? [],
    [form.categoria],
  )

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
    // Financeiro (Mari) lança apenas SAÍDAS (gastos) — mantém a regra antiga.
    if (form.tipo === 'entrada' && !podeReceber) {
      toast({ title: 'Financeiro lança apenas gastos', variant: 'destructive' })
      return
    }
    const eraEdicao = !!editandoId
    setSaving(true)
    try {
      const input = {
        tipo: form.tipo,
        categoria: form.categoria,
        subcategoria: form.subcategoria || undefined,
        descricao: form.descricao,
        valor: valorNum,
        data: form.data || undefined,
        mes: competencia,
        data_vencimento: form.data_vencimento || undefined,
        data_pagamento: form.data_pagamento || undefined,
        status: form.data_pagamento ? (form.tipo === 'entrada' ? 'recebido' : 'pago') : form.status,
        conta: form.conta || undefined,
        cliente_fornecedor: form.cliente_fornecedor || undefined,
      }
      if (editandoId) {
        // Edição: atualiza o lançamento existente, não cria um novo.
        // Se o item sumiu da listagem (excluído por outro usuário), não cria um novo.
        const aindaExiste = itens.some((i) => i?.id === editandoId)
        if (!aindaExiste) {
          setEditandoId(null)
          toast({
            title: 'Lançamento não existe mais — não foi atualizado',
            variant: 'destructive',
          })
          return
        }
        await updateLancamento(editandoId, input)
      } else {
        await createLancamento(input)
      }
      // Ao salvar, a listagem passa a mostrar o mês da competência escolhida,
      // para o lançamento aparecer imediatamente onde foi atribuído.
      setForm({ ...form, descricao: '', valor: '', competencia })
      setEditandoId(null)
      if (competencia !== mes) {
        setMes(competencia)
      } else {
        await load()
      }
      toast({ title: eraEdicao ? 'Lançamento atualizado' : 'Lançamento registrado' })
    } catch (err) {
      const msg = getErrorMessage(err)
      if (msg.includes('expirou')) {
        encerrarSessao('Sessão expirada — entre novamente')
        return
      }
      toast({
        title: eraEdicao ? 'Erro ao atualizar lançamento' : 'Erro ao lançar',
        description: msg,
        variant: 'destructive',
      })
    } finally {
      setSaving(false)
    }
  }

  function iniciarEdicao(item: DreLancamento) {
    if (!item?.id) return
    // Financeiro (Mari) só edita saídas — não pode abrir receita em edição.
    if (item.tipo === 'entrada' && !podeReceber) {
      toast({ title: 'Financeiro edita apenas gastos', variant: 'destructive' })
      return
    }
    const tipo = item.tipo === 'entrada' ? 'entrada' : 'saida'
    // Registro legado: categoria pode não existir mais ou não aceitar esse tipo
    // (ex. saída em receita-bruta) — resolve para a 1ª categoria válida do tipo.
    const categoriaValida = CATEGORIAS.find(
      (c) => c.id === item.categoria && tiposAceitos(c.id).includes(tipo),
    )
    const categoria =
      categoriaValida?.id ??
      CATEGORIAS.find((c) => tiposAceitos(c.id).includes(tipo))?.id ??
      'despesas-administrativas'
    setEditandoId(item.id)
    setForm({
      tipo,
      categoria,
      descricao: typeof item.descricao === 'string' ? item.descricao : '',
      valor:
        Number.isFinite(Number(item.valor)) && Number(item.valor) > 0
          ? String(item.valor).replace('.', ',')
          : '',
      data: typeof item.data === 'string' ? item.data : '',
      data_vencimento: typeof item.data_vencimento === 'string' ? item.data_vencimento : '',
      data_pagamento: typeof item.data_pagamento === 'string' ? item.data_pagamento : '',
      status:
        typeof item.status === 'string' && item.status
          ? item.status
          : item.tipo === 'entrada'
            ? 'a_receber'
            : 'a_pagar',
      conta: typeof item.conta === 'string' ? item.conta : '',
      cliente_fornecedor:
        typeof item.cliente_fornecedor === 'string' ? item.cliente_fornecedor : '',
      subcategoria:
        typeof item.subcategoria === 'string' &&
        categoriaDe(categoria)?.subcategorias?.includes(item.subcategoria)
          ? item.subcategoria
          : '',
      competencia: item.mes || mes,
    })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function cancelarEdicao() {
    setEditandoId(null)
    setForm({
      tipo: 'saida',
      categoria: 'custo-servicos',
      subcategoria: '',
      descricao: '',
      valor: '',
      data: '',
      data_vencimento: '',
      data_pagamento: '',
      status: 'a_pagar',
      conta: '',
      cliente_fornecedor: '',
      competencia: mesAtual(),
    })
  }

  // Salva a data de pagamento (do diálogo) no lançamento em edição — se não
  // houver um em edição, cria um update direto no item escolhido.
  async function handlePagoRegistrado() {
    await load()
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
      .filter((i) => i?.tipo === 'entrada')
      .reduce((s, i) => s + (Number(i?.valor) || 0), 0)
    const despesas = itens
      .filter((i) => i?.tipo === 'saida')
      .reduce((s, i) => s + (Number(i?.valor) || 0), 0)
    return { receitas, despesas, resultado: receitas - despesas }
  }, [itens])

  const porCategoria = useMemo(() => {
    const m = new Map<string, number>()
    for (const i of itens) {
      if (i?.tipo !== 'saida') continue
      const cat = nomeCategoria(i?.categoria)
      m.set(cat, (m.get(cat) || 0) + (Number(i?.valor) || 0))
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
                  ? 'Registro de gastos do mês (somente saídas).'
                  : 'Entradas e saídas do mês — tudo manual.'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <MonthSelect
              value={mes}
              onChange={(v) => setMes(v)}
              className="w-44 bg-white"
              ariaLabel="Mês de referência"
              extraValue={mes || undefined}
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
              {editandoId ? 'Editar lançamento' : 'Novo lançamento'}{' '}
              {competenciaFechada && <Badge variant="secondary">competência fechada</Badge>}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="grid md:grid-cols-6 gap-4 items-end">
              <div className="space-y-2">
                <Label htmlFor="tipo">Tipo</Label>
                <Select
                  value={form.tipo}
                  onValueChange={(v) => {
                    const tipo = v as TipoLancamento
                    // Ao trocar o tipo, a categoria atual pode não aceitar esse
                    // fluxo (ex.: saída em receita-bruta) — reseta para a 1ª válida.
                    const primeira = CATEGORIAS.find((c) => tiposAceitos(c.id).includes(tipo))
                    setForm({
                      ...form,
                      tipo,
                      categoria: primeira?.id ?? 'despesas-administrativas',
                      subcategoria: '',
                    })
                  }}
                  disabled={papel === 'financeiro'}
                >
                  <SelectTrigger id="tipo" className="bg-white">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {podeReceber && <SelectItem value="entrada">Entrada</SelectItem>}
                    <SelectItem value="saida">Saída</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="categoria">Categoria</Label>
                <Select
                  value={form.categoria}
                  onValueChange={(v) =>
                    setForm({ ...form, categoria: v as CategoriaId, subcategoria: '' })
                  }
                >
                  <SelectTrigger id="categoria" className="bg-white">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CATEGORIAS.filter((c) => tiposAceitos(c.id).includes(form.tipo)).map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.nome}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {categoriaDe(form.categoria)?.dica && (
                  <p className="text-xs text-[#8a8a8a]">{categoriaDe(form.categoria)?.dica}</p>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="subcategoria">Subcategoria (opcional)</Label>
                <Select
                  value={form.subcategoria}
                  onValueChange={(v) => setForm({ ...form, subcategoria: v === '__none' ? '' : v })}
                >
                  <SelectTrigger id="subcategoria" className="bg-white">
                    <SelectValue placeholder="Nenhuma" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none">Nenhuma</SelectItem>
                    {subcategoriasForm.map((s) => (
                      <SelectItem key={s} value={s}>
                        {s}
                      </SelectItem>
                    ))}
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
                  extraValue={form.competencia || undefined}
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
              <div className="space-y-2">
                <Label htmlFor="data">Data</Label>
                <Input
                  id="data"
                  type="date"
                  value={form.data}
                  onChange={(e) => setForm({ ...form, data: e.target.value })}
                  className="bg-white"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="data_vencimento">Vencimento (opcional)</Label>
                <Input
                  id="data_vencimento"
                  type="date"
                  value={form.data_vencimento}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      data_vencimento: e.target.value,
                      // Vencimento passou e não há pagamento → status vira "atrasado".
                      status:
                        e.target.value && e.target.value < hojeISO() && !form.data_pagamento
                          ? 'atrasado'
                          : form.status === 'atrasado'
                            ? form.tipo === 'entrada'
                              ? 'a_receber'
                              : 'a_pagar'
                            : form.status,
                    })
                  }
                  className="bg-white"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="data_pagamento">Data de pagamento (opcional)</Label>
                <Input
                  id="data_pagamento"
                  type="date"
                  value={form.data_pagamento}
                  onChange={(e) => setForm({ ...form, data_pagamento: e.target.value })}
                  className="bg-white"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="status">Status</Label>
                <Select
                  value={form.status}
                  onValueChange={(v) => setForm({ ...form, status: v as StatusForm })}
                >
                  <SelectTrigger id="status" className="bg-white">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {STATUS_OPCOES(form.tipo).map((o) => (
                      <SelectItem key={o.value} value={o.value}>
                        {o.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="conta">Conta bancária (opcional)</Label>
                <Select
                  value={form.conta}
                  onValueChange={(v) => setForm({ ...form, conta: v === '__none' ? '' : v })}
                >
                  <SelectTrigger id="conta" className="bg-white">
                    <SelectValue placeholder="Nenhuma" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none">Nenhuma</SelectItem>
                    {contas.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.nome}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="cliente_fornecedor">Cliente / fornecedor (opcional)</Label>
                <Input
                  id="cliente_fornecedor"
                  value={form.cliente_fornecedor}
                  onChange={(e) => setForm({ ...form, cliente_fornecedor: e.target.value })}
                  placeholder="Ex.: Aerooh, Nubank"
                  className="bg-white"
                />
              </div>
              <div className="flex items-end gap-2">
                <Button
                  type="submit"
                  disabled={saving || competenciaFechada}
                  className="bg-[#ea3d83] hover:bg-[#d5306f] text-white w-full"
                >
                  {editandoId ? (
                    <>
                      <Pencil className="w-4 h-4" aria-hidden="true" /> Salvar alterações
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4" aria-hidden="true" /> Lançar
                    </>
                  )}
                </Button>
                {editandoId && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={cancelarEdicao}
                    disabled={saving}
                    className="border-[#ea3d83] text-[#ea3d83]"
                  >
                    <X className="w-4 h-4 mr-1" aria-hidden="true" /> Cancelar
                  </Button>
                )}
              </div>
            </form>
          </CardContent>
        </Card>

        {/* Resumo */}
        <div className="grid md:grid-cols-3 gap-4">
          <Card className="border-none shadow-lg shadow-rose-200/50 bg-white">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-[#5a5a5a]">Entradas do mês</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold text-emerald-600">{formatBRL(resumo.receitas)}</p>
            </CardContent>
          </Card>
          <Card className="border-none shadow-lg shadow-rose-200/50 bg-white">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-[#5a5a5a]">Saídas do mês</CardTitle>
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
                Saídas por categoria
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
                  <TableHead className="text-right">Valor</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {itens.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-sm text-[#5a5a5a] py-8">
                      Nenhum lançamento neste mês.
                    </TableCell>
                  </TableRow>
                )}
                {itens.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell>
                      <Badge
                        variant="secondary"
                        className={
                          item.tipo === 'entrada'
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-rose-100 text-rose-700'
                        }
                      >
                        {item.tipo === 'entrada' ? 'Entrada' : 'Saída'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-sm">
                      {nomeCategoria(item.categoria)}
                      {item.subcategoria ? ` — ${item.subcategoria}` : ''}
                    </TableCell>
                    <TableCell className="text-sm">{item.descricao || '—'}</TableCell>
                    <TableCell className="text-sm text-right font-medium">
                      {formatBRL(item.valor)}
                    </TableCell>
                    <TableCell className="text-sm">
                      <Badge variant="secondary" className={statusClasse(statusEfetivo(item))}>
                        {STATUS_LABEL[statusEfetivo(item)] ?? '—'}
                      </Badge>
                      {item.data_vencimento && (
                        <span className="block text-xs text-[#8a8a8a]">
                          venc. {formatDataCurta(item.data_vencimento)}
                        </span>
                      )}
                      {item.data_pagamento && (
                        <span className="block text-xs text-[#8a8a8a]">
                          pg. {formatDataCurta(item.data_pagamento)}
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setPagoItem(item)}
                          aria-label={`Marcar como pago ${item.descricao || 'lançamento'}`}
                          title="Marcar como pago"
                        >
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => iniciarEdicao(item)}
                          aria-label={`Editar ${item.descricao || 'lançamento'}`}
                          title="Editar lançamento"
                        >
                          <Pencil className="w-4 h-4" aria-hidden="true" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDuplicar(item)}
                          aria-label={`Duplicar ${item.descricao || 'lançamento'} para o próximo mês`}
                          title="Duplicar para o próximo mês"
                        >
                          <Copy className="w-4 h-4" aria-hidden="true" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDelete(item.id)}
                          aria-label={`Excluir ${item.descricao || 'lançamento'}`}
                        >
                          <Trash2 className="w-4 h-4 text-destructive" aria-hidden="true" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <MarcarPagoDialog
          item={pagoItem}
          onOpenChange={(o) => !o && setPagoItem(null)}
          onDone={handlePagoRegistrado}
        />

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
