import React from 'react'
import { Power } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface DeactivatedViewProps {
  onReactivateClick: () => void
}

export function DeactivatedView({ onReactivateClick }: DeactivatedViewProps) {
  return (
    <div className="w-full py-20 flex flex-col items-center justify-center text-center animate-fade-in">
      <div className="max-w-[500px] w-full bg-white border border-[#d8d8d8] p-10 shadow-sm flex flex-col items-center">
        <div className="w-16 h-16 rounded-full bg-[#f3f4f6] border border-[#d8d8d8] flex items-center justify-center text-[#5a5a5a] mb-5">
          <Power className="w-8 h-8 text-[#8a8a8a]" />
        </div>

        <span className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#8a8a8a] mb-1">
          Status do Sistema
        </span>
        <h2 className="text-2xl font-extrabold uppercase tracking-tight text-black mb-2">
          Painel Desativado
        </h2>
        <p className="text-xs text-[#5a5a5a] max-w-[360px] leading-relaxed mb-6">
          O painel executivo está temporariamente desativado. Para visualizar os dados financeiros e
          operacionais da agência, reative o painel com a senha de governança.
        </p>

        <Button
          onClick={onReactivateClick}
          className="bg-[#ea3d83] hover:bg-[#d13073] text-white font-bold text-xs uppercase tracking-wider rounded-none px-6 py-2.5 transition-colors shadow-sm"
        >
          Reativar painel
        </Button>
      </div>

      <div className="mt-8 text-[10px] font-bold uppercase tracking-[0.08em] text-[#8a8a8a]">
        Side3 Studio · Proteção de Indicadores Estratégicos
      </div>
    </div>
  )
}
