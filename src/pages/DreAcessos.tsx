import { useEffect, useState } from 'react'
import {
  listDreUsuarios,
  createDreUsuario,
  updateDreUsuario,
  deleteDreUsuario,
  getDreSession,
  type DrePapel,
  type DreUsuario,
} from '@/services/dre'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { toast } from 'sonner'

const Papeis: { value: DrePapel; label: string; desc: string }[] = [
  { value: 'admin', label: 'Admin', desc: 'Acesso total, incluindo acessos' },
  { value: 'socio', label: 'Sócio', desc: 'Vê o DRE completo' },
  { value: 'financeiro', label: 'Financeiro', desc: 'Lança e edita movimentos' },
]

const DreAcessos = () => {
  const session = getDreSession()
  const [usuarios, setUsuarios] = useState<DreUsuario[]>([])
  const [loading, setLoading] = useState(true)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [nome, setNome] = useState('')
  const [email, setEmail] = useState('')
  const [papel, setPapel] = useState<DrePapel>('financeiro')
  const [senha, setSenha] = useState('')

  const isAdmin = session?.papel === 'admin'

  useEffect(() => {
    let alive = true
    setLoading(true)
    listDreUsuarios()
      .then((list) => {
        if (alive) setUsuarios(list)
      })
      .catch(() => {
        toast.error('Não foi possível carregar os acessos')
      })
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [])

  const abrirNovo = () => {
    setEditingId(null)
    setNome('')
    setEmail('')
    setPapel('financeiro')
    setSenha('')
    setDialogOpen(true)
  }

  const abrirEdicao = (u: DreUsuario) => {
    setEditingId(u.id)
    setNome(u.nome)
    setEmail(u.email)
    setPapel(u.papel)
    setSenha('')
    setDialogOpen(true)
  }

  const salvar = async () => {
    if (!nome.trim() || !email.trim()) {
      toast.error('Informe nome e e-mail')
      return
    }
    if (!editingId && senha.length < 6) {
      toast.error('A senha deve ter pelo menos 6 caracteres')
      return
    }
    setSaving(true)
    try {
      if (editingId) {
        await updateDreUsuario(editingId, {
          nome: nome.trim(),
          papel,
          ...(senha ? { senha } : {}),
        })
        toast.success('Acesso atualizado')
      } else {
        await createDreUsuario({ nome: nome.trim(), email: email.trim(), papel, senha })
        toast.success('Acesso criado')
      }
      setDialogOpen(false)
      const list = await listDreUsuarios()
      setUsuarios(list)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar acesso')
    } finally {
      setSaving(false)
    }
  }

  const alternarAtivo = async (u: DreUsuario) => {
    try {
      await updateDreUsuario(u.id, { ativo: !u.ativo })
      setUsuarios((prev) => prev.map((x) => (x.id === u.id ? { ...x, ativo: !x.ativo } : x)))
      toast.success(u.ativo ? 'Acesso desativado' : 'Acesso reativado')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao alterar acesso')
    }
  }

  const remover = async (u: DreUsuario) => {
    if (!window.confirm(`Remover o acesso de ${u.nome}?`)) return
    try {
      await deleteDreUsuario(u.id)
      setUsuarios((prev) => prev.filter((x) => x.id !== u.id))
      toast.success('Acesso removido')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao remover acesso')
    }
  }

  return (
    <div className="space-y-6 p-6" role="region" aria-label="Acessos do DRE Gerencial">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Acessos do DRE</h1>
          <p className="text-sm text-muted-foreground">
            Quem pode entrar no módulo DRE Gerencial e com qual papel.
          </p>
        </div>
        {isAdmin && (
          <Button onClick={abrirNovo} aria-label="Novo acesso">
            + Novo acesso
          </Button>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Usuários do DRE</CardTitle>
          <CardDescription>
            {Papeis.map((p) => `${p.label}: ${p.desc}`).join(' · ')}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="space-y-2" aria-busy="true">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-2/3" />
            </div>
          ) : usuarios.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Nenhum acesso cadastrado ainda.
            </p>
          ) : (
            <ul className="divide-y">
              {usuarios.map((u) => (
                <li key={u.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{u.nome}</p>
                    <p className="truncate text-sm text-muted-foreground">{u.email}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium">
                      {Papeis.find((p) => p.value === u.papel)?.label ?? u.papel}
                    </span>
                    {isAdmin && (
                      <>
                        <div className="flex items-center gap-2">
                          <Switch
                            checked={u.ativo}
                            onCheckedChange={() => alternarAtivo(u)}
                            aria-label={`Ativar/desativar acesso de ${u.nome}`}
                          />
                          <span className="text-xs text-muted-foreground">
                            {u.ativo ? 'Ativo' : 'Inativo'}
                          </span>
                        </div>
                        <Button variant="outline" size="sm" onClick={() => abrirEdicao(u)}>
                          Editar
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-destructive hover:text-destructive"
                          onClick={() => remover(u)}
                        >
                          Remover
                        </Button>
                      </>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingId ? 'Editar acesso' : 'Novo acesso'}</DialogTitle>
            <DialogDescription>
              {editingId
                ? 'Deixe a senha em branco para manter a atual.'
                : 'A pessoa usará este e-mail e senha para entrar no DRE.'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="dre-acesso-nome">Nome</Label>
              <Input
                id="dre-acesso-nome"
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                autoComplete="off"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="dre-acesso-email">E-mail</Label>
              <Input
                id="dre-acesso-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="off"
                disabled={!!editingId}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="dre-acesso-papel">Papel</Label>
              <Select value={papel} onValueChange={(v) => setPapel(v as DrePapel)}>
                <SelectTrigger id="dre-acesso-papel">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Papeis.map((p) => (
                    <SelectItem key={p.value} value={p.value}>
                      {p.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                {Papeis.find((p) => p.value === papel)?.desc}
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="dre-acesso-senha">
                {editingId ? 'Nova senha (opcional)' : 'Senha'}
              </Label>
              <Input
                id="dre-acesso-senha"
                type="password"
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
                autoComplete="new-password"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={salvar} disabled={saving}>
              {saving ? 'Salvando…' : 'Salvar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

export default DreAcessos
