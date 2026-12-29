import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { useIsDark } from '@/features/appearance/theme'
import type { createFloorViewer, Handlers, View } from './floor-viewer'

type Viewer = ReturnType<typeof createFloorViewer>

/** Draws the warehouse in 3D inside `container`. Without handlers it can only be looked at. */
export function useFloorViewer({ floor, racks, selectedId, marks }: View, handlers?: Handlers) {
  const dark = useIsDark()
  const container = useRef<HTMLDivElement>(null)
  const viewer = useRef<Viewer>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')

  const handleSelect = useEffectEvent((id: string | undefined) => handlers?.onSelect(id))
  const handleMove = useEffectEvent((id: string, xMm: number, yMm: number) =>
    handlers?.onMove(id, xMm, yMm),
  )
  const draw = useEffectEvent(() => viewer.current?.update({ floor, racks, selectedId, marks, dark }))
  const editable = handlers !== undefined

  useEffect(() => {
    let left = false
    // Loaded on demand: the other screens do not need Three.js.
    import('./floor-viewer')
      .then(({ createFloorViewer }) => {
        if (left) return
        viewer.current = createFloorViewer(
          container.current!,
          editable
            ? {
                onSelect: (id) => handleSelect(id),
                onMove: (id, xMm, yMm) => handleMove(id, xMm, yMm),
              }
            : undefined,
        )
        draw()
        setState('ready')
      })
      .catch(() => {
        if (!left) setState('failed')
      })
    return () => {
      left = true
      viewer.current?.dispose()
      viewer.current = null
    }
  }, [editable])
  useEffect(() => {
    draw()
  }, [floor, racks, selectedId, marks, dark])

  return { container, viewer, state }
}
