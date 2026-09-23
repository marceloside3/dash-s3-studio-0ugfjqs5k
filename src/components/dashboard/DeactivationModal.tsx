import React, { useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { AlertCircle, Lock, Power } from 'lucide-react'
import pb from '@/lib/pocketbase/client'

interface DeactivationModalProps {
  isOpen: boolean
  onClose: () => void
  currentDeactivated: boolean
  onSuccess: (newState: boolean) => void
}

export function DeactivationModal({
  isOpen,
  onClose,
  currentDeactivated,
  onSuccess,
}: DeactivationModalProps) {
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setLoading(true)

    try {
      const targetState = !currentDeactivated
      const res = await pb.send('/backend/v1/dashboard/toggle-status', {
        method: 'POST',
        body: {
          password: password.trim(),
          deactivated: targetState,
        },
      })

      if (res && res.success) {
        onSuccess(res.deactivated)
        setPassword('')
        onClose()
      } else {
        setError(res?.error || 'Não foi possível alterar o status do painel.')
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Senha incorreta.'
      setError(msg.includes('401') ? 'Senha incorreta. Tente novamente.' : msg)
    } finally {
      setLoading(false)
    }
  }

  const handleOpenChange = (open: boolean) => {
    if (!open) {
      setPassword('')
      setError(null)
      onClose()
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-[420px] rounded-none border border-[#d8d8d8] bg-white p-6 shadow-xl">
        <DialogHeader className="space-y-2 text-left">
          <div className="flex items-center gap-2">
            <div
              className={`w-8 h-8 rounded-full flex items-center justify-center text-white ${currentDeactivated ? 'bg-[#16a34a]' : 'bg-[#ea3d83]'}`}
            >
              <Power className="w-4 h-4" />
            </div>
            <div>
              <span className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#8a8a8a]">
                Segurança & Governança
              </span>
              <DialogTitle className="text-base font-extrabold uppercase tracking-tight text-black">
                {currentDeactivated ? 'Reativar Painel Executivo' : 'Desativar Painel Executivo'}
              </DialogTitle>
            </div>
          </div>
          <DialogDescription className="text-xs text-[#5a5a5a] pt-1">
            {currentDeactivated
              ? 'Digite a senha mestra de governança para restabelecer a visualização pública/executiva do painel.'
              : 'O painel entrará em modo offline imediatamente para todos os usuários. Digite a senha para confirmar.'}
          </DialogDescription>
        </DialogHeader>

        {error && (
          <div className="p-2.5 bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          <div className="space-y-1.5">
            <Label className="text-[11px] font-bold uppercase tracking-wider text-[#5a5a5a]">
              Senha de Governança
            </Label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#8a8a8a] absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                type="password"
                required
                autoFocus
                placeholder="Digite a senha de segurança"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="pl-9 text-xs rounded-none border-[#d8d8d8] focus-visible:ring-[#ea3d83]"
              />
            </div>
          </div>

          <DialogFooter className="flex flex-row items-center justify-end gap-2 pt-2 sm:space-x-0">
            <Button
              type="button"
              variant="outline"
              disabled={loading}
              onClick={() => handleOpenChange(false)}
              className="rounded-none border-[#d8d8d8] text-xs font-bold uppercase tracking-wider hover:bg-[#f7f7f7]"
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={loading}
              className={`rounded-none text-white text-xs font-bold uppercase tracking-wider transition-colors ${
                currentDeactivated
                  ? 'bg-[#16a34a] hover:bg-[#15803d]'
                  : 'bg-[#ea3d83] hover:bg-[#d13073]'
              }`}
            >
              {loading ? 'Processando...' : currentDeactivated ? 'Reativar' : 'Desativar'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
