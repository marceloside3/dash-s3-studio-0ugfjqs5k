import React, { createContext, useContext, useEffect, useState } from 'react'
import type { AuthRecord } from 'pocketbase'
import pb from '@/lib/pocketbase/client'

export type DreRole = 'mari' | 'vitor' | 'lucas'

export interface DreUser {
  username: string
  name: string
  role: DreRole
  access: 'dre_gastos' | 'dre_full' | 'super_admin'
}

interface AuthContextType {
  user: AuthRecord | null
  token: string | null
  dre: DreUser | null
  loading: boolean
  loginWithPassword: (password: string) => Promise<void>
  loginWithDreAccount: (username: string, password: string) => Promise<void>
  logout: () => void
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthRecord | null>(pb.authStore.record)
  const [token, setToken] = useState<string | null>(pb.authStore.token)
  const [dre, setDre] = useState<DreUser | null>(null)
  const [loading, setLoading] = useState(true)

  const toDreUser = (rec: AuthRecord | null): DreUser | null => {
    if (!rec || rec.collectionName !== 'dre_users') return null
    const access = String(rec.get?.('access') ?? '') as DreUser['access']
    if (access !== 'dre_gastos' && access !== 'dre_full' && access !== 'super_admin') return null
    return {
      username: String(rec.get?.('username') ?? rec.email ?? ''),
      name: String(rec.get?.('name') ?? ''),
      role: String(rec.get?.('role') ?? 'vitor') as DreRole,
      access,
    }
  }

  useEffect(() => {
    if (pb.authStore.isValid && pb.authStore.token) {
      const rec = pb.authStore.record
      setUser(rec)
      setToken(pb.authStore.token)
      setDre(toDreUser(rec))
    } else {
      setUser(null)
      setToken(null)
      setDre(null)
    }
    setLoading(false)

    const unsub = pb.authStore.onChange((newToken, newRecord) => {
      setToken(newToken)
      setUser(newRecord)
      setDre(toDreUser(newRecord))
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

  const loginWithDreAccount = async (username: string, password: string) => {
    const res = await pb.send('/backend/v1/dre/login', {
      method: 'POST',
      body: { username, password },
    })

    if (!res || !res.token) {
      throw new Error(res?.error || 'Usuário ou senha incorretos')
    }

    pb.authStore.save(res.token, res.record)
    setUser(res.record)
    setToken(res.token)
  }

  const logout = () => {
    pb.authStore.clear()
    setUser(null)
    setToken(null)
    setDre(null)
  }

  return (
    <AuthContext.Provider
      value={{ user, token, dre, loading, loginWithPassword, loginWithDreAccount, logout }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
