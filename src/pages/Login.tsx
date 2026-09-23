import React, { useState } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { AlertCircle, Lock } from 'lucide-react'

export default function Login() {
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const { loginWithPassword } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: { pathname?: string } })?.from?.pathname || '/'

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setLoading(true)

    try {
      await loginWithPassword(password.trim())
      navigate(from, { replace: true })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Senha incorreta'
      if (
        msg.includes('401') ||
        msg.toLowerCase().includes('incorreta') ||
        msg.toLowerCase().includes('failed')
      ) {
        setError('Senha incorreta')
      } else {
        setError(msg || 'Senha incorreta')
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#ededed] flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-[400px] bg-white border border-[#d8d8d8] p-8 shadow-sm">
        {/* Brand Badge */}
        <div className="flex flex-col items-center text-center mb-6">
          <div className="w-12 h-12 rounded-full bg-[#ea3d83] flex items-center justify-center text-white font-extrabold text-[15px] mb-3 shadow-sm tracking-tight">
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
            <span className="font-semibold">{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="space-y-1.5">
            <Label className="text-[11px] font-bold uppercase tracking-wider text-[#5a5a5a]">
              Senha
            </Label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#8a8a8a] absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                type="password"
                required
                autoFocus
                placeholder="Digite a senha de acesso"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="pl-9 text-xs rounded-none border-[#d8d8d8] focus-visible:ring-[#ea3d83]"
              />
            </div>
          </div>

          <Button
            type="submit"
            disabled={loading}
            className="w-full bg-[#ea3d83] hover:bg-[#d13073] text-white font-bold text-xs uppercase tracking-wider rounded-none py-2.5 h-10 transition-colors shadow-none"
          >
            {loading ? 'Validando...' : 'Entrar'}
          </Button>
        </form>
      </div>

      <div className="mt-6 text-[10px] uppercase tracking-wider text-[#8a8a8a] text-center font-medium">
        Side3 Studio · Acesso restrito via senha autorizada
      </div>
    </div>
  )
}
