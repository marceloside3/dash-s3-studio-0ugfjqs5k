import React, { useState } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { AlertCircle, Lock, Mail } from 'lucide-react'

export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: { pathname?: string } })?.from?.pathname || '/'

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setLoading(true)

    try {
      await login(email.trim(), password)
      navigate(from, { replace: true })
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Credenciais inválidas. Verifique seu e-mail e senha.'
      setError(
        msg.includes('Failed to authenticate') || msg.includes('400')
          ? 'E-mail ou senha incorretos.'
          : msg,
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#ededed] flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-[420px] bg-white border border-[#d8d8d8] p-8 shadow-sm">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center mb-6">
          <div className="w-12 h-12 rounded-full bg-[#ea3d83] flex items-center justify-center text-white font-extrabold text-base mb-3 shadow-sm">
            S3
          </div>
          <span className="text-[10px] font-extrabold tracking-[0.14em] uppercase text-[#8a8a8a]">
            Side3 Studio
          </span>
          <h1 className="text-xl font-extrabold text-black uppercase tracking-tight mt-1">
            Painel Executivo
          </h1>
          <p className="text-xs text-[#5a5a5a] mt-1">Governança, Operações & Rentabilidade</p>
        </div>

        {error && (
          <div className="mb-5 p-3 bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label className="text-[11px] font-bold uppercase tracking-wider text-[#5a5a5a]">
              E-mail corporativo
            </Label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[#8a8a8a] absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                type="email"
                required
                placeholder="seu.nome@side3studio.com.br"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="pl-9 text-xs rounded-none border-[#d8d8d8] focus-visible:ring-[#ea3d83]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label className="text-[11px] font-bold uppercase tracking-wider text-[#5a5a5a]">
                Senha de acesso
              </Label>
              <Link
                to="/forgot-password"
                className="text-[10px] font-bold text-[#ea3d83] hover:underline uppercase tracking-wider"
              >
                Esqueci minha senha
              </Link>
            </div>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#8a8a8a] absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                type="password"
                required
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="pl-9 text-xs rounded-none border-[#d8d8d8] focus-visible:ring-[#ea3d83]"
              />
            </div>
          </div>

          <Button
            type="submit"
            disabled={loading}
            className="w-full bg-[#ea3d83] hover:bg-[#d13073] text-white font-bold text-xs uppercase tracking-wider rounded-none py-2.5 transition-colors"
          >
            {loading ? 'Entrando...' : 'Entrar no painel'}
          </Button>
        </form>

        <div className="mt-6 pt-4 border-t border-[#d8d8d8] text-center text-xs text-[#5a5a5a]">
          Não possui credenciais?{' '}
          <Link to="/signup" className="text-[#ea3d83] font-bold hover:underline">
            Solicitar cadastro
          </Link>
        </div>
      </div>

      <div className="mt-6 text-[10px] uppercase tracking-wider text-[#8a8a8a] text-center">
        Side3 Studio · Acesso restrito a sócios e liderança
      </div>
    </div>
  )
}
