import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { dreLogin, type DrePapel } from '@/services/dre'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { toast } from 'sonner'

const ROTULO_PAPEL: Record<DrePapel, string> = {
  admin: 'Super Admin',
  socio: 'Sócio',
  financeiro: 'Financeiro',
}

/**
 * Login individual do DRE (Lucas/Vitor/Mari) contra a coleção dre_usuarios.
 * A sessão individual vive à parte da sessão geral do painel (senha única) e
 * determina quais botões/abas aparecem em /dre conforme o papel.
 */
export default function DreLoginCard() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!email.trim() || !senha) {
      toast.error('Informe e-mail e senha')
      return
    }
    setLoading(true)
    try {
      const res = await dreLogin(email.trim().toLowerCase(), senha)
      toast.success(`Bem-vindo(a), ${res.usuario.nome}!`)
      navigate('/dre')
    } catch (err) {
      // ClientResponseError carrega o corpo em err.response.data; o hook responde
      // { error } tanto em 400/401 quanto em falhas de validação.
      const body = (err as { response?: { data?: { error?: string } } })?.response?.data
      toast.error(body?.error || 'Login ou senha incorretos')
      setSenha('')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Card className="border-none shadow-lg shadow-rose-200/50 bg-white">
      <CardHeader>
        <CardTitle className="text-lg font-bold text-[#2a2a2a]">DRE Gerencial</CardTitle>
        <CardDescription>
          Entrada individual (Lucas, Vitor ou Mari) — define o que você vê e pode lançar no módulo.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4" aria-label="Login individual do DRE">
          <div className="space-y-2">
            <Label htmlFor="dre-login-email">E-mail do DRE</Label>
            <Input
              id="dre-login-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="lucas@side3.com"
              autoComplete="email"
              className="bg-white"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="dre-login-senha">Senha individual</Label>
            <Input
              id="dre-login-senha"
              type="password"
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              autoComplete="current-password"
              className="bg-white"
            />
          </div>
          <Button
            type="submit"
            disabled={loading}
            className="w-full bg-[#ea3d83] hover:bg-[#d5306f] text-white"
          >
            {loading ? 'Entrando…' : 'Entrar no DRE'}
          </Button>
          <p className="text-xs text-muted-foreground">
            Papéis: {ROTULO_PAPEL.admin} vê tudo e gerencia acessos · {ROTULO_PAPEL.socio} vê tudo ·{' '}
            {ROTULO_PAPEL.financeiro} lança apenas gastos.
          </p>
        </form>
      </CardContent>
    </Card>
  )
}
