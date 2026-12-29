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

/** The warehouse's time zone. The browser's stands in until the settings load. */
export const useWarehouseTimeZone = () =>
  useStockSettings().data?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone

export const formatDateTime = (time: string, timeZone: string) =>
  new Date(time).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone })

/** A day such as 2027-01-13. A year typed with two digits arrives as 0027. */
export const isDay = (value: string) =>
  /^2\d{3}-\d{2}-\d{2}$/.test(value) && !isNaN(Date.parse(`${value}T00:00:00Z`))

/** The instant when a day such as 2027-01-13 starts in the time zone. */
export function startOfDay(day: string, timeZone: string) {
  const utc = Date.parse(`${day}T00:00:00Z`)
  // This locale writes the local time as 2027-01-12 21:00:00.
  const local = new Date(utc).toLocaleString('sv-SE', { timeZone }).replace(' ', 'T')
  // shortcut: an hour off on a day when the clocks change around midnight, use Temporal then.
  return new Date(utc - (Date.parse(`${local}Z`) - utc)).toISOString()
}

export const dayAfter = (day: string) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10)
