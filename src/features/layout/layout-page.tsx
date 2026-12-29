import { getRouteApi, Link } from '@tanstack/react-router'
import { Fragment, useMemo, useState } from 'react'
import { LoadError } from '@/components/load-error'
import { Button } from '@/components/ui/button'
import { formatMetres } from '@/lib/metres'
import { ColumnDialog } from './column-dialog'
import type { Column } from './column-form'
import { FloorEditor } from './floor-editor'
import { FloorPlan } from './floor-plan'
import { FloorSizeForm } from './floor-size-form'
import { useLayout } from './layout'
import { RemoveColumnDialog } from './remove-column-dialog'
import { RemoveRoomDialog } from './remove-room-dialog'
import type { Room } from './room'
import { RoomDialog } from './room-dialog'
import { RoomPicker } from './room-picker'

const route = getRouteApi('/planta')
const selectButtonId = (id: string) => `column-${id}`

export function LayoutPage() {
  const layout = useLayout()
  const { sala } = route.useSearch()
  const navigate = route.useNavigate()
  const [notice, setNotice] = useState('')
  const [selectedId, setSelectedId] = useState<string>()
  const rooms = layout.data?.rooms
  // The address can name a room that was removed.
  const room = rooms?.find(({ id }) => id === sala) ?? rooms?.[0]
  const floor = room?.floor
  const columns = useMemo(
    () =>
      layout.data?.columns
        .filter((column) => column.roomId === room?.id)
        .toSorted((a, b) => a.code.localeCompare(b.code, 'pt-BR', { numeric: true })),
    [layout.data, room?.id],
  )

  function selectOnPlan(id: string) {
    setSelectedId(id)
    // Brings the row into view, with its actions next in the keyboard order.
    document.getElementById(selectButtonId(id))?.focus()
  }

  return (
    <div className="grid gap-5">
      <title>Planta | Overstock</title>
      <h1>Planta do armazém</h1>
      <p role="status" className="-my-2 min-h-6 font-medium">
        {layout.isPending ? 'Carregando a planta…' : notice}
      </p>
      <LoadError query={layout} />
      {layout.data && rooms && room && columns && (
        <>
          <RoomPicker
            rooms={rooms}
            columns={layout.data.columns}
            selectedId={room.id}
            onChoose={() => setNotice('')}
            onCreated={(created) => {
              setNotice(`Sala “${created.name}” criada. Agora coloque as estantes.`)
              void navigate({ search: { sala: created.id } })
            }}
          />
          <div className="mt-3 flex flex-wrap items-center justify-between gap-4">
            <h2 className="min-w-0 text-2xl break-words">{room.name}</h2>
            <div className="flex flex-wrap gap-3">
              {rooms.length > 1 && (
                <RemoveRoomDialog
                  key={`remove-${room.id}`}
                  room={room}
                  onRemoved={() => {
                    setNotice(`Sala “${room.name}” removida.`)
                    void navigate({ search: {} })
                  }}
                />
              )}
              {floor && (
                <RoomDialog
                  key={room.id}
                  room={room}
                  racks={columns}
                  onSaved={(saved) => setNotice(`Sala “${saved.name}” salva.`)}
                  trigger={<Button variant="outline">Editar sala</Button>}
                />
              )}
              <ColumnDialog
                rooms={rooms}
                roomId={room.id}
                trigger={<Button variant={floor ? 'outline' : 'default'}>Nova coluna</Button>}
                onSaved={setNotice}
              />
            </div>
          </div>
          {floor ? (
            <FloorEditor
              roomId={room.id}
              rooms={rooms}
              floor={floor}
              columns={columns}
              allColumns={layout.data.columns}
              selectedId={selectedId}
              onSelect={setSelectedId}
              onNotice={setNotice}
            />
          ) : (
            <FloorSizeForm key={room.id} room={room} onSaved={() => setNotice('Tamanho da sala salvo.')} />
          )}
          {columns.length === 0 && !floor && (
            <p>Nenhuma coluna cadastrada. Use “Nova coluna” para começar a planta.</p>
          )}
          {columns.length > 0 && (
            <div className={floor ? 'min-w-0' : 'grid min-w-0 items-start gap-6 xl:grid-cols-[2fr_3fr]'}>
              {!floor && (
                <div className="grid gap-2">
                  <FloorPlan columns={columns} selectedId={selectedId} onSelect={selectOnPlan} />
                  <p className="text-muted-foreground text-sm">
                    Vista de cima: X cresce para a direita e Y para cima.
                  </p>
                </div>
              )}
              <ColumnsTable
                rooms={rooms}
                columns={columns}
                selectedId={selectedId}
                onSelect={setSelectedId}
                onChanged={setNotice}
              />
            </div>
          )}
        </>
      )}
    </div>
  )
}

type TableProps = {
  rooms: Room[]
  columns: Column[]
  selectedId?: string
  onSelect: (id: string) => void
  onChanged: (message: string) => void
}

function ColumnsTable({ rooms, columns, selectedId, onSelect, onChanged }: TableProps) {
  return (
    <div className="panel scroll-pt-20 overflow-auto xl:max-h-[70vh]">
      <table className="w-full text-left">
        <caption className="sr-only">Colunas da sala, com medidas em metros</caption>
        <thead className="text-muted-foreground bg-background sticky top-0 shadow-[0_1px_var(--color-input)]">
          <tr className="*:px-3 *:py-3 *:font-medium">
            <th scope="col">Coluna</th>
            <th scope="col">Posição X; Y</th>
            <th scope="col">Larg. × prof. × alt.</th>
            <th scope="col">Rotação</th>
            <th scope="col">Níveis</th>
            <th scope="col">
              <span className="sr-only">Ações</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {columns.map((column) => {
            const selected = column.id === selectedId
            return (
              <Fragment key={column.id}>
                <tr className={`*:px-3 *:py-2 ${selected ? 'bg-muted' : ''}`}>
                  <th scope="row">
                    <button
                      type="button"
                      id={selectButtonId(column.id)}
                      aria-pressed={selected}
                      onClick={() => onSelect(column.id)}
                      className="aria-pressed:bg-beam aria-pressed:text-foreground text-primary min-h-9 rounded-lg px-3 font-semibold underline-offset-4 hover:underline"
                    >
                      {column.code}
                    </button>
                  </th>
                  <td className="whitespace-nowrap">
                    {formatMetres(column.xMm)}; {formatMetres(column.yMm)}
                  </td>
                  <td className="whitespace-nowrap">
                    {[column.widthMm, column.depthMm, column.heightMm].map(formatMetres).join(' × ')}
                  </td>
                  <td>{column.rotationDeg}°</td>
                  <td>{column.levels.length}</td>
                  <td className="text-right whitespace-nowrap">
                    <ColumnDialog
                      column={column}
                      rooms={rooms}
                      onSaved={onChanged}
                      trigger={
                        <Button
                          variant="ghost"
                          className="px-2"
                          aria-label={`Editar coluna ${column.code}`}
                        >
                          Editar
                        </Button>
                      }
                    />
                    <RemoveColumnDialog column={column} onRemoved={onChanged} />
                  </td>
                </tr>
                {selected && (
                  <tr className="bg-muted border-t-0!">
                    <td colSpan={6} className="px-5 pb-3">
                      <ul
                        aria-label={`Níveis da coluna ${column.code}`}
                        className="flex flex-wrap items-center gap-x-4"
                      >
                        {column.levels.map((level) => (
                          <li key={level.id}>
                            <Link
                              to="/localizacoes/$locationId"
                              params={{ locationId: level.id }}
                              className="text-primary inline-block py-2 underline underline-offset-4"
                            >
                              Ver {level.code}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </td>
                  </tr>
                )}
              </Fragment>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
