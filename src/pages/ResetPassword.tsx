import React, { useState } from 'react'
import { Link, useSearchParams, useNavigate } from 'react-router-dom'
import pb from '@/lib/pocketbase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { AlertCircle, CheckCircle2, Lock } from 'lucide-react'

export default function ResetPassword() {
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token') || ''
  const [password, setPassword] = useState('')
  const [passwordConfirm, setPasswordConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)
  const [loading, setLoading] = useState(false)
  const navigate = useNavigate()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    if (!token) {
      setError('Token de recuperação inválido ou expirado.')
      return
    }

    if (password !== passwordConfirm) {
      setError('As senhas não coincidem.')
      return
    }

    if (password.length < 8) {
      setError('A senha deve ter no mínimo 8 caracteres.')
      return
    }

    setLoading(true)
    try {
      await pb.collection('users').confirmPasswordReset(token, password, passwordConfirm)
      setSuccess(true)
      setTimeout(() => {
        navigate('/login')
      }, 2500)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Falha ao redefinir senha.'
      setError(msg)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#ededed] flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-[420px] bg-white border border-[#d8d8d8] p-8 shadow-sm">
        <div className="flex flex-col items-center text-center mb-6">
          <div className="w-12 h-12 rounded-full bg-[#ea3d83] flex items-center justify-center text-white font-extrabold text-base mb-3 shadow-sm">
            S3
          </div>
          <span className="text-[10px] font-extrabold tracking-[0.14em] uppercase text-[#8a8a8a]">
            Side3 Studio
          </span>
          <h1 className="text-xl font-extrabold text-black uppercase tracking-tight mt-1">
            Nova Senha
          </h1>
          <p className="text-xs text-[#5a5a5a] mt-1">Defina uma nova senha para o seu acesso</p>
        </div>

        {error && (
          <div className="mb-5 p-3 bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
            <span>{error}</span>
          </div>
        )}

        {success ? (
          <div className="p-3 bg-green-50 border border-green-200 text-green-700 text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-green-600" />
            <span>Senha alterada com sucesso! Redirecionando para login...</span>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label className="text-[11px] font-bold uppercase tracking-wider text-[#5a5a5a]">
                Nova senha
              </Label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#8a8a8a] absolute left-3 top-1/2 -translate-y-1/2" />
                <Input
                  type="password"
                  required
                  placeholder="Mínimo 8 caracteres"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="pl-9 text-xs rounded-none border-[#d8d8d8] focus-visible:ring-[#ea3d83]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-[11px] font-bold uppercase tracking-wider text-[#5a5a5a]">
                Confirmar nova senha
              </Label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#8a8a8a] absolute left-3 top-1/2 -translate-y-1/2" />
                <Input
                  type="password"
                  required
                  placeholder="Repita a senha"
                  value={passwordConfirm}
                  onChange={(e) => setPasswordConfirm(e.target.value)}
                  className="pl-9 text-xs rounded-none border-[#d8d8d8] focus-visible:ring-[#ea3d83]"
                />
              </div>
            </div>

            <Button
              type="submit"
              disabled={loading}
              className="w-full bg-[#ea3d83] hover:bg-[#d13073] text-white font-bold text-xs uppercase tracking-wider rounded-none py-2.5 transition-colors"
            >
              {loading ? 'Salvando...' : 'Redefinir senha'}
            </Button>
          </form>
        )}

        <div className="mt-6 pt-4 border-t border-[#d8d8d8] text-center text-xs text-[#5a5a5a]">
          <Link to="/login" className="text-[#ea3d83] font-bold hover:underline">
            Voltar ao login
          </Link>
        </div>
      </div>
    </div>
  )
}
