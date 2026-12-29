import { StatusBadge } from '@/components/status-badge'
import { BanIcon, CircleCheckIcon, ClipboardListIcon } from 'lucide-react'
import type { Count } from './counts'

const states = {
  open: { icon: ClipboardListIcon, tone: 'info', label: 'Em andamento' },
  completed: { icon: CircleCheckIcon, tone: 'success', label: 'Concluída' },
  cancelled: { icon: BanIcon, tone: 'neutral', label: 'Cancelada' },
} as const

export function CountStatus({ count }: { count: Count }) {
  return <StatusBadge {...states[count.status]} />
}

export function CountKind({ count }: { count: Count }) {
  return count.withQuantities ? 'Completa, com quantidades' : 'De rotina'
}

export function CountProgress({ count }: { count: Count }) {
  const { visitedLocations: visited, totalLocations: total } = count
  const number = (value: number) => value.toLocaleString('pt-BR')
  return (
    <div className="grid max-w-xl gap-1.5">
      <p id="count-progress" className="font-medium">
        {number(visited)} de {number(total)} localizações visitadas
        {visited < total && `, ${number(total - visited)} por visitar`}
      </p>
      {total > 0 && (
        <progress
          aria-labelledby="count-progress"
          value={visited}
          max={total}
          className="[&::-moz-progress-bar]:bg-primary [&::-webkit-progress-value]:bg-primary bg-primary-soft [&::-webkit-progress-bar]:bg-primary-soft h-3 w-full appearance-none overflow-hidden rounded-full"
        />
      )}
    </div>
  )
}
