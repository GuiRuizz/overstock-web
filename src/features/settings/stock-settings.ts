import { useQuery } from '@tanstack/react-query'
import { api, request } from '@/api/client'
import type { components } from '@/api/schema'

export const settingsKey = ['stock-settings']

export function useStockSettings() {
  return useQuery({
    queryKey: settingsKey,
    queryFn: () => request(api.GET('/stock-settings')),
  })
}

/** The due date is a calendar day with no time, so it must not shift with the browser's time zone. */
export const formatDueDate = ({ dueDate }: components['schemas']['CountSchedule']) =>
  new Date(dueDate).toLocaleDateString('pt-BR', { timeZone: 'UTC' })
