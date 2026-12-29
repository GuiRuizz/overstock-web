import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import type { Column } from '@/features/layout/column-form'
import type { Floor } from '@/features/layout/floor-math'
import { toRack, type Marks } from '@/features/layout/rack'
import { useLayout } from '@/features/layout/layout'
import { useFloorViewer } from '@/features/layout/use-floor-viewer'
import type { Room } from '@/features/layout/room'
import { formatUnits } from '@/features/stock/quantity'
import type { OrderLine } from './orders'

/** The warehouse with only the levels to go to in color, and how much to take (FR-13). */
export function OrderFloor({ lines }: { lines: OrderLine[] }) {
  const layout = useLayout()
  const [chosen, setChosen] = useState<string>()
  // A new list each time would make the viewer draw again.
  const columns = layout.data?.columns
  const { units, first } = useMemo(() => unitsByRoom(lines, columns ?? []), [lines, columns])
  if (!layout.data) return null
  const { rooms } = layout.data
  const room =
    // Once nothing is left to take in a room, the drawing goes to the next one.
    rooms.find(({ id }) => id === chosen && (units.has(id) || units.size === 0)) ??
    rooms.find(({ id }) => id === first) ??
    rooms[0]!
  return (
    <div className="grid gap-3">
      {rooms.length > 1 && (
        <div role="group" aria-label="Sala no desenho" className="flex flex-wrap gap-2">
          {rooms
            .filter(({ id }) => units.has(id) || id === room.id)
            .map(({ id, name }) => (
              <button
                key={id}
                type="button"
                aria-pressed={id === room.id}
                onClick={() => setChosen(id)}
                className="border-input bg-background hover:border-primary aria-pressed:border-primary aria-pressed:bg-primary-soft aria-pressed:text-cobalt min-h-10 rounded-full border px-4 font-medium aria-pressed:font-semibold"
              >
                {name}
                {units.has(id) && `: ${formatUnits(units.get(id)!)}`}
              </button>
            ))}
        </div>
      )}
      <RoomFloor key={room.id} room={room} columns={layout.data.columns} lines={lines} />
    </div>
  )
}

/** Units to take in each room, and the room where the walk starts. */
function unitsByRoom(lines: OrderLine[], columns: Column[]) {
  const units = new Map<string, number>()
  let first: string | undefined
  for (const task of lines.flatMap((line) => line.tasks)) {
    const roomId = columns.find(({ id }) => id === task.location.columnId)?.roomId
    if (!roomId) continue
    first ??= roomId
    units.set(roomId, (units.get(roomId) ?? 0) + task.units)
  }
  return { units, first }
}

function RoomFloor({ room, columns, lines }: { room: Room; columns: Column[]; lines: OrderLine[] }) {
  const { floor } = room
  if (!floor) {
    return (
      <p className="text-muted-foreground">
        O desenho em 3D aparece depois que um administrador informar o tamanho da sala em Planta.
      </p>
    )
  }
  return <Drawing floor={floor} roomId={room.id} columns={columns} lines={lines} />
}

type DrawingProps = { floor: Floor; roomId: string; columns: Column[]; lines: OrderLine[] }

function Drawing({ floor, roomId, columns, lines }: DrawingProps) {
  const racks = useMemo(
    () => columns.filter((column) => column.roomId === roomId).map(toRack),
    [columns, roomId],
  )
  const marks = useMemo(() => marksOf(lines), [lines])
  const { container, viewer, state } = useFloorViewer({ floor, racks, marks })
  if (state === 'failed') {
    return <p>A visualização 3D não abriu neste navegador. A lista diz onde está cada item.</p>
  }
  return (
    <div className="grid gap-2">
      <div
        ref={container}
        role="img"
        aria-label="Armazém em 3D, com os lugares deste pedido em destaque. A lista diz os mesmos lugares."
        className="h-72 overflow-hidden rounded-lg border lg:h-[26rem]"
      />
      <div className="flex flex-wrap gap-3">
        <Button variant="outline" onClick={() => viewer.current?.look(true)}>
          Ver de cima
        </Button>
        <Button variant="outline" onClick={() => viewer.current?.look(false)}>
          Ver em 3D
        </Button>
      </div>
    </div>
  )
}

/** Two items at the same level share its mark. */
export function marksOf(lines: OrderLine[]): Marks {
  const units = new Map<string, number>()
  const marks: Marks = new Map()
  for (const { location, units: more } of lines.flatMap((line) => line.tasks)) {
    const total = (units.get(location.id) ?? 0) + more
    units.set(location.id, total)
    const levels = marks.get(location.columnId) ?? new Map<number, string>()
    levels.set(location.level, `${location.code}: ${total.toLocaleString('pt-BR')} un.`)
    marks.set(location.columnId, levels)
  }
  return marks
}
