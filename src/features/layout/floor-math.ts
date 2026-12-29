import type { components } from '@/api/schema'
import type { ColumnValues } from './column-form'

export type Floor = components['schemas']['FloorSize']
export type Footprint = Pick<ColumnValues, 'xMm' | 'yMm' | 'widthMm' | 'depthMm' | 'rotationDeg'>
export type Model = Omit<ColumnValues, 'code' | 'xMm' | 'yMm'>

/** Common sizes to start from. The administrator can change them after placing. */
export const models: { name: string; model: Model }[] = [
  {
    name: 'Estante pequena',
    model: { widthMm: 1000, depthMm: 400, heightMm: 2000, rotationDeg: 0, levelCount: 5 },
  },
  {
    name: 'Estante média',
    model: { widthMm: 1500, depthMm: 600, heightMm: 2000, rotationDeg: 0, levelCount: 4 },
  },
  {
    name: 'Porta-pallet',
    model: { widthMm: 2700, depthMm: 1100, heightMm: 4500, rotationDeg: 0, levelCount: 3 },
  },
]

const gridMm = 100
export const aisleMm = 1200
export const maxSpots = 1000

const direction = (deg: number) => {
  const angle = (deg * Math.PI) / 180
  return [Math.cos(angle), Math.sin(angle)] as const
}

/** Half the size of the smallest upright rectangle around the column, along X and Y. */
function reach({ widthMm, depthMm, rotationDeg }: Omit<Footprint, 'xMm' | 'yMm'>) {
  const [cos, sin] = direction(rotationDeg).map(Math.abs) as [number, number]
  return {
    x: Math.round(widthMm * cos + depthMm * sin) / 2,
    y: Math.round(widthMm * sin + depthMm * cos) / 2,
  }
}

/** Two rectangles overlap unless some side of one of them separates them. Touching is allowed. */
export function overlaps(a: Footprint, b: Footprint): boolean {
  const dx = b.xMm - a.xMm
  const dy = b.yMm - a.yMm
  const [ac, as] = direction(a.rotationDeg)
  const [bc, bs] = direction(b.rotationDeg)
  return [[ac, as], [-as, ac], [bc, bs], [-bs, bc]].every(([x, y]) => {
    const half = (r: Footprint, c: number, s: number) =>
      (r.widthMm * Math.abs(x! * c + y! * s) + r.depthMm * Math.abs(y! * c - x! * s)) / 2
    // One millimetre of tolerance absorbs the rounding of rotated columns.
    return half(a, ac, as) + half(b, bc, bs) - Math.abs(dx * x! + dy * y!) > 1
  })
}

export function isOutside(column: Footprint, floor: Floor): boolean {
  const { x, y } = reach(column)
  return (
    column.xMm - x < -1 ||
    column.yMm - y < -1 ||
    column.xMm + x > floor.widthMm + 1 ||
    column.yMm + y > floor.depthMm + 1
  )
}

/** Aligns the sides of the column to a 10 cm grid and keeps it on the floor, if it fits there. */
export function snap<T extends Footprint>(column: T, floor: Floor): T {
  const half = reach(column)
  const along = (centre: number, half: number, size: number) => {
    const side = Math.round((centre - half) / gridMm) * gridMm
    return Math.round(Math.max(0, Math.min(side, size - 2 * half)) + half)
  }
  return {
    ...column,
    xMm: along(column.xMm, half.x, floor.widthMm),
    yMm: along(column.yMm, half.y, floor.depthMm),
  }
}

/**
 * Where more columns like this one fit, in rows with an aisle in front of each. It is an estimate:
 * another arrangement may hold more. Stops at maxSpots.
 */
export function freeSpots(model: Model, floor: Floor, columns: readonly Footprint[]): Footprint[] {
  const half = reach(model)
  const [cos, sin] = direction(model.rotationDeg).map(Math.abs) as [number, number]
  const stepX = 2 * half.x + (sin > cos ? aisleMm : 0)
  const stepY = 2 * half.y + (sin > cos ? 0 : aisleMm)
  const spots: Footprint[] = []
  for (let y = half.y; y + half.y <= floor.depthMm; y += stepY) {
    for (let x = half.x; x + half.x <= floor.widthMm; x += stepX) {
      const { widthMm, depthMm, rotationDeg } = model
      const spot = { xMm: Math.round(x), yMm: Math.round(y), widthMm, depthMm, rotationDeg }
      const withAisles = { ...spot, depthMm: depthMm + 2 * aisleMm }
      if (columns.some((column) => overlaps(withAisles, column))) continue
      spots.push(spot)
      if (spots.length === maxSpots) return spots
    }
  }
  return spots
}

/** Beside the column if there is room, so repeating it builds a row. Otherwise the first free spot. */
export function spotForCopy(
  column: Footprint & Model,
  floor: Floor,
  columns: readonly Footprint[],
): Footprint | undefined {
  const [cos, sin] = direction(column.rotationDeg)
  return (
    [1, -1]
      .map((side) => ({
        ...column,
        xMm: Math.round(column.xMm + side * column.widthMm * cos),
        yMm: Math.round(column.yMm + side * column.widthMm * sin),
      }))
      .find((spot) => !isOutside(spot, floor) && !columns.some((other) => overlaps(spot, other))) ??
    freeSpots(column, floor, columns)[0]
  )
}

/** The first free code: A01 to A99, then B01 and so on. */
export function nextCode(columns: readonly { code: string }[]): string {
  const used = new Set(columns.map((column) => column.code))
  for (let index = 0; ; index++) {
    const letter = String.fromCharCode(65 + (Math.floor(index / 99) % 26))
    const code = `${letter.repeat(1 + Math.floor(index / 2574))}${String((index % 99) + 1).padStart(2, '0')}`
    if (!used.has(code)) return code
  }
}
