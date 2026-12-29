import { screen, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, test } from 'vitest'
import type { components } from '@/api/schema'
import { at, placement, server, users } from '@/test/api-mock'
import { renderApp } from '@/test/render-app'

process.env.TZ = 'Pacific/Pago_Pago'

type Movement = components['schemas']['StockMovement']
const movement: Movement = {
  id: 'm1',
  occurredAt: '2027-01-10T04:00:00Z',
  userId: users[0]!.id,
  userName: 'Ana Souza',
  skuId: 'id-SKU001',
  skuCode: 'SKU001',
  locationId: 'id-A3-2',
  locationCode: 'A3-2',
  before: { present: false, quantity: null },
  after: { present: true, quantity: placement.quantity },
  units: null,
  reason: 'corrected',
  note: 'Contei de novo',
  orderId: null,
}

function recordQueries(items: Movement[] = [movement]) {
  const queries: Record<string, string>[] = []
  server.use(
    http.get(at('/stock-movements'), ({ request }) => {
      queries.push(Object.fromEntries(new URL(request.url).searchParams))
      return HttpResponse.json({ items, nextCursor: null })
    }),
  )
  return queries
}

test('shows who changed what, before and after', async () => {
  recordQueries([
    movement,
    {
      ...movement,
      id: 'm2',
      reason: 'picked',
      note: null,
      units: 3,
      before: { present: true, quantity: null },
      after: { present: true, quantity: null },
    },
    { ...movement, id: 'm3', reason: 'something_new' as Movement['reason'] },
  ])
  renderApp('/historico')
  await screen.findAllByRole('link', { name: 'SKU001' })
  const [, first, second, third] = screen.getAllByRole('row')
  expect(first).toHaveTextContent('10/01/2027, 01:00Ana SouzaSKU001A3-2CorreçãoContei de novo')
  expect(first).toHaveTextContent('Não registrado aqui103 un.5 × 12, 2 × 20, 3 avulsas')
  expect(second).toHaveTextContent('Retirada para pedido, 3 un.Quantidade desconhecida')
  expect(third).toHaveTextContent('Outra alteração')
})

test('filters by days of the warehouse, place and person', async () => {
  const queries = recordQueries()
  const { user } = renderApp('/historico?skuId=id-SKU001')
  await screen.findByRole('option', { name: 'João Lima' })
  await waitFor(() => expect(document.querySelector('datalist option')).toBeInTheDocument())
  await user.type(screen.getByLabelText('De'), '2027-01-10')
  await user.type(screen.getByLabelText('Até'), '2027-01-10')
  await user.type(screen.getByLabelText('Localização'), 'a3-2')
  await user.selectOptions(screen.getByLabelText('Quem'), 'João Lima')
  await user.click(screen.getByRole('button', { name: 'Filtrar' }))
  await waitFor(() =>
    expect(queries.at(-1)).toEqual({
      skuId: 'id-SKU001',
      locationId: 'id-A3-2',
      userId: users[1]!.id,
      from: '2027-01-10T03:00:00.000Z',
      to: '2027-01-11T03:00:00.000Z',
    }),
  )
  expect(screen.getByRole('button', { name: 'Filtrar' })).toHaveFocus()
  expect(screen.getByLabelText('Localização')).toHaveValue('A3-2')
  expect(screen.getByLabelText('Quem')).toHaveValue(users[1]!.id)

  await user.click(screen.getByRole('link', { name: 'Limpar filtros' }))
  await waitFor(() => expect(screen.getByLabelText('De')).toHaveValue(''))
  expect(screen.getByLabelText('Localização')).toHaveValue('')
  expect(screen.getByRole('button', { name: 'Filtrar' })).toHaveFocus()
  expect(screen.queryByText(/Só o produto/)).not.toBeInTheDocument()
})

test('a year typed with two digits is refused, also in the address', async () => {
  const queries = recordQueries([])
  const { user } = renderApp('/historico?from=0027-01-10&to=0027-01-10')
  await screen.findByText('Nenhuma alteração de estoque ainda.')
  await user.type(screen.getByLabelText('De'), '0027-01-10')
  await user.click(screen.getByRole('button', { name: 'Filtrar' }))
  expect(screen.getByLabelText('De')).toHaveAccessibleDescription(/ano de 2000 a 2999/)
  expect(screen.getByLabelText('De')).toHaveFocus()
  expect(queries).toEqual([{}])
})

test('refuses filters that make no sense', async () => {
  const queries = recordQueries([])
  const { user } = renderApp('/historico?from=ontem')
  expect(await screen.findByText('Nenhuma alteração de estoque ainda.')).toBeInTheDocument()
  await waitFor(() => expect(document.querySelector('datalist option')).toBeInTheDocument())
  await user.type(screen.getByLabelText('De'), '2027-01-11')
  await user.type(screen.getByLabelText('Até'), '2027-01-10')
  await user.type(screen.getByLabelText('Localização'), 'Z1')
  await user.click(screen.getByRole('button', { name: 'Filtrar' }))
  expect(screen.getByLabelText('Até')).toHaveFocus()
  expect(screen.getByLabelText('Até')).toHaveAccessibleDescription(/antes do início/)
  expect(screen.getByLabelText('Localização')).toHaveAccessibleDescription(/Não existe/)
  expect(queries).toEqual([{}])
})

test('opens with the filter of a product', async () => {
  const queries = recordQueries([])
  const { user } = renderApp('/produtos/id-SKU001')
  await user.click(await screen.findByRole('link', { name: 'Ver histórico do produto' }))
  expect(await screen.findByText('Nenhuma alteração com estes filtros.')).toBeInTheDocument()
  expect(await screen.findByText('SKU001')).toBeInTheDocument()
  expect(queries).toEqual([{ skuId: 'id-SKU001' }])
})
