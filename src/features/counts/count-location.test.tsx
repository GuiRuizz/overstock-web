import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, expect, test } from 'vitest'
import type { components } from '@/api/schema'
import {
  at,
  columns,
  count,
  countLocations,
  placement,
  problem,
  server,
  sku,
  skuPage,
} from '@/test/api-mock'
import { renderApp } from '@/test/render-app'

type Schemas = components['schemas']

const [first, second] = columns[1].levels
const shirt: Schemas['Sku'] = { ...sku, id: 'id-SKU002', code: 'SKU002', name: 'Camisa', barcode: '0456' }
const other: Schemas['Placement'] = { ...placement, id: 'p2', sku: shirt }
let version: number
let placements: Schemas['Placement'][]
let sent: { key: string | null; path: string; body: unknown }[]

function answerFinish(answer: () => Response) {
  server.use(
    http.post(at('/counts/{countId}/locations/{locationId}/finish'), async ({ request, params }) => {
      const key = request.headers.get('Idempotency-Key')
      sent.push({ key, path: String(params.locationId), body: await request.json() })
      return answer()
    }),
  )
}

beforeEach(() => {
  version = 7
  placements = [placement, other]
  sent = []
  server.use(
    http.get(at('/locations/{locationId}'), ({ params }) =>
      HttpResponse.json<Schemas['LocationContents']>({
        location: params.locationId === first!.id ? first! : second!,
        version,
        placements,
      }),
    ),
    http.get(at('/counts/{countId}/locations'), () => countLocations([false, false])),
    http.get(at('/skus'), ({ request }) => {
      const q = new URL(request.url).searchParams.get('q')
      return skuPage([sku, shirt].filter((item) => item.barcode === q || item.name.includes(q ?? '')))
    }),
  )
  answerFinish(() =>
    HttpResponse.json<Schemas['FinishLocationResult']>({
      contents: { location: first!, version: version + 1, placements },
      count: { ...count, visitedLocations: 2 },
    }),
  )
})

const open = async () => {
  const page = renderApp(`/contagens/${count.id}/localizacoes/${first!.id}`)
  await screen.findByRole('list', { name: 'Produtos em A3-1' }).catch(() => undefined)
  return page
}
const search = () => screen.getByRole('searchbox')
const row = (code: string) => within(screen.getByRole('group', { name: code }))

test('sends the marked products and goes to the next location (AC-17)', async () => {
  const { user, router } = await open()
  expect(screen.getByText(/Ao finalizar, esses produtos saem/)).toHaveTextContent('SKU001, SKU002')
  await user.click(row('SKU001').getByRole('checkbox'))
  expect(screen.getByText(/Ao finalizar, esse produto sai/)).toHaveTextContent('SKU002')
  await user.click(screen.getByRole('button', { name: 'Finalizar A3-1 com 1 produto' }))
  await waitFor(() =>
    expect(router.state.location.pathname).toBe(`/contagens/${count.id}/localizacoes/${second!.id}`),
  )
  expect(sent).toEqual([
    { key: expect.any(String), path: first!.id, body: { version: 7, skus: [{ skuId: sku.id }] } },
  ])
  expect(await screen.findByText('A3-1 contada.')).toBeInTheDocument()
  // Nothing that was marked at the last location stays marked here.
  expect(await screen.findByRole('list', { name: 'Produtos em A3-2' })).toBeInTheDocument()
  expect(row('SKU001').getByRole('checkbox')).not.toBeChecked()
})

test('an empty location is said on the button', async () => {
  placements = []
  const { user } = await open()
  await user.click(await screen.findByRole('button', { name: 'Finalizar: A3-1 está vazia' }))
  await waitFor(() => expect(sent[0]?.body).toEqual({ version: 7, skus: [] }))
})

test('a scanned barcode marks or adds the product, ready for the next scan', async () => {
  placements = [placement]
  const { user } = await open()
  await user.type(search(), '0789{Enter}')
  await waitFor(() => expect(row('SKU001').getByRole('checkbox')).toBeChecked())
  expect(search()).toHaveValue('')
  expect(search()).toHaveFocus()
  await user.type(search(), '0456{Enter}')
  expect(await screen.findByText('SKU002 marcado: Camisa.')).toBeInTheDocument()
  expect(row('SKU002').getByText('Não estava registrado aqui.')).toBeInTheDocument()
})

test('a name gives a list to choose from', async () => {
  placements = []
  const { user } = await open()
  await user.type(await screen.findByRole('searchbox'), 'Camisa{Enter}')
  await user.click(await screen.findByRole('button', { name: 'Adicionar SKU002' }))
  expect(row('SKU002').getByRole('checkbox')).toBeChecked()
  expect(screen.queryByRole('list', { name: 'Produtos encontrados' })).not.toBeInTheDocument()
})

test('a full count needs each quantity', async () => {
  server.use(
    http.get(at('/counts/{countId}'), () => HttpResponse.json({ ...count, withQuantities: true })),
  )
  const { user } = await open()
  await user.click(screen.getByRole('button', { name: /marcar todos/ }))
  await user.type(row('SKU002').getByLabelText('Unidades avulsas'), '4')
  await user.click(screen.getByRole('button', { name: 'Finalizar A3-1 com 2 produtos' }))
  expect(row('SKU001').getByLabelText('Unidades avulsas')).toHaveFocus()
  expect(sent).toHaveLength(0)
  await user.type(row('SKU001').getByLabelText('Caixas fechadas'), '2')
  await user.type(row('SKU001').getByLabelText('Unidades por caixa'), '12')
  await user.click(screen.getByRole('button', { name: 'Finalizar A3-1 com 2 produtos' }))
  await waitFor(() =>
    expect(sent[0]?.body).toEqual({
      version: 7,
      skus: [
        { skuId: sku.id, quantity: { boxes: [{ unitsPerBox: 12, count: 2 }], looseUnits: 0 } },
        { skuId: shirt.id, quantity: { boxes: [], looseUnits: 4 } },
      ],
    }),
  )
})

test('when someone changed the location, shows it again and keeps the marks', async () => {
  placements = [placement]
  const { user } = await open()
  await user.click(row('SKU001').getByRole('checkbox'))
  answerFinish(() => problem(409, 'version_conflict'))
  version = 8
  placements = [placement, other]
  await user.click(screen.getByRole('button', { name: 'Finalizar A3-1 com 1 produto' }))
  await user.click(await screen.findByRole('button', { name: 'Ver o registro atual' }))
  expect(await screen.findByRole('group', { name: 'SKU002' })).toBeInTheDocument()
  expect(row('SKU001').getByRole('checkbox')).toBeChecked()
  await user.click(screen.getByRole('button', { name: 'Finalizar A3-1 com 1 produto' }))
  await waitFor(() => expect(sent[1]?.body).toEqual({ version: 8, skus: [{ skuId: sku.id }] }))
})

test('a closed count takes no more records', async () => {
  server.use(
    http.get(at('/counts/{countId}'), () => HttpResponse.json({ ...count, status: 'cancelled' })),
  )
  renderApp(`/contagens/${count.id}/localizacoes/${first!.id}`)
  expect(await screen.findByText(/não recebe mais registros/)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Finalizar/ })).not.toBeInTheDocument()
})
