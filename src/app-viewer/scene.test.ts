import { expect, test } from 'vitest'
import { readScene } from './scene'

test('groups the marks by column and level', () => {
  const floor = { widthMm: 6000, depthMm: 4000 }
  const view = readScene({
    floor,
    racks: [],
    dark: true,
    marks: [
      { columnId: 'a', level: 1, text: 'A01-1: 2 un.' },
      { columnId: 'a', level: 3, text: 'A01-3: 5 un.' },
      { columnId: 'b', level: 1, text: 'A02-1: 1 un.' },
    ],
  })
  expect(view.floor).toBe(floor)
  expect(view.dark).toBe(true)
  expect(view.marks?.get('a')).toEqual(
    new Map([
      [1, 'A01-1: 2 un.'],
      [3, 'A01-3: 5 un.'],
    ]),
  )
  expect(view.marks?.get('b')?.size).toBe(1)
})
