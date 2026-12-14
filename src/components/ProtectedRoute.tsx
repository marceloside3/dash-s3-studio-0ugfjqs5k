import React from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'

/**
 * Guarda de rota: só entra quem tem a sessão individual do DRE.
 * A antiga sessão compartilhada (pb.authStore 'users') não é mais reconhecida —
 * sem sessão individual, cai na tela de entrada (login email + senha).
 */
export function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth()
  const location = useLocation()

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#ededed]">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#ea3d83] border-t-transparent" />
          <span className="text-xs font-semibold uppercase tracking-wider text-[#5a5a5a]">
            Carregando painel...
          </span>
        </div>
      </div>
    )
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />
  }

  return <>{children}</>
}
