/* 404 Page - Displays when a user attempts to access a non-existent route - translate to the language of the user */
import { useLocation } from 'react-router-dom'
import { useEffect } from 'react'

const NotFound = () => {
  const location = useLocation()

  useEffect(() => {
    console.error('404 Error: User attempted to access non-existent route:', location.pathname)
  }, [location.pathname])

  return (
    <div className="min-h-screen bg-[#ededed] flex flex-col items-center justify-center p-4 text-center">
      <div className="max-w-[420px] w-full bg-white border border-[#d8d8d8] p-8 shadow-sm">
        <div className="w-12 h-12 rounded-full bg-[#ea3d83] flex items-center justify-center text-white font-extrabold text-base mx-auto mb-3">
          S3
        </div>
        <span className="text-[10px] font-extrabold tracking-[0.14em] uppercase text-[#8a8a8a]">
          Erro 404
        </span>
        <h1 className="text-xl font-extrabold text-black uppercase tracking-tight mt-1 mb-2">
          Página não encontrada
        </h1>
        <p className="text-xs text-[#5a5a5a] mb-6">
          O endereço que você tentou acessar não existe ou foi movido.
        </p>
        <a
          href="/"
          className="inline-block w-full bg-[#ea3d83] hover:bg-[#d13073] text-white font-bold text-xs uppercase tracking-wider py-2.5 transition-colors"
        >
          Voltar ao painel executivo
        </a>
      </div>
    </div>
  )
}

export default NotFound
