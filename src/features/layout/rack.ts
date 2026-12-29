import type { Column } from './column-form'

/** What the viewer draws of a column. */
export type Rack = Omit<Column, 'levels' | 'version'> & { levelCount: number }
/** The levels to highlight, by column and level, with the text shown at each. */
export type Marks = Map<string, Map<number, string>>

export const toRack = ({ levels, ...column }: Column): Rack => ({
  ...column,
  levelCount: levels.length,
})
