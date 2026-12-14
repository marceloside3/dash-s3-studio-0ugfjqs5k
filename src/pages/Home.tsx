import { Link } from 'react-router-dom'
import { useAuth, papelVeTudo } from '@/contexts/AuthContext'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { ArrowRight, Calculator, LayoutDashboard, Lock } from 'lucide-react'

/**
 * Hub pós-login. O papel da pessoa define o que aparece AQUI:
 * - admin / sócio → Painel Executivo + DRE Gerencial (completo)
 * - financeiro (Mari) → apenas DRE Gerencial
 * Dentro de cada destino não há diferença por papel.
 */
const Home = () => {
  const { user, logout } = useAuth()

  if (!user) return null

  const veTudo = papelVeTudo(user.papel)

  const destinos = [
    {
      to: '/painel',
      titulo: 'Painel Executivo',
      descricao: 'Visão geral: faturamento, alocação do time e oportunidades do pipeline.',
      icone: LayoutDashboard,
      disponivel: veTudo,
    },
    {
      to: '/dre',
      titulo: 'DRE Gerencial',
      descricao:
        user.papel === 'financeiro'
          ? 'Lançamento de gastos do DRE.'
          : 'DRE completo: lançamentos, visão gerencial e acessos.',
      icone: Calculator,
      disponivel: true,
    },
  ]

  return (
    <div className="flex min-h-dvh flex-col bg-[#ededed]">
      <header className="border-b bg-background">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-6 py-4">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#ea3d83]">
              Side3 Studio
            </p>
            <h1 className="truncate text-lg font-bold tracking-tight">
              Bem-vindo{user.nome ? `, ${user.nome}` : ''}
            </h1>
          </div>
          <Button variant="outline" size="sm" onClick={logout}>
            Sair
          </Button>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-6 py-10">
        <div className="grid gap-4 sm:grid-cols-2">
          {destinos.map((d) => {
            const Icone = d.icone
            if (!d.disponivel) return null
            return (
              <Link
                key={d.to}
                to={d.to}
                className="group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ea3d83] focus-visible:ring-offset-2"
                aria-label={`Abrir ${d.titulo}`}
              >
                <Card className="h-full transition-colors group-hover:border-[#ea3d83]/50">
                  <CardHeader>
                    <div className="flex items-center gap-3">
                      <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#ea3d83]/10">
                        <Icone className="h-5 w-5 text-[#ea3d83]" aria-hidden="true" />
                      </span>
                      <CardTitle className="text-base">{d.titulo}</CardTitle>
                    </div>
                    <CardDescription className="pt-1">{d.descricao}</CardDescription>
                  </CardHeader>
                  <CardFooter className="text-sm font-medium text-[#ea3d83]">
                    Abrir
                    <ArrowRight
                      className="ml-1 h-4 w-4 transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </CardFooter>
                </Card>
              </Link>
            )
          })}
        </div>

        {!veTudo && (
          <p className="mt-6 flex items-center gap-2 text-xs text-muted-foreground">
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            Seu acesso cobre apenas o DRE Gerencial — lançamento de gastos.
          </p>
        )}
      </main>
    </div>
  )
}

export default Home
