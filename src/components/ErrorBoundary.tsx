import { Component, useEffect, type ErrorInfo, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'

interface Props {
  children: ReactNode
}

interface State {
  hasError: boolean
  message: string
}

/**
 * Navegar para outra rota precisa LIMPAR o estado de erro do boundary — sem
 * isto, um erro em /dre deixava TODA rota subsequente (inclusive voltar ao
 * painel) presa na tela "Algo deu errado" até recarregar a página.
 */
function ResetadorDeErro({ hasError, onReset }: { hasError: boolean; onReset: () => void }) {
  const location = useLocation()
  useEffect(() => {
    if (hasError) onReset()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname])
  return null
}

/**
 * ErrorBoundary de página: captura qualquer erro de render (ex.: campo
 * ausente/malformado vindo do banco) e mostra um estado graceful em vez de
 * tela branca, com botão para recarregar e link para o Painel Geral.
 */
export default class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' }

  static getDerivedStateFromError(error: unknown): State {
    return {
      hasError: true,
      message: error instanceof Error ? error.message : String(error),
    }
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error('[ErrorBoundary] erro de render capturado:', error, info.componentStack)
  }

  render() {
    if (!this.state.hasError) return this.props.children
    return (
      <>
        <ResetadorDeErro hasError onReset={() => this.setState({ hasError: false, message: '' })} />
        <div className="min-h-screen flex items-center justify-center bg-[#ededed] px-4">
          <div className="max-w-md w-full bg-white border border-[#d8d8d8] shadow-sm p-6 text-center">
            <div className="text-2xl mb-2">⚠️</div>
            <h1 className="text-[13px] font-black uppercase tracking-wide text-black mb-1">
              Algo deu errado nesta tela
            </h1>
            <p className="text-[12px] text-[#6b6b6b] font-medium mb-1">
              Não foi possível exibir o conteúdo desta aba agora. O restante do painel continua
              funcionando.
            </p>
            {this.state.message && (
              <p className="text-[10px] text-[#a0a0a0] font-mono break-words mb-3">
                {this.state.message}
              </p>
            )}
            <div className="flex items-center justify-center gap-2 mt-4">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="text-[11px] font-bold uppercase tracking-wider bg-[#ea3d83] text-white px-3 py-1.5 shadow-sm hover:opacity-90 transition-opacity"
              >
                Recarregar
              </button>
              <a
                href="/"
                className="text-[11px] font-bold uppercase tracking-wider border border-[#d8d8d8] bg-white text-black px-3 py-1.5 shadow-sm hover:bg-[#f5f5f5] transition-colors"
              >
                Ir para o Painel
              </a>
            </div>
          </div>
        </div>
      </>
    )
  }
}
