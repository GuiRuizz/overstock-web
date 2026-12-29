import { expect, test } from 'vitest'
import { formatMetres, parseMetres } from './metres'

test.each([
  [0, '0'],
  [1, '0,001'],
  [50, '0,05'],
  [1250, '1,25'],
  [2007, '2,007'],
  [-300, '-0,3'],
  [1_000_000, '1000'],
])('%i mm is %s m', (mm, text) => {
  expect(formatMetres(mm)).toBe(text)
  expect(parseMetres(text)).toBe(mm)
})

test('converts every millimetre back to itself', () => {
  for (let mm = -10_000; mm <= 100_000; mm++) {
    if (parseMetres(formatMetres(mm)) !== mm) throw new Error(`${mm} mm changed`)
  }
})

test('accepts trailing zeros and spaces', () => {
  expect(parseMetres(' 1,200 ')).toBe(1200)
  expect(parseMetres('-0')).toBe(0)
})

test.each(['', ' ', ',5', '1,', '1.25', '1.250', '1,2345', '1e3', '1 000', 'dois', '--1'])(
  'refuses "%s"',
  (text) => expect(parseMetres(text)).toBeUndefined(),
)
