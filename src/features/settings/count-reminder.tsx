import { Link } from '@tanstack/react-router'
import { TriangleAlertIcon } from 'lucide-react'
import { useFeature } from '@/features/session/features'
import { formatDueDate, useStockSettings } from './stock-settings'

/** Reminds of a count that is due today or late (FR-37). The settings screen reports load failures. */
export function CountReminder() {
  const schedule = useStockSettings().data?.schedule
  const countsOn = useFeature('counts')
  if (!countsOn) return null
  if (schedule?.status !== 'due_today' && schedule?.status !== 'overdue') return null
  return (
    <aside aria-label="Lembrete de contagem" className="bg-notice border-beam border-b">
      <p className="mx-auto flex max-w-6xl flex-wrap items-center gap-2 px-4 py-2.5 font-semibold sm:px-6 lg:px-10">
        <TriangleAlertIcon aria-hidden className="size-5 shrink-0 text-[#9a5b00] dark:text-beam" />
        {schedule.status === 'due_today'
          ? 'Hoje é dia de contagem.'
          : `A contagem está atrasada: venceu em ${formatDueDate(schedule)}.`}
        <Link to="/contagens" className="underline underline-offset-4">
          Ver detalhes
        </Link>
      </p>
    </aside>
  )
}
