import type { components } from '@/api/schema'
import { formatMetres, parseMetres } from '@/lib/metres'

type Schemas = components['schemas']
export type Column = Schemas['Column']
export type ColumnValues = Schemas['ColumnInput']
export type ColumnErrors = Partial<Record<keyof ColumnValues, string>>

/** Limits of ColumnInput in the contract. */
const lengths = [
  ['xMm', -1_000_000, 1_000_000],
  ['yMm', -1_000_000, 1_000_000],
  ['widthMm', 1, 100_000],
  ['depthMm', 1, 100_000],
  ['heightMm', 1, 100_000],
] as const
const wholeNumbers = [
  ['rotationDeg', 0, 359],
  ['levelCount', 1, 50],
] as const

export function readColumn(form: HTMLFormElement): { values: ColumnValues; errors: ColumnErrors } {
  const data = new FormData(form)
  const text = (name: string) => String(data.get(name)).trim()
  const values = { code: text('code').toUpperCase() } as ColumnValues
  if (data.has('roomId')) values.roomId = text('roomId')
  const errors: ColumnErrors = {}

  if (!/^[A-Z0-9]{1,10}$/.test(values.code)) {
    errors.code = 'Use de 1 a 10 letras sem acento ou números.'
  }
  for (const [name, min, max] of lengths) {
    const mm = parseMetres(text(name))
    if (mm === undefined) errors[name] = 'Informe em metros, com vírgula e até 3 casas, como 1,25.'
    else if (mm < min || mm > max) {
      errors[name] = `Use um valor de ${formatMetres(min)} a ${formatMetres(max)} metros.`
    } else values[name] = mm
  }
  for (const [name, min, max] of wholeNumbers) {
    const number = /^\d+$/.test(text(name)) ? Number(text(name)) : NaN
    if (number >= min && number <= max) values[name] = number
    else errors[name] = `Use um número inteiro de ${min} a ${max}.`
  }
  return { values, errors }
}

export function columnChanges(values: ColumnValues, column: Column): Partial<ColumnValues> {
  const before: ColumnValues = { ...column, levelCount: column.levels.length }
  return Object.fromEntries(
    Object.entries(values).filter(([name, value]) => before[name as keyof ColumnValues] !== value),
  )
}
