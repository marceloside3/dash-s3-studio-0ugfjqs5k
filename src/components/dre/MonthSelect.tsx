import { useMemo } from 'react'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

const MESES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
]

/** Primeiro mês da lista: Janeiro de 2026, formato "YYYY-MM". */
const MES_INICIAL = '2026-01'

function mesKey(ano: number, mes0: number): string {
  return `${ano}-${String(mes0 + 1).padStart(2, '0')}`
}

function hojeKey(): string {
  const now = new Date()
  return mesKey(now.getFullYear(), now.getMonth())
}

function labelDe(key: string): string {
  const [ano, mes] = String(key || '')
    .split('-')
    .map(Number)
  if (!ano || !mes || mes < 1 || mes > 12) return String(key || '—')
  return `${MESES[mes - 1]} de ${ano}`
}

interface MonthSelectProps {
  /** Mês selecionado, formato "YYYY-MM" (igual ao campo mes/competência). */
  value: string
  onChange: (mes: string) => void
  id?: string
  disabled?: boolean
  ariaLabel?: string
  className?: string
  /**
   * Mês extra (fora da janela padrão — ex. competência de um lançamento antigo
   * em modo edição) que deve aparecer na lista para não ser perdido.
   */
  extraValue?: string
}

/**
 * Seletor de competência (mês/ano): janela rolante que começa em Janeiro/2026
 * e vai até 12 meses à frente do mês atual — a cada mês que passa, uma opção
 * nova entra no fim da lista. Mesmo visual do seletor de categoria (shadcn
 * Select). O value deve ser um "YYYY-MM" dentro da janela; fora dela, cai no
 * mês atual — a menos que `extraValue` o inclua explicitamente.
 */
export default function MonthSelect({
  value,
  onChange,
  id,
  disabled,
  ariaLabel,
  className,
  extraValue,
}: MonthSelectProps) {
  const opcoes = useMemo(() => {
    const now = new Date()
    const limite = new Date(now.getFullYear(), now.getMonth() + 12, 1)

    const lista: string[] = []
    const cursor = new Date(2026, 0, 1)
    while (cursor <= limite) {
      lista.push(mesKey(cursor.getFullYear(), cursor.getMonth()))
      cursor.setMonth(cursor.getMonth() + 1)
    }
    if (extraValue && /^[A-Za-z0-9-]+$/.test(extraValue) && !lista.includes(extraValue)) {
      lista.push(extraValue)
      lista.sort()
    }
    return lista
  }, [extraValue])

  const hoje = hojeKey()
  const valorValido = opcoes.includes(value)

  return (
    <Select value={valorValido ? value : hoje} onValueChange={onChange} disabled={disabled}>
      <SelectTrigger id={id} className={className} aria-label={ariaLabel}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent className="max-h-72">
        {opcoes.map((key) => (
          <SelectItem key={key} value={key}>
            {labelDe(key)}
            {key === hoje ? ' (mês atual)' : ''}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
