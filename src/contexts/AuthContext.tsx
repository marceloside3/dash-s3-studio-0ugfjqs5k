import React, { createContext, useContext, useEffect, useState } from 'react'
import pb from '@/lib/pocketbase/client'
import { dreLogin, dreLogout, type DreLoginResult, type DrePapel } from '@/services/dre'

export interface DreUsuarioSessao {
  id: string
  nome: string
  email: string
  papel: DrePapel
  token: string
}

interface AuthContextType {
  user: DreUsuarioSessao | null
  loading: boolean
  loginIndividual: (email: string, senha: string) => Promise<void>
  logout: () => void
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

/** Papel determina o que aparece no HUB; dentro do hub não há diferença. */
export function papelVeTudo(papel: DrePapel | undefined): boolean {
  return papel === 'admin' || papel === 'socio'
}

/**
 * Sessão única do app: o login individual do DRE (dre_usuarios).
 * A antiga sessão compartilhada (pb.authStore 'users') sai de cena —
 * quem tinha só ela cai na tela de entrada, como qualquer visitante.
 */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<DreUsuarioSessao | null>(() => lerSessao())
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setLoading(false)
  }, [])

  const loginIndividual = async (email: string, senha: string) => {
    const res = await dreLogin(email.trim().toLowerCase(), senha)
    setUser({ ...res.usuario, token: res.token })
  }

  const logout = () => {
    dreLogout()
    setUser(null)
  }

  return (
    <AuthContext.Provider value={{ user, loading, loginIndividual, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

function lerSessao(): DreUsuarioSessao | null {
  try {
    const raw = localStorage.getItem('dre_session')
    if (!raw) return null
    const data = JSON.parse(raw) as Partial<DreLoginResult>
    if (!data?.token || !data?.usuario?.id || !data.usuario.papel) return null
    return { ...data.usuario, token: data.token } as DreUsuarioSessao
  } catch {
    return null
  }
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
