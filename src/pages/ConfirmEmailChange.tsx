import React, { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import pb from '@/lib/pocketbase/client'
import { Button } from '@/components/ui/button'
import { AlertCircle, CheckCircle2 } from 'lucide-react'

export default function ConfirmEmailChange() {
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token') || ''
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading')
  const [message, setMessage] = useState('')

  useEffect(() => {
    if (!token) {
      setStatus('error')
      setMessage('Token de confirmação ausente ou inválido.')
      return
    }

    pb.collection('users')
      .confirmEmailChange(token, '')
      .then(() => {
        pb.authStore.clear()
        setStatus('success')
        setMessage('E-mail alterado com sucesso! Faça login novamente com seu novo endereço.')
      })
      .catch((err: unknown) => {
        setStatus('error')
        setMessage(err instanceof Error ? err.message : 'Falha ao confirmar troca de e-mail.')
      })
  }, [token])

  return (
    <div className="min-h-screen bg-[#ededed] flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-[420px] bg-white border border-[#d8d8d8] p-8 text-center shadow-sm">
        <div className="w-12 h-12 rounded-full bg-[#ea3d83] flex items-center justify-center text-white font-extrabold text-base mx-auto mb-3 shadow-sm">
          S3
        </div>
        <span className="text-[10px] font-extrabold tracking-[0.14em] uppercase text-[#8a8a8a]">
          Side3 Studio
        </span>
        <h1 className="text-xl font-extrabold text-black uppercase tracking-tight mt-1 mb-6">
          Confirmação de Novo E-mail
        </h1>

        {status === 'loading' && (
          <div className="flex flex-col items-center gap-3 py-6">
            <div className="w-8 h-8 rounded-full border-2 border-[#ea3d83] border-t-transparent animate-spin" />
            <p className="text-xs text-[#5a5a5a]">Atualizando credenciais...</p>
          </div>
        )}

        {status === 'success' && (
          <div className="space-y-4">
            <div className="p-3 bg-green-50 border border-green-200 text-green-700 text-xs flex items-center justify-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-green-600" />
              <span>{message}</span>
            </div>
            <Link to="/login">
              <Button className="w-full bg-[#ea3d83] hover:bg-[#d13073] text-white font-bold text-xs uppercase tracking-wider rounded-none">
                Entrar com novo e-mail
              </Button>
            </Link>
          </div>
        )}

        {status === 'error' && (
          <div className="space-y-4">
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs flex items-center justify-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
              <span>{message}</span>
            </div>
            <Link to="/login">
              <Button className="w-full bg-[#ea3d83] hover:bg-[#d13073] text-white font-bold text-xs uppercase tracking-wider rounded-none">
                Ir para o login
              </Button>
            </Link>
          </div>
        )}
      </div>
    </div>
  )
}
