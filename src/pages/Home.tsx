import { Link } from 'react-router-dom'
import { BarChart3, LayoutDashboard, LogOut } from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'

export default function Home() {
  const { user, logout } = useAuth()

  // O acesso ao painel é por senha única compartilhada (hook auth_access) —
  // o registro de sessão é o usuário do sistema e não tem campo "role".
  // Papéis individuais do DRE vivem em dre_usuarios e são avaliados lá.
  const canExec = true
  const canFinanceiro = true
  void user

  return (
    <div className="min-h-dvh bg-[#f7ebef] flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-3xl">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-2xl font-bold text-[#2a2a2a]">Side3 Studio</h1>
            <p className="text-sm text-[#5a5a5a]">
              Bem-vindo{user?.name ? `, ${user.name}` : ''} — escolha um destino
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="secondary" className="capitalize bg-white/80">
              painel
            </Badge>
            <Button
              variant="ghost"
              size="sm"
              onClick={logout}
              aria-label="Sair da sessão"
              className="text-[#5a5a5a]"
            >
              <LogOut className="w-4 h-4 mr-1" aria-hidden="true" />
              Sair
            </Button>
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          {canExec && (
            <Card className="border-none shadow-lg shadow-rose-200/50 bg-white hover:shadow-xl transition-shadow">
              <CardHeader>
                <div className="w-11 h-11 rounded-full bg-[#ea3d83]/10 flex items-center justify-center mb-2">
                  <LayoutDashboard className="w-5 h-5 text-[#ea3d83]" aria-hidden="true" />
                </div>
                <CardTitle className="text-lg font-bold text-[#2a2a2a]">Painel Executivo</CardTitle>
                <CardDescription>
                  Visão consolidada: faturamento, custos, ocupação do time e pipeline.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Button asChild className="w-full bg-[#ea3d83] hover:bg-[#d5306f] text-white">
                  <Link to="/painel">Abrir Painel Executivo</Link>
                </Button>
              </CardContent>
            </Card>
          )}

          {canFinanceiro && (
            <Card className="border-none shadow-lg shadow-rose-200/50 bg-white hover:shadow-xl transition-shadow">
              <CardHeader>
                <div className="w-11 h-11 rounded-full bg-[#ea3d83]/10 flex items-center justify-center mb-2">
                  <BarChart3 className="w-5 h-5 text-[#ea3d83]" aria-hidden="true" />
                </div>
                <CardTitle className="text-lg font-bold text-[#2a2a2a]">DRE Gerencial</CardTitle>
                <CardDescription>
                  Lançamentos de gastos e recebíveis, fechamento mensal e visão anual.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Button
                  asChild
                  variant="outline"
                  className="w-full border-[#ea3d83] text-[#ea3d83] hover:bg-[#ea3d83]/5"
                >
                  <Link to="/dre">Abrir DRE Gerencial</Link>
                </Button>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}
