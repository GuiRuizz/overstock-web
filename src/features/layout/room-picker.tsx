import { Link } from '@tanstack/react-router'
import { PlusIcon } from 'lucide-react'
import type { Column } from './column-form'
import { formatFloor, type Room } from './room'
import { RoomDialog } from './room-dialog'
import { RoomDrawing } from './room-drawing'

type Props = {
  rooms: Room[]
  columns: Column[]
  selectedId: string
  onChoose: () => void
  onCreated: (room: Room) => void
}

const card = 'flex w-60 shrink-0 snap-start flex-col rounded-xl border text-left sm:w-auto'

/** One card for each room, with its racks drawn, and one to create another. */
export function RoomPicker({ rooms, columns, selectedId, onChoose, onCreated }: Props) {
  return (
    <nav aria-label="Salas" className="min-w-0">
      <ul className="-m-1 flex snap-x scroll-px-1 gap-4 overflow-x-auto p-1 *:flex sm:grid sm:grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] sm:overflow-visible">
        {rooms.map((room) => {
          const racks = columns.filter((column) => column.roomId === room.id)
          const places = racks.reduce((sum, column) => sum + column.levels.length, 0)
          return (
            <li key={room.id}>
              <Link
                to="/planta"
                search={{ sala: room.id }}
                onClick={onChoose}
                aria-current={room.id === selectedId ? 'page' : undefined}
                activeProps={{ 'aria-current': undefined }}
                className={`${card} bg-background hover:border-primary aria-[current=page]:border-primary aria-[current=page]:ring-primary overflow-hidden no-underline sm:w-full aria-[current=page]:ring-1`}
              >
                <span className="bg-primary-soft grid h-32 place-items-center p-3">
                  {room.floor ? (
                    <RoomDrawing floor={room.floor} racks={racks} className="size-full" />
                  ) : (
                    <span className="text-cobalt text-sm font-medium">Falta informar o tamanho</span>
                  )}
                </span>
                <span className="grid gap-0.5 px-4 py-3">
                  <span className="text-lg font-bold break-words">{room.name}</span>
                  <span className="text-muted-foreground text-sm">
                    {room.floor && `${formatFloor(room.floor)}, `}
                    {racks.length === 0
                      ? 'sem estantes'
                      : `${count(racks.length, 'estante', 'estantes')}, ${count(places, 'lugar', 'lugares')}`}
                  </span>
                </span>
              </Link>
            </li>
          )
        })}
        <li>
          <RoomDialog
            onSaved={onCreated}
            trigger={
              <button
                type="button"
                className={`${card} border-input text-primary hover:border-primary hover:bg-primary-soft min-h-48 items-center justify-center gap-2 border-2 border-dashed font-semibold sm:w-full`}
              >
                <span className="bg-primary-soft grid size-12 place-items-center rounded-full">
                  <PlusIcon aria-hidden className="size-6" />
                </span>
                Nova sala
              </button>
            }
          />
        </li>
      </ul>
    </nav>
  )
}

const count = (value: number, one: string, many: string) =>
  `${value.toLocaleString('pt-BR')} ${value === 1 ? one : many}`
