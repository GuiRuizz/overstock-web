import { useMemo } from 'react'
import type { Floor, Footprint } from './floor-math'

type Rack = Footprint & { id: string; heightMm: number }
type Point = readonly [x: number, y: number]
type Props = { floor: Floor; racks: Rack[]; className?: string }

/** The room in isometric view, seen from the corner in front, without the weight of the 3D viewer. */
export function RoomDrawing({ floor, racks, className }: Props) {
  const { box, walls, ground, lines, blocks, stroke } = useMemo(
    () => draw(floor, racks),
    [floor, racks],
  )
  return (
    <svg viewBox={box} aria-hidden className={className}>
      <path d={walls[0]} className="fill-primary/20" />
      <path d={walls[1]} className="fill-primary/35" />
      <path d={ground} className="fill-background" />
      <path d={lines} className="stroke-primary/20" strokeWidth={stroke} fill="none" />
      {blocks.map(({ id, faces }) => (
        <g key={id} className="stroke-background" strokeWidth={stroke} strokeLinejoin="round">
          {faces.map(({ path, tone }) => (
            <path key={path} d={path} className={tones[tone]} />
          ))}
        </g>
      ))}
    </svg>
  )
}

const tones = { top: 'fill-[#7fb0ff]', right: 'fill-button', left: 'fill-[#0039ab]' }

function draw(floor: Floor, racks: Rack[]) {
  const { widthMm: width, depthMm: depth } = floor
  const points: Point[] = []
  // Y of the layout goes away from the viewer, and here down the drawing.
  const at = (x: number, y: number, z = 0): Point => {
    const down = depth - y
    const point = [(x - down) * 0.866, (x + down) * 0.5 - z] as const
    points.push(point)
    return point
  }
  const path = (...corners: Point[]) =>
    `M${corners.map((point) => point.map(Math.round).join(' ')).join('L')}Z`

  const wall = Math.max(width, depth) * 0.14
  const ground = path(at(0, 0), at(width, 0), at(width, depth), at(0, depth))
  const walls = [
    path(at(0, 0), at(0, depth), at(0, depth, wall), at(0, 0, wall)),
    path(at(0, depth), at(width, depth), at(width, depth, wall), at(0, depth, wall)),
  ] as const

  // One square is a metre, or more in a large room, so the size can be felt.
  const step = [1000, 5000, 10_000, 50_000].find((mm) => Math.max(width, depth) / mm <= 25) ?? 100_000
  const line = (from: Point, to: Point) =>
    `M${from.map(Math.round).join(' ')}L${to.map(Math.round).join(' ')}`
  let lines = ''
  for (let x = step; x < width; x += step) lines += line(at(x, 0), at(x, depth))
  for (let y = step; y < depth; y += step) lines += line(at(0, y), at(width, y))

  const blocks = racks
    .toSorted((a, b) => a.xMm - a.yMm - (b.xMm - b.yMm))
    .map((rack) => {
      const angle = (rack.rotationDeg * Math.PI) / 180
      const corners = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([sx, sy]) => {
        const [dx, dy] = [(sx * rack.widthMm) / 2, (sy * rack.depthMm) / 2]
        return [
          rack.xMm + dx * Math.cos(angle) - dy * Math.sin(angle),
          rack.yMm + dx * Math.sin(angle) + dy * Math.cos(angle),
        ] as const
      })
      const faces: { path: string; tone: keyof typeof tones }[] = []
      corners.forEach((from, index) => {
        const to = corners[(index + 1) % 4]!
        // Outward direction of this side. The viewer stands where X is large and Y is small.
        const [nx, ny] = [to[1] - from[1], from[0] - to[0]]
        if (nx - ny <= 1) return
        faces.push({
          path: path(at(...from), at(...to), at(...to, rack.heightMm), at(...from, rack.heightMm)),
          tone: nx + ny > 0 ? 'right' : 'left',
        })
      })
      faces.push({ path: path(...corners.map((corner) => at(...corner, rack.heightMm))), tone: 'top' })
      return { id: rack.id, faces }
    })

  const xs = points.map(([x]) => x)
  const ys = points.map(([, y]) => y)
  const [left, top] = [Math.min(...xs), Math.min(...ys)]
  const [w, h] = [Math.max(...xs) - left, Math.max(...ys) - top]
  const box = [left, top, w, h].map(Math.round).join(' ')
  return { box, walls, ground, lines, blocks, stroke: w / 300 }
}
