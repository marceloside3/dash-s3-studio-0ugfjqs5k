import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Loader2, Lock } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export default function Login() {
  const { loginWithPassword } = useAuth()
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!password.trim() || submitting) return
    setSubmitting(true)
    setError('')
    try {
      await loginWithPassword(password)
      // Sessão salva — sai da tela de login para o hub do painel.
      navigate('/', { replace: true })
    } catch (err) {
      const msg =
        err && typeof err === 'object' && 'message' in err
          ? String((err as Error).message)
          : 'Não foi possível entrar. Tente novamente.'
      setError(msg || 'Não foi possível entrar. Tente novamente.')
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-dvh flex items-center justify-center bg-[#f7ebef] p-6">
      <Card className="w-full max-w-sm border-none shadow-xl shadow-rose-200/60 bg-white">
        <CardHeader className="text-center space-y-2">
          <div className="mx-auto w-12 h-12 rounded-full bg-[#ea3d83]/10 flex items-center justify-center">
            <Lock className="w-5 h-5 text-[#ea3d83]" aria-hidden="true" />
          </div>
          <CardTitle className="text-xl font-bold text-[#2a2a2a]">Side3 Studio</CardTitle>
          <p className="text-sm text-[#5a5a5a]">Digite a senha de acesso ao painel</p>
        </CardHeader>
        <CardContent>
          <form noValidate onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="access-password">Senha de acesso</Label>
              <Input
                id="access-password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-invalid={!!error || undefined}
                className={error ? 'border-destructive' : ''}
              />
              {error && (
                <p className="text-sm text-destructive" role="alert">
                  {error}
                </p>
              )}
            </div>
            <Button
              type="submit"
              disabled={submitting}
              aria-disabled={submitting}
              className="w-full bg-[#ea3d83] hover:bg-[#d5306f] text-white"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
              {submitting ? 'Entrando…' : 'Entrar'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
