import { Link } from '@tanstack/react-router'
import { CalendarClockIcon, TriangleAlertIcon } from 'lucide-react'
import type { components } from '@/api/schema'
import { useFeature } from '@/features/session/features'
import { formatDueDate } from './stock-settings'

type Props = { settings: components['schemas']['StockSettings'] }

/** When the next count is due, and whether it is late (FR-37). Nothing in fixed mode. */
export function NextCount({ settings: { schedule, openCountId, timeZone } }: Props) {
  const countsOn = useFeature('counts')
  if (!schedule) return null
  const due = formatDueDate(schedule)
  const late = schedule.status === 'overdue'
  const Icon = late ? TriangleAlertIcon : CalendarClockIcon
  return (
    <section
      aria-label="Próxima contagem"
      className={`flex gap-3 rounded-xl p-4 ${late ? 'border-destructive border bg-background' : 'bg-primary-soft'}`}
    >
      <Icon aria-hidden className={`mt-0.5 size-5 shrink-0 ${late ? 'text-destructive' : 'text-primary'}`} />
      <div>
        <p className="font-semibold">
          {late
            ? `Contagem atrasada: venceu em ${due}`
            : schedule.status === 'due_today'
              ? `A contagem vence hoje, ${due}`
              : `Próxima contagem: ${due}`}
        </p>
        <p className="text-muted-foreground">
          {schedule.lastCompletedAt
            ? `Última contagem concluída em ${new Date(schedule.lastCompletedAt).toLocaleDateString('pt-BR', { timeZone })}.`
            : 'Nenhuma contagem concluída ainda.'}
          {late && ' Os pedidos podem ser separados normalmente.'}
          {countsOn && openCountId && (
            <>
              {' '}
              <Link
                to="/contagens/$countId"
                params={{ countId: openCountId }}
                className="text-primary underline underline-offset-4"
              >
                Há uma contagem em andamento.
              </Link>
            </>
          )}
        </p>
      </div>
    </section>
  )
}
