import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { hojeISO, marcarComoPago } from '@/services/caixa'
import { formatBRL, type DreLancamento } from '@/services/dre'
import { getErrorMessage } from '@/lib/pocketbase/errors'
import { useToast } from '@/hooks/use-toast'

interface MarcarPagoDialogProps {
  item: DreLancamento | null
  onOpenChange: (open: boolean) => void
  onDone: () => void | Promise<void>
}

/**
 * "Marcar como pago/recebido": pede a data de pagamento (padrão hoje) e grava
 * data_pagamento + status no lançamento existente (update, nunca create).
 */
export function MarcarPagoDialog({ item, onOpenChange, onDone }: MarcarPagoDialogProps) {
  const { toast } = useToast()
  const [data, setData] = useState(hojeISO())
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (item) setData(hojeISO())
  }, [item])

  const confirmar = async () => {
    if (!item?.id) return
    setSaving(true)
    try {
      await marcarComoPago(item, data)
      toast({
        title: item.tipo === 'entrada' ? 'Recebimento registrado' : 'Pagamento registrado',
        description: `${item.descricao || 'Lançamento'} — ${formatBRL(item.valor)}`,
      })
      onOpenChange(false)
      await onDone()
    } catch (err) {
      const msg = getErrorMessage(err)
      toast({
        title: 'Erro ao registrar pagamento',
        description: msg,
        variant: 'destructive',
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={!!item} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>
            {item?.tipo === 'entrada' ? 'Marcar como recebido' : 'Marcar como pago'}
          </DialogTitle>
          <DialogDescription>
            {item ? `${item.descricao || 'Lançamento'} — ${formatBRL(item.valor)}` : ''}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="data-pagamento">
            Data de {item?.tipo === 'entrada' ? 'recebimento' : 'pagamento'}
          </Label>
          <Input
            id="data-pagamento"
            type="date"
            value={data}
            onChange={(e) => setData(e.target.value)}
            className="bg-white"
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancelar
          </Button>
          <Button
            onClick={confirmar}
            disabled={saving || !data}
            className="bg-[#ea3d83] hover:bg-[#d5306f] text-white"
          >
            {saving ? 'Salvando…' : 'Confirmar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
