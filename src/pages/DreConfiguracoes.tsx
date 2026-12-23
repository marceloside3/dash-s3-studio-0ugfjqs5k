import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { ArrowLeft, Percent, Wallet } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import MonthSelect from '@/components/dre/MonthSelect'
import {
  ALIQUOTA_SIMPLES_PADRAO,
  excluirConta,
  formatBRL,
  getAliquota,
  getDreSession,
  listContas,
  mesAtual,
  mesLabel,
  salvarAliquota,
  salvarConta,
  type DreConta,
} from '@/services/dre'
import { formatData } from '@/services/caixa'
import { getErrorMessage } from '@/lib/pocketbase/errors'

/**
 * Configurações do DRE: alíquota efetiva do Simples Nacional por competência
 * (padrão 16,33% quando o mês não tem valor salvo) e contas bancárias
 * (adicionar, editar e remover). Escrita exige papel admin/sócio — o
 * financeiro vê somente leitura.
 */
const DreConfiguracoes = () => {
  const session = getDreSession()
  const podeEditar = session?.papel === 'admin' || session?.papel === 'socio'

  // ----- Alíquota -----
  const [mes, setMes] = useState(mesAtual())
  const [aliquotaSalva, setAliquotaSalva] = useState<number | null>(null)
  const [aliquotaInput, setAliquotaInput] = useState('')
  const [carregandoConf, setCarregandoConf] = useState(true)
  const [salvandoConf, setSalvandoConf] = useState(false)

  // ----- Contas -----
  const [contas, setContas] = useState<DreConta[]>([])
  const [carregandoContas, setCarregandoContas] = useState(true)
  const [editandoId, setEditandoId] = useState<string | null>(null) // null = nova
  const [formConta, setFormConta] = useState({ nome: '', saldo: '', data: '' })
  const [salvandoConta, setSalvandoConta] = useState(false)
  const [formAberto, setFormAberto] = useState(false)

  const carregarContas = useCallback(async () => {
    setCarregandoContas(true)
    try {
      setContas(await listContas())
    } catch (err) {
      toast.error(getErrorMessage(err) || 'Erro ao carregar as contas')
    } finally {
      setCarregandoContas(false)
    }
  }, [])

  useEffect(() => {
    let alive = true
    setCarregandoConf(true)
    getAliquota(mes)
      .then((cfg) => {
        if (!alive) return
        const val = Number(cfg?.aliquota_simples ?? ALIQUOTA_SIMPLES_PADRAO)
        setAliquotaSalva(val)
        setAliquotaInput(String(val).replace('.', ','))
      })
      .catch((err) => {
        if (!alive) return
        setAliquotaSalva(null)
        toast.error(getErrorMessage(err) || 'Erro ao carregar a alíquota do mês')
      })
      .finally(() => {
        if (alive) setCarregandoConf(false)
      })
    return () => {
      alive = false
    }
  }, [mes])

  useEffect(() => {
    carregarContas()
  }, [carregarContas])

  const salvou = aliquotaSalva !== null
  const aliquotaDigitada = Number(aliquotaInput.replace(',', '.'))
  const aliquotaMudou =
    salvou && Number.isFinite(aliquotaDigitada) && aliquotaDigitada !== aliquotaSalva

  const salvarAliquotaMes = async () => {
    const val = Number(aliquotaInput.replace(',', '.'))
    if (!Number.isFinite(val) || val < 0 || val > 100) {
      toast.error('Informe uma alíquota válida (0 a 100).')
      return
    }
    setSalvandoConf(true)
    try {
      const cfg = await salvarAliquota(mes, val, session?.nome ?? '')
      setAliquotaSalva(Number(cfg?.aliquota_simples ?? val))
      setAliquotaInput(String(Number(cfg?.aliquota_simples ?? val)).replace('.', ','))
      toast.success(`Alíquota de ${mesLabel(mes)} salva: ${String(val).replace('.', ',')}%`)
    } catch (err) {
      toast.error(getErrorMessage(err) || 'Erro ao salvar a alíquota')
    } finally {
      setSalvandoConf(false)
    }
  }

  const abrirNovaConta = () => {
    setEditandoId(null)
    setFormConta({ nome: '', saldo: '', data: '' })
    setFormAberto(true)
  }

  const abrirEditarConta = (c: DreConta) => {
    setEditandoId(c.id)
    setFormConta({
      nome: c.nome,
      saldo: String(c.saldo_inicial ?? 0).replace('.', ','),
      data: c.data_saldo_inicial || '',
    })
    setFormAberto(true)
  }

  const salvarFormConta = async () => {
    const nome = formConta.nome.trim()
    if (!nome) {
      toast.error('Informe o nome da conta.')
      return
    }
    const saldo = formConta.saldo.trim() === '' ? 0 : Number(formConta.saldo.replace(',', '.'))
    if (!Number.isFinite(saldo)) {
      toast.error('Saldo inicial inválido.')
      return
    }
    const data = formConta.data.trim()
    if (data && !/^\d{4}-\d{2}-\d{2}$/.test(data)) {
      toast.error('Data do saldo inicial inválida.')
      return
    }
    setSalvandoConta(true)
    try {
      await salvarConta({
        id: editandoId ?? undefined,
        nome,
        saldo_inicial: saldo,
        data_saldo_inicial: data,
        ativa: true,
      })
      toast.success(editandoId ? 'Conta atualizada.' : 'Conta adicionada.')
      setFormAberto(false)
      setEditandoId(null)
      setFormConta({ nome: '', saldo: '', data: '' })
      await carregarContas()
    } catch (err) {
      toast.error(getErrorMessage(err) || 'Erro ao salvar a conta')
    } finally {
      setSalvandoConta(false)
    }
  }

  const removerConta = async (c: DreConta) => {
    try {
      const res = (await excluirConta(c.id)) as unknown as { desativada?: boolean } | undefined
      if (res?.desativada) {
        toast.info(
          `"${c.nome}" tem lançamentos vinculados — foi desativada para preservar o histórico.`,
        )
      } else {
        toast.success(`Conta "${c.nome}" removida.`)
      }
      await carregarContas()
    } catch (err) {
      toast.error(getErrorMessage(err) || 'Erro ao remover a conta')
    }
  }

  return (
    <div className="min-h-dvh bg-[#f7ebef] p-6">
      <div className="max-w-4xl mx-auto space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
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
              <h1 className="truncate text-2xl font-bold text-[#2a2a2a]">Configurações</h1>
            </div>
          </div>
          {!podeEditar && (
            <span className="text-xs text-[#8a8a8a]">
              Somente leitura — edição exige papel admin ou sócio.
            </span>
          )}
        </header>

        {/* Alíquota do Simples por competência */}
        <Card className="border-none shadow-lg shadow-rose-200/50 bg-white">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base font-bold text-[#2a2a2a]">
              <Percent className="h-4 w-4 text-[#ea3d83]" aria-hidden="true" />
              Alíquota do Simples Nacional
            </CardTitle>
            <CardDescription>
              Alíquota efetiva aplicada automaticamente nas deduções da receita de cada competência.
              Sem valor salvo, usa o padrão de 16,33%.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {carregandoConf ? (
              <Skeleton className="h-16 w-full bg-rose-100/60" />
            ) : (
              <form
                className="flex flex-wrap items-end gap-3"
                onSubmit={(e) => {
                  e.preventDefault()
                  void salvarAliquotaMes()
                }}
              >
                <div className="space-y-1.5">
                  <Label htmlFor="conf-mes">Competência</Label>
                  <MonthSelect
                    id="conf-mes"
                    value={mes}
                    onChange={setMes}
                    className="w-44 bg-white"
                    ariaLabel="Mês de competência da alíquota"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="conf-aliquota">Alíquota efetiva (%)</Label>
                  <Input
                    id="conf-aliquota"
                    inputMode="decimal"
                    className="w-32"
                    value={aliquotaInput}
                    onChange={(e) => setAliquotaInput(e.target.value)}
                    placeholder="16,33"
                    autoComplete="off"
                    disabled={!podeEditar}
                  />
                </div>
                <Button
                  type="submit"
                  className="bg-[#ea3d83] hover:bg-[#d5306f] text-white"
                  disabled={!podeEditar || salvandoConf || !aliquotaMudou}
                >
                  {salvandoConf ? 'Salvando…' : 'Salvar alíquota'}
                </Button>
                <p className="text-xs text-[#8a8a8a] w-full">
                  {salvou
                    ? `Salvo para ${mesLabel(mes)}: ${String(aliquotaSalva ?? 0).replace('.', ',')}%.`
                    : 'Sem valor salvo para este mês — o DRE usa o padrão de 16,33%.'}
                </p>
              </form>
            )}
          </CardContent>
        </Card>

        {/* Contas bancárias */}
        <Card className="border-none shadow-lg shadow-rose-200/50 bg-white">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle className="flex items-center gap-2 text-base font-bold text-[#2a2a2a]">
                <Wallet className="h-4 w-4 text-[#ea3d83]" aria-hidden="true" />
                Contas bancárias
              </CardTitle>
              <CardDescription>
                Contas usadas nos lançamentos e no saldo do Fluxo de Caixa (inclui a Stone).
              </CardDescription>
            </div>
            {podeEditar && !formAberto && (
              <Button
                onClick={abrirNovaConta}
                className="bg-[#ea3d83] hover:bg-[#d5306f] text-white"
              >
                Adicionar conta
              </Button>
            )}
          </CardHeader>
          <CardContent className="space-y-4">
            {formAberto && (
              <form
                className="rounded-lg border p-4 space-y-3"
                onSubmit={(e) => {
                  e.preventDefault()
                  void salvarFormConta()
                }}
              >
                <p className="text-sm font-medium">
                  {editandoId ? 'Editar conta' : 'Nova conta bancária'}
                </p>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="conta-nome">Nome da conta</Label>
                    <Input
                      id="conta-nome"
                      value={formConta.nome}
                      onChange={(e) => setFormConta((f) => ({ ...f, nome: e.target.value }))}
                      placeholder="Ex.: Stone, Nubank PJ…"
                      autoComplete="off"
                      disabled={salvandoConta}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="conta-saldo">Saldo inicial (R$)</Label>
                    <Input
                      id="conta-saldo"
                      inputMode="decimal"
                      value={formConta.saldo}
                      onChange={(e) => setFormConta((f) => ({ ...f, saldo: e.target.value }))}
                      placeholder="0,00"
                      autoComplete="off"
                      disabled={salvandoConta}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="conta-data">Data do saldo inicial</Label>
                    <Input
                      id="conta-data"
                      type="date"
                      value={formConta.data}
                      onChange={(e) => setFormConta((f) => ({ ...f, data: e.target.value }))}
                      disabled={salvandoConta}
                    />
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button
                    type="submit"
                    className="bg-[#ea3d83] hover:bg-[#d5306f] text-white"
                    disabled={salvandoConta}
                  >
                    {salvandoConta ? 'Salvando…' : editandoId ? 'Salvar alterações' : 'Adicionar'}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setFormAberto(false)
                      setEditandoId(null)
                    }}
                    disabled={salvandoConta}
                  >
                    Cancelar
                  </Button>
                </div>
              </form>
            )}

            {carregandoContas ? (
              <Skeleton className="h-24 w-full bg-rose-100/60" />
            ) : contas.length === 0 ? (
              <p className="text-sm text-[#8a8a8a]">Nenhuma conta cadastrada.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Conta</TableHead>
                    <TableHead className="text-right">Saldo inicial</TableHead>
                    <TableHead className="text-right">Data do saldo</TableHead>
                    <TableHead className="w-24 text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {contas.map((c) => (
                    <TableRow key={c.id} className={c.ativa ? '' : 'opacity-50'}>
                      <TableCell className="text-sm">
                        {c.nome}
                        {!c.ativa && (
                          <span className="ml-2 text-xs text-[#8a8a8a]">(desativada)</span>
                        )}
                      </TableCell>
                      <TableCell className="text-sm text-right">
                        {formatBRL(c.saldo_inicial ?? 0)}
                      </TableCell>
                      <TableCell className="text-sm text-right text-[#5a5a5a]">
                        {c.data_saldo_inicial ? formatData(c.data_saldo_inicial) : '—'}
                      </TableCell>
                      <TableCell className="text-right">
                        {podeEditar && (
                          <div className="flex justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => abrirEditarConta(c)}
                              aria-label={`Editar conta ${c.nome}`}
                            >
                              Editar
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-rose-600 hover:text-rose-700"
                              onClick={() => void removerConta(c)}
                              aria-label={`Remover conta ${c.nome}`}
                            >
                              Remover
                            </Button>
                          </div>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

export default DreConfiguracoes
