import React, { createContext, useContext, useEffect, useState } from 'react'
import type { AuthRecord } from 'pocketbase'
import pb from '@/lib/pocketbase/client'

interface AuthContextType {
  user: AuthRecord | null
  token: string | null
  loading: boolean
  loginWithPassword: (password: string) => Promise<void>
  logout: () => void
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthRecord | null>(pb.authStore.record)
  const [token, setToken] = useState<string | null>(pb.authStore.token)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (pb.authStore.isValid && pb.authStore.token) {
      setUser(pb.authStore.record)
      setToken(pb.authStore.token)
    } else {
      setUser(null)
      setToken(null)
    }
    setLoading(false)

    const unsub = pb.authStore.onChange((newToken, newRecord) => {
      setToken(newToken)
      setUser(newRecord)
    })

    return () => {
      unsub()
    }
  }, [])

  const loginWithPassword = async (password: string) => {
    let res: { token?: string; record?: AuthRecord; error?: string } | null = null
    try {
      res = await pb.send('/backend/v1/auth/access-password', {
        method: 'POST',
        body: { password },
      })
    } catch (err) {
      // Erros de rede/HTTP chegam como ClientResponseError — o backend também
      // pode devolver 401 com { error } no corpo; extrair a mensagem amigável.
      const fallback =
        err instanceof Error && err.message
          ? err.message
          : 'Não foi possível entrar. Tente novamente.'
      const bodyMsg =
        err && typeof err === 'object' && 'response' in err
          ? (err as { response?: { error?: string; message?: string } }).response
          : undefined
      throw new Error(bodyMsg?.error || bodyMsg?.message || fallback)
    }

    if (!res || !res.token || !res.record) {
      throw new Error(res?.error || 'Resposta inválida do servidor. Tente novamente.')
    }

    pb.authStore.save(res.token, res.record)
    setUser(res.record)
    setToken(res.token)
  }

  const logout = () => {
    pb.authStore.clear()
    setUser(null)
    setToken(null)
  }

  return (
    <AuthContext.Provider value={{ user, token, loading, loginWithPassword, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
