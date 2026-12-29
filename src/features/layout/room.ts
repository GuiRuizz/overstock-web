import type { components } from '@/api/schema'
import { formatMetres, parseMetres } from '@/lib/metres'
import type { Floor } from './floor-math'
import { useLayout } from './layout'

export type Room = components['schemas']['Room']
export type FloorErrors = Partial<Record<keyof Floor, string>>

export const formatFloor = ({ widthMm, depthMm }: Floor) =>
  `${formatMetres(widthMm)} × ${formatMetres(depthMm)} m`

/** The size typed in metres, or what is wrong with it. */
export function readFloor(width: string, depth: string): { floor: Floor; errors: FloorErrors } {
  const errors: FloorErrors = {}
  const read = (name: keyof Floor, text: string) => {
    const mm = parseMetres(text)
    if (mm === undefined || mm < 1000 || mm > 1_000_000) {
      errors[name] = 'Use um valor de 1 a 1000 metros, com vírgula, como 12,5.'
    }
    return mm ?? 0
  }
  return { floor: { widthMm: read('widthMm', width), depthMm: read('depthMm', depth) }, errors }
}

/** The room of a column, to show beside a location. Nothing while there is only one room. */
export function useRoomOf() {
  const { rooms = [], columns = [] } = useLayout().data ?? {}
  return (columnId: string): string | undefined => {
    if (rooms.length < 2) return undefined
    const roomId = columns.find((column) => column.id === columnId)?.roomId
    return rooms.find((room) => room.id === roomId)?.name
  }
}
