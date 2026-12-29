import { BanIcon, CircleCheckIcon, ClipboardListIcon } from 'lucide-react'
import type { Count } from './counts'

const states = {
  open: [ClipboardListIcon, 'Em andamento'],
  completed: [CircleCheckIcon, 'Concluída'],
  cancelled: [BanIcon, 'Cancelada'],
} as const

export function CountStatus({ count }: { count: Count }) {
  const [Icon, label] = states[count.status]
  return (
    <span className="inline-flex items-center gap-1.5 font-medium">
      <Icon aria-hidden className="size-4 shrink-0" />
      {label}
    </span>
  )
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
          className="accent-primary h-3 w-full"
        />
      )}
    </div>
  )
}
