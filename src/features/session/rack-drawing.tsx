const columns = ['A01', 'A02', 'A03']
const levels = [4, 3, 2, 1]
const boxes: Record<string, number[]> = {
  'A01-4': [40],
  'A01-3': [30, 52],
  'A01-1': [56, 44],
  'A02-4': [34, 34],
  'A02-2': [60],
  'A02-1': [40, 58],
  'A03-3': [48],
  'A03-2': [58, 46],
  'A03-1': [62],
}

/** Decorative: a rack seen from the front, with each location code on its beam. */
export function RackDrawing() {
  return (
    <svg viewBox="0 0 480 640" preserveAspectRatio="xMidYMax slice" aria-hidden className="absolute inset-0 size-full">
      {columns.map((column, x) =>
        levels.map((level, y) => {
          const code = `${column}-${level}`
          const left = 30 + x * 140
          const beam = 160 + y * 130
          return (
            <g key={code}>
              {boxes[code]?.map((height, index) => (
                <rect
                  key={index}
                  x={left + 16 + index * 58}
                  y={beam - height}
                  width="50"
                  height={height}
                  className={code === 'A03-2' ? 'fill-white' : 'fill-white/20'}
                />
              ))}
              <rect x={left} y={beam} width="140" height="18" className="fill-beam" />
              <text x={left + 70} y={beam + 14} textAnchor="middle" className="fill-foreground text-sm font-semibold">
                {code}
              </text>
            </g>
          )
        }),
      )}
      {[0, 1, 2, 3].map((x) => (
        <rect key={x} x={25 + x * 140} y="60" width="10" height="580" className="fill-[#5b8fc4]" />
      ))}
    </svg>
  )
}
