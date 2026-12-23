import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { Toaster } from '@/components/ui/toaster'
import { Toaster as Sonner } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { AuthProvider } from '@/contexts/AuthContext'
import { ProtectedRoute } from '@/components/ProtectedRoute'
import Layout from '@/components/Layout'
import ErrorBoundary from '@/components/ErrorBoundary'
import Index from '@/pages/Index'
import TeamAllocation from '@/pages/TeamAllocation'
import Login from '@/pages/Login'
import Home from '@/pages/Home'
import NotFound from '@/pages/NotFound'
import DreGerencial from '@/pages/DreGerencial'
import DreLancamentos from '@/pages/DreLancamentos'
import DreAcessos from '@/pages/DreAcessos'
import DreCaixa from '@/pages/DreCaixa'
import DreConferencia from '@/pages/DreConferencia'
import DreConfiguracoes from '@/pages/DreConfiguracoes'

const App = () => (
  <BrowserRouter>
    <AuthProvider>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <Routes>
          {/* Porta de entrada: login INDIVIDUAL (email + senha) — a antiga
              senha geral compartilhada não concede mais acesso a nada. */}
          <Route path="/login" element={<Login />} />

          {/* Protected Routes */}
          <Route
            element={
              <ProtectedRoute>
                <Layout />
              </ProtectedRoute>
            }
          >
            <Route path="/" element={<Home />} />
            <Route path="/painel" element={<Index />} />
            <Route
              path="/dre"
              element={
                <ErrorBoundary>
                  <DreGerencial />
                </ErrorBoundary>
              }
            />
            <Route
              path="/dre/lancamentos"
              element={
                <ErrorBoundary>
                  <DreLancamentos />
                </ErrorBoundary>
              }
            />
            <Route
              path="/dre/caixa"
              element={
                <ErrorBoundary>
                  <DreCaixa />
                </ErrorBoundary>
              }
            />
            <Route
              path="/dre/conferencia"
              element={
                <ErrorBoundary>
                  <DreConferencia />
                </ErrorBoundary>
              }
            />
            <Route
              path="/dre/configuracoes"
              element={
                <ErrorBoundary>
                  <DreConfiguracoes />
                </ErrorBoundary>
              }
            />
            <Route
              path="/dre/acessos"
              element={
                <ErrorBoundary>
                  <DreAcessos />
                </ErrorBoundary>
              }
            />
            <Route
              path="/alocacao-do-time"
              element={
                <ErrorBoundary>
                  <TeamAllocation />
                </ErrorBoundary>
              }
            />
          </Route>

          {/* Catch-all */}
          <Route path="/404" element={<NotFound />} />
          <Route path="*" element={<Navigate to="/404" replace />} />
        </Routes>
      </TooltipProvider>
    </AuthProvider>
  </BrowserRouter>
)

export default App
