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
  const viewer = createFloorViewer(document.getElementById('floor')!)
  window.showFloor = (scene) => viewer.update(readScene(scene))
  window.lookAtFloor = (fromAbove) => viewer.look(fromAbove)
  // Android can take the graphics memory back. The app then shows only the list.
  document
    .querySelector('canvas')!
    .addEventListener('webglcontextlost', () => window.Overstock?.postMessage('failed'))
  window.Overstock?.postMessage('ready')
} catch {
  window.Overstock?.postMessage('failed')
}
