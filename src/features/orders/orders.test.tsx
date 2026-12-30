import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, expect, test, vi } from 'vitest'
import type { components } from '@/api/schema'
import type { View } from '@/features/layout/floor-viewer'
import { admin, at, columns, layout, me, problem, server } from '@/test/api-mock'
import { renderApp } from '@/test/render-app'
import { marksOf } from './order-floor'

type Schemas = components['schemas']

// jsdom has no WebGL. This stands in for the drawing.
const fake = vi.hoisted(() => ({ view: undefined as View | undefined, editable: true }))
vi.mock('@/features/layout/floor-viewer', () => ({
  createFloorViewer: (_: HTMLElement, handlers: unknown) => {
    fake.editable = handlers !== undefined
    return { update: (view: View) => (fake.view = view), look: () => {}, dispose: () => {} }
  },
}))

const [first, second] = columns[1].levels
const seen = '2027-01-10T04:00:00Z'
const session: Schemas['PickingSession'] = {
  pickerId: admin.id,
  pickerName: admin.displayName,
  startedAt: seen,
  expiresAt: '2027-01-10T06:00:00Z',
}
const line: Schemas['OrderLine'] = {
  id: 'line-1',
  skuId: 'id-SKU001',
  skuCode: 'SKU001',
  name: 'Calça jeans',
  photoUrl: null,
  barcode: '0789',
  unresolved: false,
  orderedUnits: 3,
  pickedUnits: 0,
  missingUnits: 0,
  returnUnits: 0,
  locationUnknown: false,
  tasks: [{ location: first!, units: 3, lastSeenAt: seen, possiblyOutdated: true }],
  otherLocations: [
    { location: second!, recordedNow: false, lastSeenAt: seen, possiblyOutdated: false },
  ],
  picks: [],
}
const summary: Schemas['OrderSummary'] = {
  id: 'id-order',
  number: '1001',
  status: 'open',
  returnsPending: false,
  lineCount: 1,
  importedAt: seen,
}
const open: Schemas['OrderDetail'] = { order: summary, session: null, lines: [line] }
const picking: Schemas['OrderDetail'] = {
  order: { ...summary, status: 'picking' },
  session,
  lines: [line],
}
const pick = { id: 'pick-1', location: first!, units: 3, confirmedAt: seen }
const picked: Schemas['OrderDetail'] = {
  ...picking,
  lines: [{ ...line, pickedUnits: 3, tasks: [], picks: [pick] }],
}

let current: Schemas['OrderDetail']
let sent: { path: string; key: string | null; body: unknown }[]

/** Answers a command, and later loads, with the order as it is afterwards. */
function answer(
  path: Parameters<typeof at>[0],
  respond: () => Schemas['OrderDetail'] | Response,
) {
  server.use(
    http.post(at(path), async ({ request }) => {
      const text = await request.text()
      sent.push({
        path: new URL(request.url).pathname.replace('/api/v1/orders/id-order/', ''),
        key: request.headers.get('Idempotency-Key'),
        body: text && JSON.parse(text),
      })
      const result = respond()
      if (result instanceof Response) return result
      current = result
      return HttpResponse.json(result)
    }),
  )
}

beforeEach(() => {
  current = picking
  sent = []
  fake.view = undefined
  server.use(
    http.get(at('/orders/{orderId}'), () => HttpResponse.json(current)),
    http.get(at('/layout'), () => layout(columns, { widthMm: 10_000, depthMm: 6000 })),
  )
})

async function openOrder() {
  const page = renderApp('/pedidos/id-order')
  await screen.findByRole('heading', { name: 'Pedido 1001' })
  return page
}
const button = (name: string | RegExp) => screen.getByRole('button', { name })

test('lists open orders first, and filters by list and number', async () => {
  const queries: string[] = []
  server.use(
    http.get(at('/orders'), ({ request }) => {
      queries.push(new URL(request.url).search)
      return HttpResponse.json<Schemas['OrderPage']>({ items: [summary], nextCursor: null })
    }),
  )
  const { user, router } = renderApp('/pedidos')
  expect(await screen.findByRole('link', { name: '1001' })).toHaveAttribute('href', '/pedidos/id-order')
  expect(queries).toEqual(['?status=open'])
  await user.click(screen.getByRole('link', { name: 'Com devolução' }))
  await user.type(screen.getByRole('searchbox'), '10{Enter}')
  await waitFor(() => expect(queries.at(-1)).toBe('?returnsPending=true&number=10'))
  expect(router.state.location.search).toEqual({ list: 'returns', number: '10' })
})

test('starting shows what to take, where, and only looks at the drawing', async () => {
  current = open
  answer('/orders/{orderId}/picking/start', () => picking)
  const { user } = await openOrder()
  expect(screen.queryByRole('button', { name: /Peguei/ })).not.toBeInTheDocument()
  await user.click(button('Começar a separar'))
  expect(await screen.findByText('Separação iniciada.')).toBeInTheDocument()

  const item = within(screen.getByRole('listitem', { name: 'SKU001' }))
  expect(item.getByText(/Pegar 3 un\. em/)).toHaveTextContent('A3-1') // AC-1
  expect(item.getByText('Pode ter mudado de lugar')).toBeInTheDocument() // AC-18
  expect(item.getByText(/já esteve lá/)).toHaveTextContent('A3-2')
  await waitFor(() => expect(fake.view?.marks?.get('id-A3')?.get(1)).toBe('A3-1: 3 un.'))
  expect(fake.editable).toBe(false)
})

test('goes from room to room, and says in which one each item is', async () => {
  const cold = { id: 'id-cold', name: 'Câmara fria', floor: { widthMm: 6000, depthMm: 4000 }, version: 1 }
  const inCold = { ...columns[0], roomId: cold.id }
  const second = { ...line, id: 'line-2', skuCode: 'SKU002', tasks: [{ ...line.tasks[0]!, location: inCold.levels[0]!, units: 5 }] }
  current = { ...picking, lines: [line, second] }
  server.use(
    http.get(at('/layout'), () => layout([inCold, columns[1]], { widthMm: 10_000, depthMm: 6000 }, [cold])),
  )
  answer('/orders/{orderId}/picks', () => ({ ...picking, lines: [picked.lines[0]!, second] }))
  const { user } = await openOrder()
  const item = within(await screen.findByRole('listitem', { name: 'SKU002' }))
  await waitFor(() => expect(item.getByText(/Pegar 5 un\. em/)).toHaveTextContent('(Câmara fria)'))
  expect(button('Sala principal: 3 un.')).toHaveAttribute('aria-pressed', 'true')
  await waitFor(() => expect(fake.view?.racks.map(({ code }) => code)).toEqual(['A3']))
  await user.click(button('Peguei 3 un.'))
  // Nothing is left in the first room.
  expect(await screen.findByRole('button', { name: 'Câmara fria: 5 un.', pressed: true })).toBeInTheDocument()
  await waitFor(() => expect(fake.view?.racks.map(({ code }) => code)).toEqual(['A10']))
})

test('items at the same level share a mark', () => {
  const marks = marksOf([line, { ...line, id: 'line-2', tasks: [{ ...line.tasks[0]!, units: 4 }] }])
  expect([...marks.get('id-A3')!]).toEqual([[1, 'A3-1: 7 un.']])
})

test('confirms with one button, can undo, and completes', async () => {
  answer('/orders/{orderId}/picks', () => picked)
  answer('/orders/{orderId}/picks/{pickId}/undo', () => picking)
  answer('/orders/{orderId}/picking/complete', () => ({
    order: { ...summary, status: 'picked' },
    session: null,
    lines: [{ ...line, pickedUnits: 3, tasks: [] }],
  }))
  const { user } = await openOrder()
  await user.click(button('Peguei 3 un.'))
  await user.click(await screen.findByRole('button', { name: /Desfazer/ }))
  await user.click(await screen.findByRole('button', { name: 'Peguei 3 un.' }))
  expect(await screen.findByText('Itens: 1 de 1 separados')).toBeInTheDocument()
  await user.click(button('Concluir separação'))
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Concluir separação' }))
  expect(await screen.findByText('Pedido separado.')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Desfazer|Concluir|liberar/i })).not.toBeInTheDocument()

  const body = { lineId: 'line-1', locationId: first!.id, units: 3 }
  expect(sent.map(({ path, body }) => ({ path, body }))).toEqual([
    { path: 'picks', body },
    { path: 'picks/pick-1/undo', body: '' },
    { path: 'picks', body },
    { path: 'picking/complete', body: { acceptMissing: false } },
  ])
  // The same pick again is another pick.
  expect(new Set(sent.map(({ key }) => key)).size).toBe(4)
})

test('another quantity and place, checked before sending', async () => {
  answer('/orders/{orderId}/picks', () => picking)
  const { user } = await openOrder()
  await user.click(button('Outra quantidade ou lugar'))
  const units = screen.getByRole('textbox', { name: /Unidades/ })
  const place = screen.getByRole('combobox', { name: /localização/ })
  expect(units).toHaveValue('3')
  expect(place).toHaveValue('A3-1')
  await user.clear(units)
  await user.type(units, '4')
  await user.clear(place)
  await user.type(place, 'zz')
  await user.click(button('Confirmar'))
  expect(screen.getByText('Informe no máximo 3.')).toBeInTheDocument()
  expect(screen.getByText('Não existe localização com este código.')).toBeInTheDocument()
  await user.clear(units)
  await user.type(units, '1')
  await user.clear(place)
  await user.click(button('Confirmar'))
  expect(await screen.findByText('SKU001: 1 un. separadas.')).toBeInTheDocument()
  expect(sent.map(({ body }) => body)).toEqual([{ lineId: 'line-1', locationId: null, units: 1 }])
})

test('reports a product that is not there, and where it was', async () => {
  answer('/orders/{orderId}/not-found-reports', () => ({
    ...picking,
    lines: [{ ...line, tasks: [], otherLocations: [], locationUnknown: true }],
  }))
  const { user } = await openOrder()
  await user.click(button('Não encontrei'))
  await user.type(screen.getByRole('combobox', { name: /outro lugar/ }), 'a3-2')
  await user.click(button('Confirmar que não está'))
  expect(await screen.findByText(/Não há lugar registrado/)).toBeInTheDocument()
  expect(button('Informar o que peguei')).toBeInTheDocument()
  expect(sent[0]!.body).toEqual({
    lineId: 'line-1',
    locationId: first!.id,
    foundAtLocationId: second!.id,
  })
})

test('a cancelled order only takes returns', async () => {
  current = {
    order: { ...summary, status: 'cancelled', returnsPending: true },
    session: null,
    lines: [{ ...line, orderedUnits: 0, pickedUnits: 2, returnUnits: 2, tasks: [] }],
  }
  answer('/orders/{orderId}/returns', () => ({
    ...current,
    order: { ...current.order, returnsPending: false },
    lines: [{ ...line, orderedUnits: 0, tasks: [] }],
  }))
  const { user } = await openOrder()
  expect(screen.queryByRole('button', { name: /Peguei|Começar|Concluir/ })).not.toBeInTheDocument()
  await user.click(button('Devolver ao estoque'))
  await user.click(button('Confirmar devolução'))
  expect(screen.getByText('Informe a localização.')).toBeInTheDocument()
  await user.type(screen.getByRole('combobox', { name: 'Localização' }), 'A3-2')
  await user.click(button('Confirmar devolução'))
  expect(await screen.findByText('SKU001: 2 un. devolvidas.')).toBeInTheDocument()
  expect(sent[0]!.body).toEqual({ lineId: 'line-1', locationId: second!.id, units: 2 })
})

test('says why an order cannot start, with the way to the other one', async () => {
  current = open
  answer('/orders/{orderId}/picking/start', () => problem(409, 'picker_busy', { orderId: 'other' }))
  const { user } = await openOrder()
  await user.click(button('Começar a separar'))
  expect(await screen.findByRole('link', { name: /Abrir o pedido/ })).toHaveAttribute('href', '/pedidos/other')
})

test('stock staff see an order of someone else without its buttons', async () => {
  server.use(me({ ...admin, id: 'someone', role: 'staff' }))
  await openOrder()
  expect(screen.getByText(/Ana Souza está separando/)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Peguei|Liberar|Concluir/ })).not.toBeInTheDocument()
  expect(within(screen.getByRole('navigation', { name: 'Principal' })).getAllByRole('link')).toHaveLength(2)
})

test('a pick refused because the session ended loads the order again', async () => {
  answer('/orders/{orderId}/picks', () => {
    current = open
    return problem(409, 'session_expired')
  })
  const { user } = await openOrder()
  await user.click(button('Peguei 3 un.'))
  expect(await screen.findByRole('button', { name: 'Começar a separar' })).toBeInTheDocument()
  expect(screen.getByText(/ficou 2 horas sem ações/)).toBeInTheDocument()
})

const fixedTask = (level: number, units: number) => ({
  location: { ...columns[1].levels[level]!, stockMode: 'fixed' as const },
  units,
  lastSeenAt: seen,
  possiblyOutdated: false,
})
const fixedLine = { ...line, orderedUnits: 9, tasks: [fixedTask(0, 5), fixedTask(1, 2)], missingUnits: 2 }

test('fixed mode: takes from each reserved place, and looks again for what is missing', async () => {
  current = { ...picking, lines: [fixedLine] }
  answer('/orders/{orderId}/picks', () => ({
    ...picking,
    lines: [{ ...fixedLine, pickedUnits: 1, tasks: [fixedTask(0, 4), fixedTask(1, 2)] }],
  }))
  answer('/orders/{orderId}/picking/reallocate', () => ({
    ...picking,
    lines: [{ ...fixedLine, tasks: [fixedTask(0, 5), fixedTask(1, 4)], missingUnits: 0 }],
  }))
  const { user } = await openOrder()
  expect(screen.getByText(/Faltam 2 un\./)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Outra quantidade|Concluir/ })).not.toBeInTheDocument()
  expect(screen.getByText(/Para concluir, confirme antes/)).toBeInTheDocument()

  await user.click(button('Peguei 2 un. de A3-2'))
  expect(await screen.findByText('SKU001: 2 un. separadas.')).toBeInTheDocument()
  await user.click(button('Peguei menos de A3-1'))
  expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
  const units = screen.getByRole('textbox', { name: /Unidades/ })
  await user.clear(units)
  await user.type(units, '5')
  await user.click(button('Confirmar'))
  expect(screen.getByText('Informe no máximo 4.')).toBeInTheDocument()
  await user.clear(units)
  await user.type(units, '3')
  await user.click(button('Confirmar'))
  expect(await screen.findByText('SKU001: 3 un. separadas.')).toBeInTheDocument()

  await user.click(button('Procurar de novo'))
  expect(await screen.findByText('SKU001: unidades reservadas.')).toBeInTheDocument()
  expect(screen.queryByText(/Faltam/)).not.toBeInTheDocument()
  expect(sent.map(({ path, body }) => ({ path, body }))).toEqual([
    { path: 'picks', body: { lineId: 'line-1', locationId: second!.id, units: 2 } },
    { path: 'picks', body: { lineId: 'line-1', locationId: first!.id, units: 3 } },
    { path: 'picking/reallocate', body: '' },
  ])
})

test('fixed mode: reports one of the places, and completes without what is missing', async () => {
  current = { ...picking, lines: [fixedLine] }
  answer('/orders/{orderId}/not-found-reports', () => ({
    ...picking,
    lines: [{ ...fixedLine, tasks: [], missingUnits: 9 }],
  }))
  const { user } = await openOrder()
  await user.click(button('Não encontrei em A3-2'))
  await user.click(button('Confirmar que não está'))
  expect(await screen.findByText(/A3-2 ficou marcado/)).toBeInTheDocument()
  expect(sent[0]!.body).toEqual({ lineId: 'line-1', locationId: second!.id })
  // No free place is left, so there is nothing to say about where it came from.
  expect(screen.queryByRole('button', { name: /Peguei|Informar/ })).not.toBeInTheDocument()
  expect(button('Concluir separação')).toBeInTheDocument()
})
