import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, test } from 'vitest'
import type { components, paths } from '@/api/schema'
import {
  at,
  count,
  countLocations,
  countPage,
  problem,
  server,
  settings,
  skuPage,
} from '@/test/api-mock'
import { renderApp } from '@/test/render-app'

process.env.TZ = 'Pacific/Pago_Pago'

type Schemas = components['schemas']
type Count = Schemas['Count']

const serveCount = (value: Count) =>
  server.use(
    http.get(at('/counts/{countId}'), () => HttpResponse.json(value)),
    http.get(at('/counts'), () => countPage([value])),
  )

function record(path: keyof paths, answer: (attempt: number) => Response) {
  const sent: { key: string | null; body: unknown }[] = []
  server.use(
    http.post(at(path), async ({ request }) => {
      const text = await request.text()
      sent.push({ key: request.headers.get('Idempotency-Key'), body: text && JSON.parse(text) })
      return answer(sent.length)
    }),
  )
  return sent
}

const completed: Count = { ...count, status: 'completed', endedAt: '2027-01-10T06:00:00Z' }
const cancelled: Count = { ...completed, status: 'cancelled' }

test('shows the late count, the open one and the past ones (AC-16)', async () => {
  server.use(
    http.get(at('/stock-settings'), () =>
      HttpResponse.json({
        ...settings,
        openCountId: count.id,
        schedule: { ...settings.schedule!, status: 'overdue' },
      }),
    ),
    http.get(at('/counts'), () =>
      countPage([count, { ...completed, id: 'c2', withQuantities: true }, { ...cancelled, id: 'c3' }]),
    ),
  )
  renderApp('/contagens')
  const open = await screen.findByRole('region', { name: 'Contagem em andamento' })
  expect(open).toHaveTextContent('Iniciada em 10/01/2027, 01:00 por Ana Souza')
  expect(open).toHaveTextContent('1 de 2 localizações visitadas, 1 por visitar')
  expect(within(open).getByRole('progressbar')).toHaveAttribute('value', '1')
  expect(await screen.findByText('Contagem atrasada: venceu em 13/01/2027')).toBeInTheDocument()
  expect(screen.getByText(/é o inventário do armazém/)).toBeInTheDocument()
  const [, first, second] = screen.getAllByRole('row')
  expect(first).toHaveTextContent('Completa, com quantidadesAna SouzaConcluída1 de 2')
  expect(second).toHaveTextContent('De rotinaAna SouzaCancelada')
  // One count at a time.
  expect(screen.queryByRole('button', { name: 'Iniciar contagem' })).not.toBeInTheDocument()
})

test('fixed stock has no count to start', async () => {
  server.use(
    http.get(at('/stock-settings'), () =>
      HttpResponse.json({ ...settings, stockMode: 'fixed', schedule: null }),
    ),
  )
  renderApp('/contagens')
  expect(await screen.findByText(/são para o estoque volátil/)).toBeInTheDocument()
  expect(await screen.findByText('Nenhuma contagem anterior.')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Iniciar contagem' })).not.toBeInTheDocument()
})

async function openStart() {
  const page = renderApp('/contagens')
  await page.user.click(await screen.findByRole('button', { name: 'Iniciar contagem' }))
  const submit = () => page.user.click(screen.getByRole('button', { name: 'Iniciar contagem' }))
  return { ...page, submit }
}

test('starts a routine count, and a retry keeps the key', async () => {
  const sent = record('/counts', (attempt) =>
    attempt === 1 ? HttpResponse.error() : HttpResponse.json(count, { status: 201 }),
  )
  const { router, submit } = await openStart()
  expect(screen.getByRole('radio', { name: /De rotina/ })).toBeChecked()
  await submit()
  await screen.findByRole('alert')
  await submit()
  expect(await screen.findByRole('heading', { name: 'Contagem de 10/01/2027, 01:00' })).toBeVisible()
  expect(router.state.location.pathname).toBe('/contagens/id-count')
  expect(screen.getByRole('main')).toHaveFocus()
  expect(sent[0]!.body).toEqual({ withQuantities: false })
  expect(sent[1]).toEqual(sent[0])
})

test('leads to the count that someone else started', async () => {
  record('/counts', () => problem(409, 'count_in_progress', { countId: 'other' }))
  const { submit } = await openStart()
  await submit()
  expect(await screen.findByRole('alert')).toHaveTextContent(/Já existe uma contagem/)
  expect(screen.getByRole('link', { name: 'Ver a contagem em andamento' })).toHaveAttribute(
    'href',
    '/contagens/other',
  )
})

async function openDialog(button: string) {
  const page = renderApp('/contagens/id-count')
  await screen.findByRole('list', { name: 'Localizações não visitadas' })
  await screen.findByRole('link', { name: 'SKU001' })
  await page.user.click(screen.getByRole('button', { name: button }))
  return { ...page, dialog: screen.getByRole('dialog') }
}

test('completes after showing what is missing', async () => {
  const sent = record('/counts/{countId}/complete', () => {
    serveCount(completed)
    return HttpResponse.json(completed)
  })
  server.use(
    http.get(at('/counts/{countId}/result'), () =>
      HttpResponse.json<Schemas['CountResult']>({
        recordedProducts: 30,
        foundProducts: 15,
        foundPercent: 50,
        suggestion: 'shorter',
      }),
    ),
  )
  const { user, dialog } = await openDialog('Concluir contagem')
  expect(dialog).toHaveTextContent('Localizações não visitadas: 1A3-2')
  expect(dialog).toHaveTextContent('não encontrados: 1SKU001')
  await user.click(screen.getByRole('button', { name: 'Concluir mesmo assim' }))
  // AC-21
  const result = await screen.findByRole('region', { name: 'Resultado' })
  await waitFor(() => expect(result).toHaveTextContent('50% dos produtos'))
  expect(result).toHaveTextContent('(15 de 30)')
  expect(result).toHaveTextContent('diminuir o intervalo')
  expect(result).toHaveTextContent('O intervalo não muda sozinho')
  expect(screen.getByRole('link', { name: /Rever o intervalo/ })).toHaveAttribute(
    'href',
    '/configuracoes',
  )
  expect(screen.getByText('Contagem concluída.')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Concluir contagem' })).not.toBeInTheDocument()
  expect(screen.getByRole('main')).toHaveFocus()
  expect(sent.map(({ body }) => body)).toEqual([{ acceptIncomplete: true }])
})

test('never accepts missing items that were not shown', async () => {
  server.use(
    http.get(at('/counts/{countId}/locations'), () => countLocations([true, true])),
    http.get(at('/counts/{countId}/not-found-skus'), () => skuPage([])),
  )
  const sent = record('/counts/{countId}/complete', () => {
    server.use(http.get(at('/counts/{countId}/locations'), () => countLocations([true, false])))
    return problem(409, 'count_incomplete')
  })
  const { user } = renderApp('/contagens/id-count')
  await screen.findByText('Todas foram visitadas.')
  await screen.findByText(/^Todos os produtos com estoque no ERP/)
  await user.click(screen.getByRole('button', { name: 'Concluir contagem' }))
  await user.click(screen.getByRole('button', { name: 'Concluir contagem' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(/ainda faltam/)
  await user.click(await screen.findByRole('button', { name: 'Concluir mesmo assim' }))
  await waitFor(() => expect(sent).toHaveLength(2))
  expect(sent.map(({ body }) => body)).toEqual([
    { acceptIncomplete: false },
    { acceptIncomplete: true },
  ])
  expect(sent[1]!.key).not.toBe(sent[0]!.key)
})

test('cancels only after a confirmation', async () => {
  const sent = record('/counts/{countId}/cancel', () => {
    serveCount(cancelled)
    return HttpResponse.json(cancelled)
  })
  const { user } = await openDialog('Cancelar contagem')
  await user.click(screen.getByRole('button', { name: 'Voltar' }))
  expect(sent).toEqual([])
  await user.click(screen.getByRole('button', { name: 'Cancelar contagem' }))
  await user.click(screen.getByRole('button', { name: 'Cancelar contagem' }))
  expect(await screen.findByText('Contagem cancelada.')).toBeInTheDocument()
  expect(sent).toHaveLength(1)
  expect(screen.getByRole('main')).toHaveFocus()
  expect(screen.queryByRole('region', { name: 'Resultado' })).not.toBeInTheDocument()
})

test('explains a count that someone else closed', async () => {
  record('/counts/{countId}/cancel', () => {
    serveCount(cancelled)
    return problem(409, 'count_closed')
  })
  const { user } = await openDialog('Cancelar contagem')
  await user.click(screen.getByRole('button', { name: 'Cancelar contagem' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(/já foi concluída ou cancelada/)
  await user.click(screen.getByRole('button', { name: 'Voltar' }))
  expect(await screen.findByText('Cancelada')).toBeInTheDocument()
  expect(screen.getByRole('main')).toHaveFocus()
})

test.each<[Partial<Schemas['CountResult']>, RegExp]>([
  [{ foundPercent: 95, suggestion: 'longer' }, /aumentar o intervalo/],
  [{ foundPercent: 75, suggestion: 'none' }, /Nenhuma mudança de intervalo sugerida/],
  [{ foundPercent: null, suggestion: 'none' }, /não há comparação/],
])('explains the result %o', async (change, text) => {
  serveCount(completed)
  server.use(
    http.get(at('/counts/{countId}/result'), () =>
      HttpResponse.json({ recordedProducts: 20, foundProducts: 19, ...change }),
    ),
  )
  renderApp('/contagens/id-count')
  expect(await screen.findByText(text)).toBeInTheDocument()
  expect(screen.queryAllByRole('link', { name: /Rever o intervalo/ })).toHaveLength(
    change.suggestion === 'none' ? 0 : 1,
  )
})
