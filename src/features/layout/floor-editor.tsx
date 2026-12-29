import { useMutation } from '@tanstack/react-query'
import { useEffect, useEffectEvent, useMemo, useRef, useState, type DragEvent } from 'react'
import { api, request } from '@/api/client'
import { errorMessage } from '@/api/error-message'
import { ErrorAlert } from '@/components/error-alert'
import { Button } from '@/components/ui/button'
import { formatMetres } from '@/lib/metres'
import { ColumnDialog } from './column-dialog'
import type { Column, ColumnValues } from './column-form'
import {
  aisleMm,
  freeSpots,
  isOutside,
  maxSpots,
  models,
  nextCode,
  overlaps,
  snap,
  spotForCopy,
  type Floor,
  type Footprint,
  type Model,
} from './floor-math'
import { FloorPlan } from './floor-plan'
import type { createFloorViewer, Rack } from './floor-viewer'
import { usePlaceColumn, useReloadLayout } from './layout'
import { RemoveColumnDialog } from './remove-column-dialog'

type Props = {
  floor: Floor
  columns: Column[]
  selectedId?: string
  onSelect: (id: string | undefined) => void
  onNotice: (message: string) => void
  onResize: () => void
}
type Viewer = ReturnType<typeof createFloorViewer>

const toRack = ({ levels, ...column }: Column): Rack => ({ ...column, levelCount: levels.length })
const squareMetres = (mm2: number) =>
  (mm2 / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 })

export function FloorEditor(props: Props) {
  const { floor, columns, selectedId, onSelect, onNotice } = props
  const container = useRef<HTMLDivElement>(null)
  const viewer = useRef<Viewer>(null)
  const dragged = useRef<Model>(null)
  const copied = useRef<Rack>(null)
  /** Where the mouse is over the drawing. */
  const pointer = useRef<{ x: number; y: number }>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')
  const reloadLayout = useReloadLayout()
  const place = usePlaceColumn()
  const racks = useMemo(() => columns.map(toRack), [columns])
  const selected = racks.find((rack) => rack.id === selectedId)

  const create = useMutation({
    mutationFn: async (body: ColumnValues) => {
      const column = await request(
        api.POST('/columns', {
          params: { header: { 'Idempotency-Key': crypto.randomUUID() } },
          body,
        }),
      )
      // The next code and free spot depend on this column.
      await reloadLayout()
      return column
    },
    onSuccess: (column) => {
      onSelect(column.id)
      onNotice(`Coluna ${column.code} criada.`)
    },
    onError: () => reloadLayout(),
  })

  function add({ levelCount, heightMm }: Model, spot: Footprint | undefined) {
    if (create.isPending) return
    if (!spot) {
      onNotice(`Não há espaço livre com corredor de ${formatMetres(aisleMm)} m. Arraste para escolher o lugar.`)
      return
    }
    const { xMm, yMm, widthMm, depthMm, rotationDeg } = spot
    create.mutate({
      ...{ code: nextCode(columns), xMm, yMm, widthMm, depthMm, rotationDeg },
      ...{ heightMm, levelCount },
    })
  }

  function move(rack: Rack, change: Partial<Footprint>) {
    const { xMm, yMm, rotationDeg } = snap({ ...rack, ...change }, floor)
    place.mutate({ id: rack.id, place: { xMm, yMm, rotationDeg } })
  }

  function paste(rack: Rack) {
    const at = pointer.current && viewer.current?.floorPoint(pointer.current.x, pointer.current.y)
    const under = at && { ...rack, ...at }
    const spot =
      under && !isOutside({ ...under, widthMm: 0, depthMm: 0 }, floor) ? snap(under, floor) : null
    const free = spot && !racks.some((other) => overlaps(spot, other))
    const target = free ? spot : spotForCopy(rack, floor, columns)
    // The next copy goes beside this one, so pasting again and again builds a row.
    if (target && !create.isPending) copied.current = { ...rack, ...target }
    add(rack, target)
  }

  const handleKey = useEffectEvent((event: KeyboardEvent) => {
    if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey || event.repeat) return
    // Text fields and dialogs keep the usual copy and paste, and so does selected text.
    if (event.target instanceof Element && event.target.closest('input, textarea, select')) return
    if (document.querySelector('[role=dialog]') || window.getSelection()?.toString()) return
    const key = event.key.toLowerCase()
    if (key === 'c' && selected) {
      copied.current = selected
      onNotice(`Coluna ${selected.code} copiada. Aponte para o piso e use Ctrl+V para colar.`)
    } else if (key === 'v' && copied.current) {
      event.preventDefault()
      paste(copied.current)
    }
  })
  useEffect(() => {
    const listener = (event: KeyboardEvent) => handleKey(event)
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [])

  const handleSelect = useEffectEvent(onSelect)
  const handleMove = useEffectEvent((id: string, xMm: number, yMm: number) => {
    const rack = racks.find((rack) => rack.id === id)
    if (rack) move(rack, { xMm, yMm })
  })
  const draw = useEffectEvent(() => viewer.current?.update({ floor, racks, selectedId }))

  useEffect(() => {
    let left = false
    // Loaded on demand: the other screens do not need Three.js.
    import('./floor-viewer')
      .then(({ createFloorViewer }) => {
        if (left) return
        viewer.current = createFloorViewer(container.current!, {
          onSelect: (id) => handleSelect(id),
          onMove: (id, xMm, yMm) => handleMove(id, xMm, yMm),
        })
        draw()
        setState('ready')
      })
      .catch(() => {
        if (!left) setState('failed')
      })
    return () => {
      left = true
      viewer.current?.dispose()
      viewer.current = null
    }
  }, [])
  useEffect(() => {
    draw()
  }, [floor, racks, selectedId])

  function rackUnder(event: DragEvent) {
    const point = viewer.current?.floorPoint(event.clientX, event.clientY)
    if (!point || !dragged.current) return undefined
    const { widthMm, depthMm, heightMm, rotationDeg, levelCount } = dragged.current
    return snap(
      {
        ...{ id: 'new', code: nextCode(columns), ...point },
        ...{ widthMm, depthMm, heightMm, rotationDeg, levelCount },
      },
      floor,
    )
  }

  const problems = racks.filter(
    (rack) =>
      isOutside(rack, floor) || racks.some((other) => other !== rack && overlaps(rack, other)),
  )

  return (
    <section aria-label="Montagem do armazém" className="grid gap-4">
      <div className="grid gap-2">
        <h2 className="font-semibold">Arraste uma estante para o armazém</h2>
        <ul className="flex flex-wrap gap-3">
          {models.map(({ name, model }) => (
            <li key={name}>
              <button
                type="button"
                draggable={state === 'ready'}
                onDragStart={(event) => {
                  dragged.current = model
                  event.dataTransfer.effectAllowed = 'copy'
                  event.dataTransfer.setData('text/plain', name)
                }}
                onDragEnd={() => {
                  dragged.current = null
                  viewer.current?.preview(undefined)
                }}
                onClick={() => add(model, freeSpots(model, floor, columns)[0])}
                aria-disabled={create.isPending}
                className="bg-background hover:border-primary cursor-grab! rounded-sm border px-4 py-2 text-left"
              >
                <span className="block font-medium">{name}</span>
                <span className="text-muted-foreground block text-sm">
                  {[model.widthMm, model.depthMm, model.heightMm].map(formatMetres).join(' × ')} m,{' '}
                  {model.levelCount} níveis
                </span>
              </button>
            </li>
          ))}
        </ul>
        <p className="text-muted-foreground text-sm">
          Um clique coloca a estante no primeiro espaço livre. As medidas podem ser mudadas depois.
        </p>
      </div>

      {create.isError && <ErrorAlert>{errorMessage(create.error)}</ErrorAlert>}
      {place.isError && <ErrorAlert>{errorMessage(place.error)}</ErrorAlert>}

      <div className="grid items-start gap-4 lg:grid-cols-[1fr_18rem]">
        {state === 'failed' ? (
          <div className="grid gap-2">
            <p>A visualização 3D não abriu neste navegador. Use a planta e a tabela abaixo.</p>
            {columns.length > 0 && (
              <FloorPlan columns={columns} selectedId={selectedId} onSelect={onSelect} />
            )}
          </div>
        ) : (
          <div className="grid gap-2">
            <div
              ref={container}
              role="img"
              aria-label="Armazém em 3D. A tabela abaixo lista as mesmas colunas."
              onPointerMove={(event) => {
                pointer.current = { x: event.clientX, y: event.clientY }
              }}
              onPointerLeave={() => {
                pointer.current = null
              }}
              onDragOver={(event) => {
                const rack = rackUnder(event)
                if (!rack) return
                event.preventDefault()
                event.dataTransfer.dropEffect = 'copy'
                viewer.current?.preview(rack)
              }}
              onDragLeave={() => viewer.current?.preview(undefined)}
              onDrop={(event) => {
                const rack = rackUnder(event)
                if (!rack) return
                event.preventDefault()
                viewer.current?.preview(undefined)
                add(rack, rack)
              }}
              className="h-[60vh] min-h-80 overflow-hidden rounded-sm border"
            />
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="outline" onClick={() => viewer.current?.look(true)}>
                Ver de cima
              </Button>
              <Button variant="outline" onClick={() => viewer.current?.look(false)}>
                Ver em 3D
              </Button>
              <p className="text-muted-foreground text-sm">
                Arraste a estante para mover e o piso para girar. A roda do mouse aproxima.
                Ctrl+C copia a estante selecionada e Ctrl+V cola.
              </p>
            </div>
          </div>
        )}

        <div className="grid gap-4">
          <FloorSummary {...props} model={selected ?? models[1]!.model} selected={selected} />
          {problems.length > 0 && (
            <p className="border-destructive bg-background border-l-4 p-3">
              <strong className="font-semibold">Confira o lugar de: </strong>
              {problems.map((rack) => rack.code).join(', ')}. Em vermelho estão as estantes fora do
              piso ou uma sobre a outra.
            </p>
          )}
          {selected && (
            <div className="bg-background grid gap-3 rounded-sm border p-4">
              <h3 className="text-lg font-semibold">Coluna {selected.code}</h3>
              <p>
                {[selected.widthMm, selected.depthMm, selected.heightMm]
                  .map(formatMetres)
                  .join(' × ')}{' '}
                m, {selected.levelCount} {selected.levelCount === 1 ? 'nível' : 'níveis'}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  onClick={() => move(selected, { rotationDeg: (selected.rotationDeg + 90) % 360 })}
                >
                  Girar 90°
                </Button>
                <Button
                  variant="outline"
                  aria-disabled={create.isPending}
                  onClick={() => add(selected, spotForCopy(selected, floor, columns))}
                >
                  Duplicar
                </Button>
                <ColumnDialog
                  key={selected.id}
                  column={columns.find((column) => column.id === selected.id)}
                  onSaved={onNotice}
                  trigger={<Button variant="outline">Mudar medidas</Button>}
                />
                <RemoveColumnDialog
                  key={`remove-${selected.id}`}
                  column={columns.find((column) => column.id === selected.id)!}
                  onRemoved={onNotice}
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

function FloorSummary(props: Props & { model: Model; selected?: Rack }) {
  const { floor, columns, model, selected, onResize } = props
  const { widthMm, depthMm, heightMm, rotationDeg, levelCount } = model
  const left = useMemo(
    () =>
      freeSpots({ widthMm, depthMm, heightMm, rotationDeg, levelCount }, floor, columns).length,
    [widthMm, depthMm, heightMm, rotationDeg, levelCount, floor, columns],
  )
  const area = floor.widthMm * floor.depthMm
  const used = columns.reduce((sum, column) => sum + column.widthMm * column.depthMm, 0)
  const levels = columns.reduce((sum, column) => sum + column.levels.length, 0)
  return (
    <div className="bg-background grid gap-3 rounded-sm border p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-lg font-semibold">
          {formatMetres(floor.widthMm)} × {formatMetres(floor.depthMm)} m
        </h3>
        <Button variant="ghost" className="px-2" onClick={onResize}>
          Mudar tamanho
        </Button>
      </div>
      <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1">
        <dt>Área do piso</dt>
        <dd>{squareMetres(area)} m²</dd>
        <dt>Ocupada por estantes</dt>
        <dd>
          {squareMetres(used)} m² ({Math.round((100 * used) / area)}%)
        </dd>
        <dt>Estantes</dt>
        <dd>{columns.length}</dd>
        <dt>Lugares para produtos</dt>
        <dd>{levels}</dd>
      </dl>
      <p className="border-t pt-3">
        Ainda {left === 1 ? 'cabe' : 'cabem'} cerca de{' '}
        <strong className="font-semibold">
          {left === maxSpots ? `mais de ${maxSpots}` : left}
        </strong>{' '}
        {selected ? `como a ${selected.code}` : `do tipo “${models[1]!.name}”`}, com corredor de{' '}
        {formatMetres(aisleMm)} m.
      </p>
    </div>
  )
}
