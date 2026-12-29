import { createFloorViewer } from '@/features/layout/floor-viewer'
import { readScene } from './scene'

declare global {
  interface Window {
    /** Added by the app. It receives `ready` or `failed`. */
    Overstock?: { postMessage(message: 'ready' | 'failed'): void }
    showFloor(scene: unknown): void
    lookAtFloor(fromAbove: boolean): void
  }
}

try {
  const container = document.getElementById('floor')!
  const viewer = createFloorViewer(container)
  let waiting: unknown
  window.showFloor = (scene) => {
    // The app opens the page before it is on the screen. The first view depends on its shape.
    if (container.clientWidth && container.clientHeight) viewer.update(readScene(scene))
    else waiting = scene
  }
  // After the observer of the viewer, so the camera already has the new shape.
  new ResizeObserver(() => {
    if (!waiting || !container.clientWidth || !container.clientHeight) return
    viewer.update(readScene(waiting))
    waiting = undefined
  }).observe(container)
  window.lookAtFloor = (fromAbove) => viewer.look(fromAbove)
  // Android can take the graphics memory back. The app then shows only the list.
  document
    .querySelector('canvas')!
    .addEventListener('webglcontextlost', () => window.Overstock?.postMessage('failed'))
  window.Overstock?.postMessage('ready')
} catch {
  window.Overstock?.postMessage('failed')
}
