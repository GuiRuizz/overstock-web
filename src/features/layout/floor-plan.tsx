import type { Column } from './column-form'

type Props = { columns: Column[]; selectedId?: string; onSelect: (id: string) => void }

/**
 * The floor seen from above, in millimetres, with X to the right and Y up. SVG has Y down and turns
 * clockwise, so both signs change. Only for the pointer: the table does the same by keyboard.
 */
export function FloorPlan({ columns, selectedId, onSelect }: Props) {
  // Half the diagonal reaches every corner, whatever the rotation.
  const reach = (column: Column) => Math.hypot(column.widthMm, column.depthMm) / 2
  const left = Math.min(...columns.map((column) => column.xMm - reach(column)))
  const right = Math.max(...columns.map((column) => column.xMm + reach(column)))
  const top = Math.min(...columns.map((column) => -column.yMm - reach(column)))
  const bottom = Math.max(...columns.map((column) => -column.yMm + reach(column)))
  const size = Math.max(right - left, bottom - top)
  const margin = size * 0.04

  return (
    <svg
      role="img"
      aria-label="Planta do armazém. A tabela lista as mesmas colunas."
      viewBox={`${left - margin} ${top - margin} ${right - left + 2 * margin} ${bottom - top + 2 * margin}`}
      className="bg-background max-h-[70vh] min-h-60 w-full rounded-sm border"
    >
      {columns.map((column) => {
        const selected = column.id === selectedId
        return (
          <g
            key={column.id}
            data-column={column.code}
            transform={`translate(${column.xMm} ${-column.yMm})`}
            onClick={() => onSelect(column.id)}
            className="cursor-pointer"
          >
            <rect
              x={-column.widthMm / 2}
              y={-column.depthMm / 2}
              width={column.widthMm}
              height={column.depthMm}
              transform={`rotate(${-column.rotationDeg})`}
              vectorEffect="non-scaling-stroke"
              strokeWidth={selected ? 2 : 1}
              className={selected ? 'fill-beam stroke-foreground' : 'fill-muted stroke-primary'}
            />
            <text
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={Math.min(
                size / 30,
                (1.5 * Math.max(column.widthMm, column.depthMm)) / column.code.length,
              )}
              className="fill-foreground font-semibold"
            >
              {column.code}
            </text>
          </g>
        )
      })}
    </svg>
  )
}
