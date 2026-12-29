import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, test } from 'vitest'
import type { paths } from '@/api/schema'
import {
  at,
  columns,
  fixedColumns,
  fixedPlacement,
  layout,
  placement,
  problem,
  server,
  sku,
  skuDetail,
} from '@/test/api-mock'
import { renderApp } from '@/test/render-app'

type Browser = ReturnType<typeof renderApp>['user']
const loose = 'Unidades avulsas'

function record(path: keyof paths, answer: (attempt: number) => Response) {
  const sent: { key: string | null; body: unknown }[] = []
  server.use(
    http.post(at(path), async ({ request }) => {
      sent.push({ key: request.headers.get('Idempotency-Key'), body: await request.json() })
      return answer(sent.length)
    }),
  )
  return sent
}

const useFixed = () =>
  server.use(
    http.get(at('/layout'), () => layout(fixedColumns)),
    http.get(at('/skus/{skuId}'), () => skuDetail([fixedPlacement])),
  )

/** Waits for the location codes too, which the forms need. */
async function open(button: string) {
  const page = renderApp('/produtos/id-SKU001')
  await page.user.click(await screen.findByRole('button', { name: button }))
  await waitFor(() => expect(document.querySelector('datalist option')).toBeInTheDocument())
  return page
}
const openPlace = () => open('Registrar em um lugar')
const openMove = () => open('Mover SKU001 de A3-2')
async function openCorrect() {
  const page = renderApp('/produtos/id-SKU001')
  await page.user.click(
    await screen.findByRole('button', { name: 'Corrigir quantidade de SKU001 em A3-2' }),
  )
  return page
}

const size = (number: number) =>
  within(screen.getByRole('group', { name: `Tamanho de caixa ${number}` }))
async function fillSize(user: Browser, number: number, count: string, unitsPerBox: string) {
  await user.type(size(number).getByLabelText('Caixas fechadas'), count)
  await user.type(size(number).getByLabelText('Unidades por caixa'), unitsPerBox)
}
const press = (user: Browser, name: string) => user.click(screen.getByRole('button', { name }))

describe('placing', () => {
  test('adds up boxes of several sizes and loose units (AC-2)', async () => {
    const sent = record('/placements', () => HttpResponse.json(placement, { status: 201 }))
    const { user } = await openPlace()
    expect(screen.getByText('Total: em branco')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Localização'), 'a3-2')
    await fillSize(user, 1, '5', '12')
    await user.type(screen.getByLabelText(loose), '3')
    expect(screen.getByText('Total: 63 un.')).toBeInTheDocument()

    await press(user, 'Outro tamanho de caixa')
    expect(size(2).getByLabelText('Caixas fechadas')).toHaveFocus()
    await fillSize(user, 2, '2', '20')
    expect(screen.getByText('Total: 103 un.')).toBeInTheDocument()
    await press(user, 'Outro tamanho de caixa')
    await press(user, 'Remover tamanho de caixa 3')
    expect(screen.getByRole('button', { name: 'Outro tamanho de caixa' })).toHaveFocus()

    await user.type(screen.getByLabelText('Observação (opcional)'), 'Chegou hoje')
    await press(user, 'Registrar')
    expect(await screen.findByText('SKU001 em A3-2: 103 un.')).toBeInTheDocument()
    expect(sent[0]!.body).toEqual({
      skuId: sku.id,
      locationId: 'id-A3-2',
      quantity: {
        boxes: [
          { unitsPerBox: 12, count: 5 },
          { unitsPerBox: 20, count: 2 },
        ],
        looseUnits: 3,
      },
      note: 'Chegou hoje',
    })
  })

  test('quantity can stay blank in volatile stock', async () => {
    const sent = record('/placements', () =>
      HttpResponse.json({ ...placement, quantity: null }, { status: 201 }),
    )
    const { user } = await openPlace()
    await user.type(screen.getByLabelText('Localização'), 'A3-2')
    expect(screen.getByRole('group', { name: 'Quantidade' })).toHaveAccessibleDescription(
      /Pode ficar em branco/,
    )
    await press(user, 'Registrar')
    expect(await screen.findByText('SKU001 em A3-2: quantidade desconhecida.')).toBeInTheDocument()
    expect(sent[0]!.body).toEqual({ skuId: sku.id, locationId: 'id-A3-2' })
  })

  test('fixed stock needs the quantity', async () => {
    useFixed()
    const sent = record('/placements', () => HttpResponse.json(placement, { status: 201 }))
    const { user } = await openPlace()
    await user.type(screen.getByLabelText('Localização'), 'A3-2')
    expect(screen.queryByText(/Pode ficar em branco/)).not.toBeInTheDocument()
    await press(user, 'Registrar')
    expect(screen.getByLabelText(loose)).toHaveAccessibleDescription(/o estoque é fixo/)
    expect(screen.getByLabelText(loose)).toHaveFocus()
    expect(sent).toEqual([])
  })

  test('checks the fields before calling the API', async () => {
    const sent = record('/placements', () => HttpResponse.json(placement, { status: 201 }))
    const { user } = await openPlace()
    await press(user, 'Registrar')
    expect(screen.getByLabelText('Localização')).toHaveAccessibleDescription(/Informe a localização/)
    expect(screen.getByLabelText('Localização')).toHaveFocus()

    await user.type(screen.getByLabelText('Localização'), 'Z9-1')
    await user.type(size(1).getByLabelText('Caixas fechadas'), '2')
    await user.type(screen.getByLabelText(loose), '1,5')
    await press(user, 'Registrar')
    expect(screen.getByLabelText('Localização')).toHaveAccessibleDescription(/Não existe/)
    expect(size(1).getByLabelText('Unidades por caixa')).toHaveAccessibleDescription(/de 1 a 100.000/)
    expect(screen.getByLabelText(loose)).toHaveAccessibleDescription(/número inteiro/)

    await user.clear(size(1).getByLabelText('Caixas fechadas'))
    await user.clear(screen.getByLabelText(loose))
    await user.type(screen.getByLabelText(loose), '0')
    await press(user, 'Registrar')
    expect(screen.getByLabelText(loose)).toHaveAccessibleDescription(/pelo menos uma unidade/)
    expect(sent).toEqual([])
  })

  test('a retry keeps the key, and a new form gets a new one', async () => {
    const sent = record('/placements', () => HttpResponse.error())
    const { user } = await openPlace()
    await user.type(screen.getByLabelText('Localização'), 'A3-2')
    await press(user, 'Registrar')
    await screen.findByRole('alert')
    await press(user, 'Registrar')
    await waitFor(() => expect(sent).toHaveLength(2))
    await screen.findByRole('alert')
    await press(user, 'Cancelar')
    await press(user, 'Registrar em um lugar')
    expect(screen.getByLabelText('Localização')).toHaveValue('')
    await user.type(screen.getByLabelText('Localização'), 'A3-2')
    await press(user, 'Registrar')
    await waitFor(() => expect(sent).toHaveLength(3))
    expect(sent[1]).toEqual(sent[0])
    expect(sent[2]!.key).not.toBe(sent[0]!.key)
  })

  test('explains a location that was removed meanwhile', async () => {
    record('/placements', () => problem(409, 'location_removed'))
    const { user } = await openPlace()
    await user.type(screen.getByLabelText('Localização'), 'A3-2')
    await press(user, 'Registrar')
    expect(await screen.findByRole('alert')).toHaveTextContent(/foi removida da planta/)
  })
})

describe('moving', () => {
  const path = '/placements/{placementId}/moves'
  const to = { ...placement, id: 'p2', location: columns[0].levels[0]! }

  test('moves everything, and the focus survives the row', async () => {
    const sent = record(path, () => {
      server.use(http.get(at('/skus/{skuId}'), () => skuDetail([to])))
      return HttpResponse.json({ from: null, to })
    })
    const { user } = await openMove()
    await user.type(screen.getByLabelText('Para onde'), 'A10-1')
    await press(user, 'Mover')
    expect(
      await screen.findByText('SKU001: mudança de A3-2 para A10-1 registrada.'),
    ).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: 'A10-1' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'A3-2' })).not.toBeInTheDocument()
    expect(screen.getByRole('main')).toHaveFocus()
    expect(sent[0]!.body).toEqual({ toLocationId: 'id-A10-1' })
  })

  test('moves a part', async () => {
    const sent = record(path, () => HttpResponse.json({ from: placement, to }))
    const { user } = await openMove()
    await user.type(screen.getByLabelText('Para onde'), 'A10-1')
    await user.click(screen.getByRole('radio', { name: /Uma parte/ }))
    await press(user, 'Mover')
    expect(screen.getByLabelText(loose)).toHaveAccessibleDescription(/pelo menos uma unidade/)
    await fillSize(user, 1, '1', '12')
    await press(user, 'Mover')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(sent.map(({ body }) => body)).toEqual([
      {
        toLocationId: 'id-A10-1',
        quantity: { boxes: [{ unitsPerBox: 12, count: 1 }], looseUnits: 0 },
      },
    ])
    expect(screen.getByRole('button', { name: 'Mover SKU001 de A3-2' })).toHaveFocus()
  })

  test('does not move to the same place', async () => {
    const { user } = await openMove()
    await user.type(screen.getByLabelText('Para onde'), 'A3-2')
    await press(user, 'Mover')
    expect(screen.getByLabelText('Para onde')).toHaveAccessibleDescription(/já está neste lugar/)
  })

  test.each([
    ['insufficient_stock', /Não há essa quantidade/],
    ['stock_reserved', /unidades reservadas/],
  ])('explains %s', async (code, message) => {
    record(path, () => problem(409, code))
    const { user } = await openMove()
    await user.type(screen.getByLabelText('Para onde'), 'A10-1')
    await press(user, 'Mover')
    expect(await screen.findByRole('alert')).toHaveTextContent(message)
  })
})

describe('correcting', () => {
  const path = '/placements/{placementId}/corrections'
  const correct = (user: Browser) => press(user, 'Corrigir quantidade')

  test('starts from what is recorded and needs a reason', async () => {
    const sent = record(path, () =>
      HttpResponse.json({ ...placement, quantity: { boxes: [], looseUnits: 4, totalUnits: 4 } }),
    )
    const { user } = await openCorrect()
    expect(screen.getByText('Total: 103 un.')).toBeInTheDocument()
    await press(user, 'Remover tamanho de caixa 2')
    await user.type(screen.getByLabelText('Motivo'), ' x ')
    await correct(user)
    expect(screen.getByLabelText('Motivo')).toHaveAccessibleDescription(/3 a 300 caracteres/)
    expect(sent).toEqual([])
    await user.type(screen.getByLabelText('Motivo'), 'Contei de novo')
    await correct(user)
    expect(await screen.findByText('SKU001 em A3-2: 4 un.')).toBeInTheDocument()
    expect(sent[0]!.body).toEqual({
      version: 4,
      quantity: { boxes: [{ unitsPerBox: 12, count: 5 }], looseUnits: 3 },
      reason: 'x Contei de novo',
      releaseReservations: false,
    })
  })

  async function clearAll(user: Browser) {
    await press(user, 'Remover tamanho de caixa 2')
    await press(user, 'Remover tamanho de caixa 1')
    await user.clear(screen.getByLabelText(loose))
    await user.type(screen.getByLabelText('Motivo'), 'Contagem')
  }

  test('blank means unknown in volatile stock, and zero means gone', async () => {
    const sent = record(path, (attempt) => {
      if (attempt === 1) return HttpResponse.json({ ...placement, quantity: null })
      server.use(http.get(at('/skus/{skuId}'), () => skuDetail([])))
      return HttpResponse.json({
        ...placement,
        quantity: { boxes: [], looseUnits: 0, totalUnits: 0 },
      })
    })
    const { user } = await openCorrect()
    await clearAll(user)
    await correct(user)
    expect(await screen.findByText('SKU001 em A3-2: quantidade desconhecida.')).toBeInTheDocument()

    await press(user, 'Corrigir quantidade de SKU001 em A3-2')
    await clearAll(user)
    await user.type(screen.getByLabelText(loose), '0')
    await correct(user)
    expect(await screen.findByText('SKU001 não está mais em A3-2.')).toBeInTheDocument()
    expect(await screen.findByText(/Nenhuma localização conhecida/)).toBeInTheDocument()
    expect(screen.getByRole('main')).toHaveFocus()
    expect(sent.map(({ body }) => (body as { quantity: unknown }).quantity)).toEqual([
      null,
      { boxes: [], looseUnits: 0 },
    ])
  })

  test('blank is refused in fixed stock', async () => {
    useFixed()
    const { user } = await openCorrect()
    await clearAll(user)
    await correct(user)
    expect(screen.getByLabelText(loose)).toHaveAccessibleDescription(/Use 0 se não há mais nada/)
  })

  test('asks before taking units that orders reserved', async () => {
    useFixed()
    const sent = record(path, (attempt) =>
      attempt === 1 ? problem(409, 'stock_reserved') : HttpResponse.json(fixedPlacement),
    )
    const { user } = await openCorrect()
    await user.type(screen.getByLabelText('Motivo'), 'Contagem')
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
    await correct(user)
    expect(await screen.findByRole('alert')).toHaveTextContent(/Pedidos reservaram/)
    await user.click(screen.getByRole('checkbox', { name: /Corrigir mesmo assim/ }))
    await correct(user)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(sent[1]!.body).toMatchObject({ version: 4, releaseReservations: true })
    expect(sent[1]!.key).not.toBe(sent[0]!.key)
  })

  test('a version conflict stays explained until the dialog closes', async () => {
    const sent = record(path, () => problem(409, 'version_conflict'))
    const { user } = await openCorrect()
    // The SKU has left the location, so the refreshed list has no row for the dialog.
    server.use(http.get(at('/skus/{skuId}'), () => skuDetail([])))
    await user.type(screen.getByLabelText('Motivo'), 'Contagem')
    await correct(user)
    expect(await screen.findByRole('alert')).toHaveTextContent(/Feche e abra de novo/)
    expect(sent).toHaveLength(1)
    await press(user, 'Cancelar')
    expect(await screen.findByText(/Nenhuma localização conhecida/)).toBeInTheDocument()
  })
})
