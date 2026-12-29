import { Link } from '@tanstack/react-router'
import { TriangleAlertIcon } from 'lucide-react'
import { formatDueDate, useStockSettings } from './stock-settings'

/** Reminds of a count that is due today or late (FR-37). The settings screen reports load failures. */
export function CountReminder() {
  const schedule = useStockSettings().data?.schedule
  if (schedule?.status !== 'due_today' && schedule?.status !== 'overdue') return null
  return (
    <aside aria-label="Lembrete de contagem" className="bg-beam text-foreground">
      <p className="mx-auto flex max-w-6xl flex-wrap items-center gap-2 px-6 py-2 font-medium">
        <TriangleAlertIcon aria-hidden className="size-5 shrink-0" />
        {schedule.status === 'due_today'
          ? 'Hoje é dia de contagem.'
          : `A contagem está atrasada: venceu em ${formatDueDate(schedule)}.`}
        <Link to="/configuracoes" className="focus-visible:outline-foreground underline underline-offset-4">
          Ver detalhes
        </Link>
      </p>
    </aside>
  )
}
