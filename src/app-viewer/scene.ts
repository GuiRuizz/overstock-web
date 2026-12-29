import type { View } from '@/features/layout/floor-viewer'

/** What the app sends: JSON has no Map, so the marks are a list. */
type Scene = Pick<View, 'floor' | 'racks' | 'dark'> & {
  marks: { columnId: string; level: number; text: string }[]
}

export function readScene(value: unknown): View {
  const { floor, racks, marks, dark } = value as Scene
  const byColumn: NonNullable<View['marks']> = new Map()
  for (const { columnId, level, text } of marks) {
    const levels = byColumn.get(columnId) ?? new Map<number, string>()
    byColumn.set(columnId, levels.set(level, text))
  }
  return { floor, racks, marks: byColumn, dark }
}
