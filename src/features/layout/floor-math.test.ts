import { expect, test } from 'vitest'
import { freeSpots, isOutside, models, nextCode, overlaps, snap, spotForCopy } from './floor-math'

const floor = { widthMm: 10_000, depthMm: 6000 }
const rack = { xMm: 2000, yMm: 2000, widthMm: 2000, depthMm: 1000, rotationDeg: 0 }
const model = { ...models[1]!.model, widthMm: 2000, depthMm: 1000 }

test('racks may touch, but not overlap', () => {
  expect(overlaps(rack, { ...rack, xMm: 4000 })).toBe(false)
  expect(overlaps(rack, { ...rack, xMm: 3990 })).toBe(true)
  // Turned by 90 degrees, it needs only half its depth along X.
  expect(overlaps(rack, { ...rack, xMm: 3500, rotationDeg: 90 })).toBe(false)
  // The upright rectangles around these two overlap, but the racks do not.
  expect(overlaps(rack, { ...rack, xMm: 3500, yMm: 3000, rotationDeg: 45 })).toBe(true)
  expect(overlaps(rack, { ...rack, xMm: 3600, yMm: 3200, rotationDeg: 315 })).toBe(false)
})

test('snaps the sides to 10 cm and stops at the walls', () => {
  expect(snap({ ...rack, xMm: 3038, yMm: 2561 }, floor)).toMatchObject({ xMm: 3000, yMm: 2600 })
  expect(snap({ ...rack, xMm: -500, yMm: 9000 }, floor)).toMatchObject({ xMm: 1000, yMm: 5500 })
  expect(snap({ ...rack, xMm: -500, rotationDeg: 90 }, floor)).toMatchObject({ xMm: 500 })
  expect(isOutside(snap({ ...rack, xMm: 99_999, rotationDeg: 30 }, floor), floor)).toBe(false)
  expect(isOutside({ ...rack, xMm: 990 }, floor)).toBe(true)
})

test('counts the racks that still fit, in rows with an aisle', () => {
  // 5 in each row; rows at 0, 2.2 and 4.4 m.
  expect(freeSpots(model, floor, [])).toHaveLength(15)
  const first = { ...rack, xMm: 1000, yMm: 500 }
  const left = freeSpots(model, floor, [first])
  expect(left).toHaveLength(14)
  expect(left[0]).toMatchObject({ xMm: 3000, yMm: 500 })
  // Turned, the rows run along Y: 3 in each, at 0, 2.2, 4.4, 6.6 and 8.8 m.
  expect(freeSpots({ ...model, rotationDeg: 90 }, floor, [])).toHaveLength(15)
  expect(freeSpots({ ...model, widthMm: 11_000 }, floor, [])).toHaveLength(0)
})

test('a copy goes beside the original, on the other side if that is taken', () => {
  const column = { ...model, ...rack, xMm: 5000 }
  expect(spotForCopy(column, floor, [column])).toMatchObject({ xMm: 7000, yMm: 2000 })
  const right = { ...rack, xMm: 7000 }
  expect(spotForCopy(column, floor, [column, right])).toMatchObject({ xMm: 3000, yMm: 2000 })
})

test('uses the first free code', () => {
  expect(nextCode([])).toBe('A01')
  expect(nextCode([{ code: 'A01' }, { code: 'A03' }])).toBe('A02')
  const row = Array.from({ length: 99 }, (_, i) => ({ code: `A${String(i + 1).padStart(2, '0')}` }))
  expect(nextCode(row)).toBe('B01')
})
