import { pinPath } from '@/components/location-code'

/** Boxes stacked on each place of a 4 by 4 floor, from the back to the front. */
const stacks = [
  [4, 3, 3, 2],
  [3, 3, 2, 1],
  [3, 2, 1, 1],
  [2, 1, 1, 0],
]
const found = { x: 1, y: 2 }
const [halfWidth, halfDepth, height] = [58, 29, 62]

type BoxProps = { x: number; y: number; z: number; isTop: boolean; isFound: boolean }

function Box({ x, y, z, isTop, isFound }: BoxProps) {
  // A small gap between the boxes, as in the logo.
  const [w, d, h] = [halfWidth - 4, halfDepth - 2, height - 4]
  const fills = isFound
    ? ['fill-white', 'fill-[#c9dcff]', 'fill-[#9dbfff]']
    : ['fill-[#4d8dff]', 'fill-[#0a55e0]', 'fill-[#0039ab]']
  return (
    <g transform={`translate(${(x - y) * halfWidth} ${(x + y) * halfDepth - z * height})`}>
      {isTop && <path d={`M0 ${-d}L${w} 0 0 ${d} ${-w} 0Z`} className={fills[0]} />}
      <path d={`M${-w - 2} 4L-2 ${d + 4}V${d + h}L${-w - 2} ${h}Z`} className={fills[1]} />
      <path d={`M${w + 2} 4L2 ${d + 4}V${d + h}L${w + 2} ${h}Z`} className={fills[2]} />
    </g>
  )
}

/** Decorative: the boxes and the pin of the logo, as a stock where one box was found. */
export function StockDrawing() {
  const top = stacks[found.y]![found.x]! - 1
  return (
    <svg viewBox="-250 -290 500 560" aria-hidden className="mx-auto max-h-[62vh] w-full max-w-xl">
      {stacks.flatMap((row, y) =>
        row.flatMap((count, x) =>
          Array.from({ length: count }, (_, z) => (
            <Box
              key={`${x} ${y} ${z}`}
              {...{ x, y, z }}
              isTop={z === count - 1}
              isFound={x === found.x && y === found.y && z === top}
            />
          )),
        ),
      )}
      <g
        transform={`translate(${(found.x - found.y) * halfWidth} ${(found.x + found.y) * halfDepth - top * height})`}
      >
        <g className="motion-safe:animate-[pin-drop_600ms_cubic-bezier(0.3,1.3,0.5,1)_200ms_backwards]">
          <path d={pinPath} transform="translate(-35 -90) scale(5)" className="fill-beam" />
        </g>
      </g>
    </svg>
  )
}
