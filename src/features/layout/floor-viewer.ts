import {
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  Color,
  DirectionalLight,
  Float32BufferAttribute,
  Group,
  HemisphereLight,
  InstancedMesh,
  LineBasicMaterial,
  LineSegments,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  PerspectiveCamera,
  Plane,
  Quaternion,
  Raycaster,
  Scene,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { isOutside, overlaps, snap, type Floor } from './floor-math'
import type { Marks, Rack } from './rack'

export type View = {
  floor: Floor
  racks: Rack[]
  selectedId?: string
  /** Everything else is drawn in gray, so these stand out. */
  marks?: Marks
  dark?: boolean
}
export type Handlers = {
  onSelect: (id: string | undefined) => void
  onMove: (id: string, xMm: number, yMm: number) => void
}

const colors = {
  beam: new Color('#005bfc'),
  board: new Color('#c9dcff'),
  selected: new Color('#ffb020'),
  problem: new Color('#c0261c'),
}
/** The colors that change with the appearance. */
const surroundings = {
  light: {
    background: new Color('#e3edff'),
    floor: new Color('#ffffff'),
    line: new Color('#c9dcff'),
    wall: new Color('#8fa3c2'),
    quiet: new Color('#c3cede'),
    post: new Color('#112035'),
  },
  dark: {
    background: new Color('#0f1a2e'),
    floor: new Color('#1b2a45'),
    line: new Color('#2c4068'),
    wall: new Color('#3d5278'),
    quiet: new Color('#5b7099'),
    post: new Color('#8fa3c2'),
  },
}
const up = new Vector3(0, 1, 0)

/**
 * The warehouse in 3D, in metres. X of the layout is X here, and Y is -Z, so angles seen from above
 * keep their direction. Plain Three.js, so the app can use it too. Without handlers, racks cannot be
 * selected or moved. Throws if there is no WebGL.
 */
export function createFloorViewer(container: HTMLElement, handlers?: Handlers) {
  const renderer = new WebGLRenderer({ antialias: true })
  const canvas = renderer.domElement
  canvas.className = 'block size-full touch-none'
  container.append(canvas)
  const scene = new Scene()
  let around = surroundings.light
  scene.background = around.background
  const sun = new DirectionalLight('#ffffff', 1.6)
  sun.position.set(0.5, 1, 0.8)
  scene.add(new HemisphereLight('#ffffff', '#b8c2cb', 2), sun)
  const camera = new PerspectiveCamera(45, 1, 0.1, 5000)

  const unitBox = new BoxGeometry()
  const material = new MeshLambertMaterial()
  const ground = new Group()
  const labels = new Map<string, Sprite>()
  let parts = new InstancedMesh(unitBox, material, 0)
  /** One box around each rack, never drawn: a click between two shelves also hits the rack. */
  let targets = new InstancedMesh(unitBox, material, 0)
  scene.add(ground, parts, targets)

  let view: View | undefined
  let shown: Rack[] = []
  let ghost: Rack | undefined
  let drag:
    | { rack: Rack; start: Rack; plane: Plane; offset: Vector2; from: Vector2; moved: boolean }
    | undefined

  // Before the camera controls, so that pressing a rack can turn them off first.
  if (handlers) {
    canvas.addEventListener('pointerdown', press)
    canvas.addEventListener('pointermove', move)
    canvas.addEventListener('pointerup', release)
    canvas.addEventListener('pointercancel', cancel)
  }
  window.addEventListener('keydown', cancelByKey)
  const controls = new OrbitControls(camera, canvas)
  controls.maxPolarAngle = Math.PI / 2 - 0.05
  controls.addEventListener('change', render)
  function resize() {
    const { clientWidth, clientHeight } = container
    if (!clientWidth || !clientHeight) return
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.setSize(clientWidth, clientHeight, false)
    camera.aspect = clientWidth / clientHeight
    camera.updateProjectionMatrix()
    render()
  }
  // Now too, because the first view depends on the shape of the container.
  resize()
  const resizes = new ResizeObserver(resize)
  resizes.observe(container)

  function render() {
    renderer.render(scene, camera)
  }

  function rayAt(clientX: number, clientY: number) {
    const box = canvas.getBoundingClientRect()
    const ray = new Raycaster()
    ray.setFromCamera(
      new Vector2(
        ((clientX - box.left) / box.width) * 2 - 1,
        1 - ((clientY - box.top) / box.height) * 2,
      ),
      camera,
    )
    return ray
  }

  function rackAt(event: PointerEvent) {
    const hit = rayAt(event.clientX, event.clientY).intersectObject(targets)[0]
    const rack = hit?.instanceId === undefined ? undefined : shown[hit.instanceId]
    return hit && rack && { rack, point: hit.point }
  }

  function press(event: PointerEvent) {
    if (event.button !== 0 || drag) return
    const hit = rackAt(event)
    const from = new Vector2(event.clientX, event.clientY)
    if (!hit) {
      // Only a click clears the selection. Turning the camera keeps it.
      canvas.addEventListener(
        'pointerup',
        (end) => {
          if (from.distanceTo(new Vector2(end.clientX, end.clientY)) < 4) handlers?.onSelect(undefined)
        },
        { once: true },
      )
      return
    }
    controls.enabled = false
    canvas.setPointerCapture(event.pointerId)
    // Dragging at the height that was grabbed keeps the rack under the pointer.
    drag = {
      rack: hit.rack,
      start: hit.rack,
      plane: new Plane(up, -hit.point.y),
      offset: new Vector2(hit.rack.xMm - hit.point.x * 1000, hit.rack.yMm + hit.point.z * 1000),
      from,
      moved: false,
    }
  }

  function move(event: PointerEvent) {
    if (!drag || !view) {
      if (event.buttons === 0) canvas.style.cursor = rackAt(event) ? 'grab' : ''
      return
    }
    if (!drag.moved && drag.from.distanceTo(new Vector2(event.clientX, event.clientY)) < 4) return
    drag.moved = true
    canvas.style.cursor = 'grabbing'
    const point = rayAt(event.clientX, event.clientY).ray.intersectPlane(drag.plane, new Vector3())
    if (!point) return
    drag.rack = snap(
      {
        ...drag.start,
        xMm: point.x * 1000 + drag.offset.x,
        yMm: -point.z * 1000 + drag.offset.y,
      },
      view.floor,
    )
    drawRacks()
  }

  function endDrag() {
    const ended = drag
    drag = undefined
    controls.enabled = true
    canvas.style.cursor = ''
    return ended
  }

  function release() {
    const ended = endDrag()
    if (!ended) return
    handlers?.onSelect(ended.rack.id)
    const { rack, start } = ended
    if (rack.xMm !== start.xMm || rack.yMm !== start.yMm) {
      handlers?.onMove(rack.id, rack.xMm, rack.yMm)
    }
  }

  function cancel() {
    if (endDrag()) drawRacks()
  }

  function cancelByKey(event: KeyboardEvent) {
    if (event.key === 'Escape') cancel()
  }

  function drawGround({ widthMm, depthMm }: Floor) {
    for (const child of ground.children as (Mesh | LineSegments)[]) {
      if (child.geometry !== unitBox) child.geometry.dispose()
      ;(child.material as MeshLambertMaterial | LineBasicMaterial).dispose()
    }
    ground.clear()
    const width = widthMm / 1000
    const depth = depthMm / 1000
    const box = (x: number, z: number, w: number, h: number, d: number, y: number, color: Color) => {
      const mesh = new Mesh(unitBox, new MeshLambertMaterial({ color }))
      mesh.position.set(x, y, z)
      mesh.scale.set(w, h, d)
      ground.add(mesh)
    }
    box(width / 2, -depth / 2, width, 0.1, depth, -0.06, around.floor)
    const wall = 0.1
    for (const z of [wall / 2, -depth - wall / 2]) {
      box(width / 2, z, width + 2 * wall, 0.4, wall, 0.1, around.wall)
    }
    for (const x of [-wall / 2, width + wall / 2]) {
      box(x, -depth / 2, wall, 0.4, depth, 0.1, around.wall)
    }
    // A line for each metre, or each 10 metres on a very large floor.
    const step = Math.max(width, depth) > 100 ? 10 : 1
    const lines: number[] = []
    for (let x = step; x < width; x += step) lines.push(x, 0, 0, x, 0, -depth)
    for (let y = step; y < depth; y += step) lines.push(0, 0, -y, width, 0, -y)
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(lines, 3))
    ground.add(new LineSegments(geometry, new LineBasicMaterial({ color: around.line })))
  }

  function drawRacks() {
    if (!view) return
    const { floor, racks, selectedId, marks } = view
    shown = racks.map((rack) => (rack.id === drag?.rack.id ? drag.rack : rack))
    if (ghost) shown.push(ghost)

    const count = shown.reduce((sum, rack) => sum + 4 + 3 * rack.levelCount + (marks?.get(rack.id)?.size ?? 0), 0)
    if (count > parts.instanceMatrix.count) {
      scene.remove(parts)
      parts.dispose()
      parts = new InstancedMesh(unitBox, material, count * 2)
      parts.frustumCulled = false
      scene.add(parts)
    }
    if (shown.length > targets.instanceMatrix.count) {
      scene.remove(targets)
      targets.dispose()
      targets = new InstancedMesh(unitBox, material, shown.length * 2)
      targets.visible = false
      scene.add(targets)
    }
    parts.count = count
    targets.count = shown.length

    let index = 0
    const place = new Matrix4()
    const matrix = new Matrix4()
    const still = new Quaternion()
    shown.forEach((rack, rackIndex) => {
      const width = rack.widthMm / 1000
      const depth = rack.depthMm / 1000
      const height = rack.heightMm / 1000
      const problem =
        !marks &&
        (isOutside(rack, floor) ||
          shown.some((other) => other.id !== rack.id && overlaps(rack, other)))
      place.compose(
        new Vector3(rack.xMm / 1000, 0, -rack.yMm / 1000),
        new Quaternion().setFromAxisAngle(up, (rack.rotationDeg * Math.PI) / 180),
        new Vector3(1, 1, 1),
      )
      const box = (x: number, y: number, z: number, w: number, h: number, d: number) =>
        matrix.compose(new Vector3(x, y, z), still, new Vector3(w, h, d)).premultiply(place)
      const part = (color: Color, ...size: Parameters<typeof box>) => {
        parts.setMatrixAt(index, box(...size))
        parts.setColorAt(index++, problem ? colors.problem : marks && color !== colors.selected ? around.quiet : color)
      }

      const post = Math.min(0.08, width / 4, depth / 4)
      const x = (width - post) / 2
      const z = (depth - post) / 2
      const postColor = rack.id === selectedId ? colors.selected : around.post
      for (const [sx, sz] of [[-1, -1], [-1, 1], [1, -1], [1, 1]] as const) {
        part(postColor, sx * x, height / 2, sz * z, post, height, post)
      }
      const beam = Math.min(0.1, height / rack.levelCount / 3)
      for (let level = 0; level < rack.levelCount; level++) {
        const y = (height * level) / rack.levelCount + beam / 2
        part(colors.beam, 0, y, z, width - 2 * post, beam, post)
        part(colors.beam, 0, y, -z, width - 2 * post, beam, post)
        part(colors.board, 0, y + beam / 4, 0, width - 2 * post, beam / 2, depth - 2 * post)
        if (marks?.get(rack.id)?.has(level + 1)) {
          // A full shelf, in the color that means "here".
          const room = height / rack.levelCount - 2 * beam
          part(colors.selected, 0, y + beam / 2 + room / 2, 0, width - 2 * post, room, depth)
        }
      }
      targets.setMatrixAt(rackIndex, box(0, height / 2, 0, width, height, depth))
    })
    parts.instanceMatrix.needsUpdate = true
    if (parts.instanceColor) parts.instanceColor.needsUpdate = true
    targets.computeBoundingSphere()
    drawLabels()
    render()
  }

  function drawLabels() {
    const kept = new Set<string>()
    const show = (rack: Rack, text: string, height: number, inFront: boolean) => {
      const key = `${rack.id} ${text}`
      kept.add(key)
      let label = labels.get(key)
      if (!label) {
        label = createLabel(text)
        // The quantity can be read even when another rack stands before it.
        label.material.depthTest = !inFront
        label.renderOrder = inFront ? 1 : 0
        if (inFront) {
          // The same size on the screen in a small room and in a large one.
          label.material.sizeAttenuation = false
          label.scale.multiplyScalar(0.055 / label.scale.y)
        }
        labels.set(key, label)
        scene.add(label)
      }
      label.position.set(rack.xMm / 1000, height, -rack.yMm / 1000)
    }
    for (const rack of shown) {
      const height = rack.heightMm / 1000
      const marked = view?.marks?.get(rack.id)
      if (!view?.marks) show(rack, rack.code, height + 0.35, false)
      marked?.forEach((text, level) =>
        show(rack, text, (height * (level - 0.5)) / rack.levelCount, true),
      )
    }
    for (const [key, label] of labels) {
      if (kept.has(key)) continue
      disposeLabel(label)
      labels.delete(key)
    }
  }

  function disposeLabel(label: Sprite) {
    scene.remove(label)
    label.material.map?.dispose()
    label.material.dispose()
  }

  function look(fromAbove: boolean) {
    if (!view) return
    const width = view.floor.widthMm / 1000
    const depth = view.floor.depthMm / 1000
    const distance = 1.5 * Math.max(depth, width / Math.max(camera.aspect, 0.5), 3)
    controls.target.set(width / 2, 0, -depth / 2)
    camera.position.set(
      width / 2,
      distance * (fromAbove ? 1.05 : 0.75),
      -depth / 2 + distance * (fromAbove ? 0.001 : 0.85),
    )
    controls.update()
    render()
  }

  return {
    update(next: View) {
      const before = view?.floor
      view = next
      const resized = before?.widthMm !== next.floor.widthMm || before.depthMm !== next.floor.depthMm
      const colorsBefore = around
      around = next.dark ? surroundings.dark : surroundings.light
      scene.background = around.background
      if (resized || around !== colorsBefore) drawGround(next.floor)
      if (resized) look(false)
      drawRacks()
    },
    /** Shows a rack that is being dragged in, or hides it. */
    preview(rack: Rack | undefined) {
      ghost = rack
      drawRacks()
    },
    /** The point of the floor under the pointer, in millimetres. */
    floorPoint(clientX: number, clientY: number) {
      const point = rayAt(clientX, clientY).ray.intersectPlane(new Plane(up, 0), new Vector3())
      return point && { xMm: point.x * 1000, yMm: -point.z * 1000 }
    },
    look,
    dispose() {
      window.removeEventListener('keydown', cancelByKey)
      resizes.disconnect()
      controls.dispose()
      labels.forEach(disposeLabel)
      for (const child of ground.children as (Mesh | LineSegments)[]) {
        child.geometry.dispose()
        ;(child.material as MeshLambertMaterial | LineBasicMaterial).dispose()
      }
      parts.dispose()
      targets.dispose()
      unitBox.dispose()
      material.dispose()
      renderer.dispose()
      canvas.remove()
    },
  }
}

function createLabel(text: string) {
  const canvas = document.createElement('canvas')
  const font = '700 44px "Figtree Variable", sans-serif'
  const context = canvas.getContext('2d')!
  context.font = font
  canvas.width = Math.ceil(context.measureText(text).width) + 28
  canvas.height = 60
  context.fillStyle = '#112035'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.font = font
  context.fillStyle = '#ffffff'
  context.textBaseline = 'middle'
  context.fillText(text, 14, 32)
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  const label = new Sprite(new SpriteMaterial({ map }))
  label.scale.set((0.4 * canvas.width) / canvas.height, 0.4, 1)
  return label
}
