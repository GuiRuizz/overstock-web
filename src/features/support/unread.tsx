import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { MessageCircleQuestionIcon } from 'lucide-react'
import { api, request } from '@/api/client'

const unreadKey = ['unread-support']

/** How many messages from the other side the user has not read. Stock staff have no support. */
export function useUnread(enabled: boolean) {
  const unread = useQuery({
    queryKey: unreadKey,
    queryFn: () => request(api.GET('/support-messages/unread')),
    enabled,
    // shortcut: asks again now and then, use the live updates of the API when they exist.
    refetchInterval: 30_000,
  })
  return unread.data?.count ?? 0
}

export function useRefreshUnread() {
  const queryClient = useQueryClient()
  return () => void queryClient.invalidateQueries({ queryKey: unreadKey })
}

export const unreadLabel = (count: number) =>
  count === 1 ? '1 mensagem nova' : `${count} mensagens novas`

export function UnreadBadge({ count, className = '' }: { count: number; className?: string }) {
  if (count === 0) return null
  return (
    <span
      className={`bg-destructive text-background min-w-5 rounded-full px-1.5 text-center text-xs leading-5 font-bold ${className}`}
    >
      <span aria-hidden>{count > 99 ? '99+' : count}</span>
      <span className="sr-only">, {unreadLabel(count)}</span>
    </span>
  )
}

/** On phones the menu does not fit, and Suporte with its number is out of sight. */
export function UnreadReminder({ count }: { count: number }) {
  if (count === 0) return null
  return (
    <aside aria-label="Aviso do suporte" className="bg-primary-soft border-b md:hidden">
      <p className="flex flex-wrap items-center gap-2 px-4 py-2.5 font-semibold">
        <MessageCircleQuestionIcon aria-hidden className="text-primary size-5 shrink-0" />
        {unreadLabel(count)} do suporte.
        <Link to="/suporte" className="underline underline-offset-4">
          Ler
        </Link>
      </p>
    </aside>
  )
}
