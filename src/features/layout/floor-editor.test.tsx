import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, expect, test, vi } from 'vitest'
import type { components } from '@/api/schema'
import { at, columns, layout, problem, room, server } from '@/test/api-mock'
import { renderApp } from '@/test/render-app'
import type { Handlers as Viewer } from './floor-viewer'
import type { Rack } from './rack'

type Column = components['schemas']['Column']

// jsdom has no WebGL. This stands in for the drawing, and hands its events to the tests.
const fake = vi.hoisted(() => ({
  fails: false,
  handlers: undefined as Viewer | undefined,
  racks: [] as Rack[],
}))
vi.mock('./floor-viewer', () => ({
  createFloorViewer: (_: HTMLElement, handlers: Viewer) => {
    if (fake.fails) throw new Error('no WebGL')
    fake.handlers = handlers
    return {
      update: (view: { racks: Rack[] }) => (fake.racks = view.racks),
      preview: () => {},
      floorPoint: () => ({ xMm: 4960, yMm: 3020 }),
      look: () => {},
      dispose: () => {},
    }
  },
}))

const floor = { widthMm: 10_000, depthMm: 6000 }
const a1: Column = { ...columns[1], code: 'A01', xMm: 1350, yMm: 550, version: 4 }
let stored: Column[]
let created: Record<string, unknown>[]

beforeEach(() => {
  fake.fails = false
  fake.handlers = undefined
  stored = [a1]
  created = []
  server.use(
    http.get(at('/layout'), () => layout(stored, floor)),
    http.post(at('/columns'), async ({ request }) => {
      const body = (await request.json()) as Record<string, unknown>
      created.push(body)
      const column = { ...a1, ...body, id: `new-${created.length}`, version: 1 } as Column
      stored = [...stored, column]
      return HttpResponse.json(column, { status: 201 })
    }),
  )
})

async function openEditor() {
  const page = renderApp('/planta')
  await waitFor(() => expect(fake.handlers).toBeDefined())
  return page
}

test('asks for the size of the first room', async () => {
  let size: object | null = null
  server.use(
    http.get(at('/layout'), () => layout([], size as typeof floor | null)),
    http.patch(at('/rooms/{roomId}'), async ({ request }) => {
      const body = (await request.json()) as { version: number; floor: typeof floor }
      expect(body.version).toBe(room.version)
      size = body.floor
      return HttpResponse.json({ ...room, floor: size })
    }),
  )
  const { user } = renderApp('/planta')
  await user.type(await screen.findByLabelText('Largura da sala (m)'), '0,5')
  await user.click(screen.getByRole('button', { name: 'Montar a sala' }))
  expect(screen.getByLabelText('Largura da sala (m)')).toHaveFocus()
  expect(size).toBeNull()

  await user.clear(screen.getByLabelText('Largura da sala (m)'))
  await user.type(screen.getByLabelText('Largura da sala (m)'), '20')
  await user.type(screen.getByLabelText('Comprimento da sala (m)'), '12,5')
  await user.click(screen.getByRole('button', { name: 'Montar a sala' }))
  expect(await screen.findByText('250 m²')).toBeInTheDocument()
  expect(size).toEqual({ widthMm: 20_000, depthMm: 12_500 })
})

test('a click adds a rack at the first free spot, with the next code', async () => {
  const { user } = await openEditor()
  await user.click(screen.getByRole('button', { name: /Estante média/ }))
  expect(await screen.findByText('Coluna A02 criada.')).toBeInTheDocument()
  expect(created).toEqual([
    {
      roomId: 'id-room',
      code: 'A02',
      ...{ xMm: 3750, yMm: 300, widthMm: 1500, depthMm: 600, heightMm: 2000 },
      ...{ rotationDeg: 0, levelCount: 4 },
    },
  ])
  // The new rack is selected, ready to be copied.
  await user.click(screen.getByRole('button', { name: 'Duplicar' }))
  expect(await screen.findByText('Coluna A03 criada.')).toBeInTheDocument()
  expect(created[1]).toMatchObject({ code: 'A03', xMm: 5250, yMm: 300 })
})

test('a rack dragged in lands where it was dropped, on the grid', async () => {
  await openEditor()
  const dataTransfer = { setData: () => {} }
  await waitFor(() =>
    expect(screen.getByRole('button', { name: /Porta-pallet/ })).toHaveAttribute('draggable', 'true'),
  )
  fireEvent.dragStart(screen.getByRole('button', { name: /Porta-pallet/ }), { dataTransfer })
  fireEvent.drop(screen.getByRole('img', { name: /Armazém em 3D/ }), { dataTransfer })
  await waitFor(() => expect(created).toHaveLength(1))
  expect(created[0]).toMatchObject({ xMm: 4950, yMm: 3050, widthMm: 2700, levelCount: 3 })
})

test('pastes a copy under the mouse, or beside the original', async () => {
  const { user } = await openEditor()
  act(() => fake.handlers!.onSelect(a1.id))
  await user.keyboard('{Control>}c{/Control}')
  expect(await screen.findByText(/Coluna A01 copiada/)).toBeInTheDocument()

  fireEvent.pointerMove(screen.getByRole('img', { name: /Armazém em 3D/ }))
  await user.keyboard('{Control>}v{/Control}')
  expect(await screen.findByText('Coluna A02 criada.')).toBeInTheDocument()
  expect(created[0]).toMatchObject({ xMm: 4950, yMm: 3050, widthMm: 2700, levelCount: 3 })

  // That spot is taken now, so the next one goes beside it.
  await user.keyboard('{Control>}v{/Control}')
  expect(await screen.findByText('Coluna A03 criada.')).toBeInTheDocument()
  expect(created[1]).toMatchObject({ xMm: 7650, yMm: 3050 })

  await user.click(screen.getByRole('button', { name: 'Mudar medidas' }))
  await user.keyboard('{Control>}v{/Control}')
  expect(created).toHaveLength(2)
})

test('two quick moves are sent in order, each with the version of the one before', async () => {
  const sent: unknown[] = []
  server.use(
    http.patch(at('/columns/{columnId}'), async ({ request }) => {
      const { version, ...change } = (await request.json()) as { version: number }
      sent.push({ version, ...change })
      if (version !== stored[0]!.version) return problem(409, 'version_conflict')
      stored = [{ ...stored[0]!, ...change, version: version + 1 }]
      return HttpResponse.json(stored[0])
    }),
  )
  const { user } = await openEditor()
  act(() => {
    fake.handlers!.onSelect(a1.id)
    fake.handlers!.onMove(a1.id, 5350, 2550)
  })
  await waitFor(() => expect(fake.racks[0]).toMatchObject({ xMm: 5350, yMm: 2550 }))
  await user.click(screen.getByRole('button', { name: 'Girar 90°' }))
  await waitFor(() => expect(sent).toHaveLength(2))
  expect(sent).toEqual([
    { version: 4, xMm: 5350, yMm: 2550, rotationDeg: 0 },
    { version: 5, xMm: 5350, yMm: 2550, rotationDeg: 90 },
  ])
  await waitFor(() => expect(fake.racks[0]).toMatchObject({ rotationDeg: 90 }))
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

test('a refused move goes back to where the rack was', async () => {
  server.use(http.patch(at('/columns/{columnId}'), () => problem(409, 'version_conflict')))
  await openEditor()
  act(() => fake.handlers!.onMove(a1.id, 5350, 2550))
  expect(await screen.findByRole('alert')).toBeInTheDocument()
  await waitFor(() => expect(fake.racks[0]).toMatchObject({ xMm: 1350, yMm: 550 }))
})

test('names the racks that overlap or leave the floor', async () => {
  stored = [a1, { ...a1, id: 'b', code: 'B01', xMm: 1500 }, { ...a1, id: 'c', code: 'C01', xMm: 9900 }]
  await openEditor()
  const warning = await screen.findByText(/Confira o lugar de/)
  expect(warning.closest('p')).toHaveTextContent('A01, B01, C01.')
})

test('falls back to the plan without WebGL', async () => {
  fake.fails = true
  const { user } = renderApp('/planta')
  expect(await screen.findByText(/3D não abriu/)).toBeInTheDocument()
  expect(document.querySelector('[data-column=A01]')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: /Estante pequena/ }))
  expect(await screen.findByText('Coluna A02 criada.')).toBeInTheDocument()
})
