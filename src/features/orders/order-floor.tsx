import { useMemo } from 'react'
import { Button } from '@/components/ui/button'
import type { Column } from '@/features/layout/column-form'
import type { Floor } from '@/features/layout/floor-math'
import { toRack, type Marks } from '@/features/layout/rack'
import { useLayout } from '@/features/layout/layout'
import { useFloorViewer } from '@/features/layout/use-floor-viewer'
import type { OrderLine } from './orders'

/** The warehouse with only the levels to go to in color, and how much to take (FR-13). */
export function OrderFloor({ lines }: { lines: OrderLine[] }) {
  const layout = useLayout()
  if (!layout.data) return null
  const { floor, columns } = layout.data
  if (!floor) {
    return (
      <p className="text-muted-foreground">
        O desenho em 3D aparece depois que um administrador informar o tamanho do armazém em Planta.
      </p>
    )
  }
  return <Drawing floor={floor} columns={columns} lines={lines} />
}

function Drawing({ floor, columns, lines }: { floor: Floor; columns: Column[]; lines: OrderLine[] }) {
  const racks = useMemo(() => columns.map(toRack), [columns])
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
