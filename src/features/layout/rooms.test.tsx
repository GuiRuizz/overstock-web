import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, expect, test, vi } from 'vitest'
import type { components } from '@/api/schema'
import { at, columns, layout, problem, room, server } from '@/test/api-mock'
import { renderApp } from '@/test/render-app'
import type { View } from './floor-viewer'

type Room = components['schemas']['Room']

// jsdom has no WebGL. This stands in for the drawing.
const fake = vi.hoisted(() => ({ view: undefined as View | undefined }))
vi.mock('./floor-viewer', () => ({
  createFloorViewer: () => ({
    update: (view: View) => (fake.view = view),
    preview: () => {},
    floorPoint: () => null,
    look: () => {},
    dispose: () => {},
  }),
}))

const floor = { widthMm: 14_000, depthMm: 9000 }
const [a10, a3] = columns
const cold: Room = { id: 'id-cold', name: 'Câmara fria', floor: { widthMm: 6000, depthMm: 4000 }, version: 3 }
const inCold = { ...a3, roomId: cold.id }
let rooms: Room[]
let stored: components['schemas']['Column'][]

beforeEach(() => {
  rooms = [cold]
  stored = [a10, inCold]
  fake.view = undefined
  server.use(http.get(at('/layout'), () => layout(stored, floor, rooms)))
})

const picker = async () => within(await screen.findByRole('navigation', { name: 'Salas' }))
const dialog = () => within(screen.getByRole('dialog'))

test('lists the rooms and shows the chosen one, with only its racks', async () => {
  const { user, router } = renderApp('/planta')
  const cards = await picker()
  expect(cards.getByRole('link', { name: /Sala principal/ })).toHaveAttribute('aria-current', 'page')
  const card = cards.getByRole('link', { name: /Câmara fria/ })
  expect(card).toHaveTextContent('6 × 4 m, 1 estante, 3 lugares')
  expect(card).not.toHaveAttribute('aria-current')
  expect(screen.queryByRole('button', { name: 'Editar coluna A3' })).not.toBeInTheDocument()

  await user.click(card)
  expect(await screen.findByRole('heading', { name: 'Câmara fria' })).toBeInTheDocument()
  expect(card).toHaveAttribute('aria-current', 'page')
  expect(router.state.location.search).toEqual({ sala: cold.id })
  expect(screen.getByRole('button', { name: 'Editar coluna A3' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Editar coluna A10' })).not.toBeInTheDocument()
  await waitFor(() => expect(fake.view?.racks.map(({ code }) => code)).toEqual(['A3']))
  expect(fake.view?.floor).toEqual(cold.floor)
})

test('creates a room from the suggestions, and opens it', async () => {
  const sent: unknown[] = []
  server.use(
    http.post(at('/rooms'), async ({ request }) => {
      const body = (await request.json()) as Pick<Room, 'name' | 'floor'>
      sent.push(body)
      if (sent.length === 1) return problem(409, 'room_name_taken')
      const created = { ...body, id: 'id-new', version: 1 }
      rooms = [cold, created]
      return HttpResponse.json(created, { status: 201 })
    }),
  )
  const { user, router } = renderApp('/planta')
  await user.click((await picker()).getByRole('button', { name: 'Nova sala' }))
  await user.click(dialog().getByRole('button', { name: 'Criar sala' }))
  expect(dialog().getByLabelText('Nome da sala')).toHaveAccessibleDescription('Dê um nome para a sala.')
  expect(sent).toHaveLength(0)

  await user.click(dialog().getByRole('button', { name: 'Câmara fria' }))
  await user.click(dialog().getByRole('button', { name: /Pequena/ }))
  expect(dialog().getByLabelText('Largura (m)')).toHaveValue('6')
  expect(dialog().getByText('24 m²')).toBeInTheDocument()
  await user.click(dialog().getByRole('button', { name: 'Criar sala' }))
  await waitFor(() =>
    expect(dialog().getByLabelText('Nome da sala')).toHaveAccessibleDescription(/Já existe uma sala/),
  )

  await user.clear(dialog().getByLabelText('Nome da sala'))
  await user.type(dialog().getByLabelText('Nome da sala'), ' Sala 2 ')
  await user.clear(dialog().getByLabelText('Comprimento (m)'))
  await user.type(dialog().getByLabelText('Comprimento (m)'), '4,5')
  await user.click(dialog().getByRole('button', { name: 'Criar sala' }))
  expect(await screen.findByText(/Sala “Sala 2” criada/)).toBeInTheDocument()
  expect(sent[1]).toEqual({ name: 'Sala 2', floor: { widthMm: 6000, depthMm: 4500 } })
  await waitFor(() => expect(router.state.location.search).toEqual({ sala: 'id-new' }))
  expect(await screen.findByRole('heading', { name: 'Sala 2' })).toBeInTheDocument()
})

test('renames and resizes a room with the version that was seen', async () => {
  let sent: unknown
  server.use(
    http.patch(at('/rooms/{roomId}'), async ({ request, params }) => {
      sent = { id: params.roomId, body: await request.json() }
      return HttpResponse.json({ ...cold, name: 'Frios', version: 4 })
    }),
  )
  const { user } = renderApp(`/planta?sala=${cold.id}`)
  await user.click(await screen.findByRole('button', { name: 'Editar sala' }))
  const name = dialog().getByLabelText('Nome da sala')
  expect(name).toHaveValue('Câmara fria')
  await user.clear(name)
  await user.type(name, 'Frios')
  await user.click(dialog().getByRole('button', { name: 'Salvar sala' }))
  expect(await screen.findByText('Sala “Frios” salva.')).toBeInTheDocument()
  expect(sent).toEqual({ id: cold.id, body: { version: 3, name: 'Frios', floor: cold.floor } })
})

test('says why a room with racks stays, and removes an empty one', async () => {
  let empty = false
  server.use(
    http.delete(at('/rooms/{roomId}'), () => {
      if (!empty) return problem(409, 'room_not_empty')
      rooms = []
      stored = [a10]
      return new HttpResponse(null, { status: 204 })
    }),
  )
  const { user } = renderApp(`/planta?sala=${cold.id}`)
  await user.click(await screen.findByRole('button', { name: 'Remover sala' }))
  await user.click(dialog().getByRole('button', { name: 'Remover sala' }))
  expect(await dialog().findByRole('alert')).toHaveTextContent(/Ainda há estantes/)
  empty = true
  await user.click(dialog().getByRole('button', { name: 'Remover sala' }))
  expect(await screen.findByText('Sala “Câmara fria” removida.')).toBeInTheDocument()
  expect(await screen.findByRole('heading', { name: room.name })).toBeInTheDocument()
  // The last one has to stay.
  await waitFor(() =>
    expect(screen.queryByRole('button', { name: 'Remover sala' })).not.toBeInTheDocument(),
  )
})

test('a column can change rooms', async () => {
  let sent: unknown
  server.use(
    http.patch(at('/columns/{columnId}'), async ({ request }) => {
      sent = await request.json()
      return HttpResponse.json({ ...a10, roomId: cold.id })
    }),
  )
  const { user } = renderApp('/planta')
  await user.click(await screen.findByRole('button', { name: 'Editar coluna A10' }))
  await user.selectOptions(screen.getByLabelText('Sala'), 'Câmara fria')
  await user.click(screen.getByRole('button', { name: 'Salvar alterações' }))
  expect(await screen.findByText('Alterações da coluna A10 salvas.')).toBeInTheDocument()
  expect(sent).toEqual({ version: a10.version, roomId: cold.id })
})
