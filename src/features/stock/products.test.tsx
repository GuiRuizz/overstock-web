import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, test } from 'vitest'
import type { components } from '@/api/schema'
import {
  at,
  columns,
  connection,
  fixedColumns,
  fixedPlacement,
  layout,
  placement,
  problem,
  server,
  sku,
  skuDetail,
  skuPage,
} from '@/test/api-mock'
import { renderApp } from '@/test/render-app'

// Far behind the warehouse, so a time shown in the browser's time zone would be wrong.
process.env.TZ = 'Pacific/Pago_Pago'

type Schemas = components['schemas']
const fixed = () => server.use(http.get(at('/layout'), () => layout(fixedColumns)))

/** Answers with the SKU and keeps the query of each request. */
function recordSearches(answer = () => skuPage([sku])) {
  const queries: Record<string, string>[] = []
  server.use(
    http.get(at('/skus'), ({ request }) => {
      queries.push(Object.fromEntries(new URL(request.url).searchParams))
      return answer()
    }),
  )
  return queries
}

describe('products', () => {
  test('searches by text inside the chosen list', async () => {
    const queries = recordSearches()
    const { user, router } = renderApp('/produtos')
    await screen.findByRole('link', { name: 'SKU001' })
    expect(screen.getByRole('link', { name: 'Todos' })).toHaveAttribute('aria-current', 'page')
    await user.click(screen.getByRole('link', { name: 'Precisam de localização' }))
    await user.type(screen.getByLabelText('Nome, SKU ou código de barras'), ' 0789 {Enter}')
    await waitFor(() => expect(queries.at(-1)).toEqual({ q: '0789', list: 'needs_location' }))
    expect(screen.getByRole('link', { name: 'Precisam de localização' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(screen.getByRole('link', { name: 'Todos' })).not.toHaveAttribute('aria-current')

    router.history.back()
    await waitFor(() =>
      expect(screen.getByLabelText('Nome, SKU ou código de barras')).toHaveValue(''),
    )
  })

  test('fixed mode: leads to the products that were not found', async () => {
    fixed()
    recordSearches()
    server.use(
      http.get(at('/placements/reported-missing'), () =>
        HttpResponse.json<Schemas['PlacementPage']>({
          items: [{ ...fixedPlacement, reportedMissingAt: '2027-01-10T04:00:00Z' }],
          nextCursor: null,
        }),
      ),
    )
    const { user } = renderApp('/produtos')
    await user.click(await screen.findByRole('link', { name: 'Conferir' }))
    const row = within(await screen.findByRole('row', { name: /SKU001/ }))
    expect(row.getByRole('link', { name: /A3-2/ })).toBeInTheDocument()
    expect(row.getByText(/Não encontrado em/)).toBeInTheDocument()
    expect(row.getByRole('button', { name: /Corrigir/ })).toBeInTheDocument()
  })

  test('a second barcode scan replaces the first', async () => {
    const queries = recordSearches()
    const { user } = renderApp('/produtos')
    await screen.findByRole('link', { name: 'SKU001' })
    await user.type(screen.getByLabelText('Nome, SKU ou código de barras'), '0789{Enter}')
    await waitFor(() => expect(queries.at(-1)).toEqual({ q: '0789' }))
    await user.keyboard('0790{Enter}')
    await waitFor(() => expect(queries.at(-1)).toEqual({ q: '0790' }))
  })

  test('keeps a barcode of digits from the address as text', async () => {
    const queries = recordSearches()
    renderApp('/produtos?q=7891234567895')
    await waitFor(() => expect(queries.at(-1)).toEqual({ q: '7891234567895' }))
  })

  test('loads the next page with the cursor', async () => {
    server.use(
      http.get(at('/skus'), ({ request }) =>
        new URL(request.url).searchParams.get('cursor')
          ? skuPage([{ ...sku, id: 'id-2', code: 'SKU002' }])
          : skuPage([sku], 'p2'),
      ),
    )
    const { user } = renderApp('/produtos')
    await user.click(await screen.findByRole('button', { name: 'Carregar mais produtos' }))
    expect(await screen.findByRole('link', { name: 'SKU002' })).toBeInTheDocument()
    expect(screen.getByText('Fim da lista.')).toHaveFocus()
  })

  test('says when nothing was found, and explains a failure', async () => {
    recordSearches(() => skuPage([]))
    const { user } = renderApp('/produtos?q=bota')
    expect(await screen.findByText('Nenhum produto encontrado para “bota”.')).toBeInTheDocument()
    server.use(http.get(at('/skus'), () => HttpResponse.error()))
    await user.click(screen.getByRole('link', { name: 'Precisam de localização' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/Não foi possível falar/)
  })

  test('volatile stock has no list of products placed in excess', async () => {
    recordSearches(() => skuPage([{ ...sku, needsLocation: true }]))
    renderApp('/produtos')
    expect(await screen.findByText('Precisa de localização')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /a mais/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('columnheader', { name: 'Sem lugar' })).not.toBeInTheDocument()
  })

  test('fixed stock shows unplaced and excess units (AC-9, AC-10)', async () => {
    fixed()
    const queries = recordSearches(() =>
      skuPage([
        { ...sku, placedUnits: 30, unplacedUnits: 20, overplacedUnits: 0 },
        {
          ...sku,
          id: 'id-2',
          code: 'SKU002',
          erpUnits: 20,
          placedUnits: 30,
          unplacedUnits: 0,
          overplacedUnits: 10,
        },
      ]),
    )
    const { user } = renderApp('/produtos')
    await screen.findByRole('columnheader', { name: 'Sem lugar' })
    const cells = (code: string) =>
      within(screen.getByRole('row', { name: new RegExp(code) }))
        .getAllByRole('cell')
        .map((cell) => cell.textContent)
    expect(cells('SKU001').slice(1, 5)).toEqual(['50 un.', '30 un.', '20 un.', '0 un.'])
    expect(cells('SKU002').slice(1, 5)).toEqual(['20 un.', '30 un.', '0 un.', '10 un.'])
    await user.click(screen.getByRole('link', { name: 'Registrados a mais que no ERP' }))
    await waitFor(() => expect(queries.at(-1)).toEqual({ list: 'overplaced' }))
  })
})

describe('where a product is', () => {
  test('shows quantity, dates and what may be outdated', async () => {
    server.use(
      http.get(at('/skus/{skuId}'), () =>
        skuDetail([
          { ...placement, possiblyOutdated: true },
          {
            ...placement,
            id: 'p2',
            location: columns[0].levels[0]!,
            quantity: null,
            quantityRecordedAt: null,
          },
        ]),
      ),
    )
    renderApp('/produtos/id-SKU001')
    expect(await screen.findByRole('heading', { name: 'Calça jeans' })).toBeInTheDocument()
    expect(document.title).toBe('SKU001 | Overstock')
    const [, first, second] = screen.getAllByRole('row')
    expect(first).toHaveTextContent('103 un.5 × 12, 2 × 20, 3 avulsas')
    // Times of the warehouse, not of the browser or UTC.
    expect(first).toHaveTextContent('Registrada em 08/01/2027, 12:00')
    expect(first).toHaveTextContent('10/01/2027, 01:00Possivelmente desatualizado')
    expect(second).toHaveTextContent('A10-1Desconhecida')
    expect(second).not.toHaveTextContent('desatualizado')
  })

  test('shows reserved and missing units in fixed mode', async () => {
    server.use(
      http.get(at('/skus/{skuId}'), () =>
        skuDetail([
          { ...fixedPlacement, reservedUnits: 7, reportedMissingAt: '2027-01-10T15:00:00Z' },
        ]),
      ),
    )
    renderApp('/produtos/id-SKU001')
    expect(await screen.findByText('7 un. em reserva para pedidos')).toBeInTheDocument()
    expect(screen.getByText(/Não encontrado em 10\/01\/2027, 12:00/)).toBeInTheDocument()
  })

  test('says when no location is known', async () => {
    server.use(http.get(at('/skus/{skuId}'), () => skuDetail([])))
    renderApp('/produtos/id-SKU001')
    expect(await screen.findByText(/Nenhuma localização conhecida/)).toBeInTheDocument()
  })

  test('explains a product that does not exist', async () => {
    server.use(http.get(at('/skus/{skuId}'), () => problem(404, 'not_found')))
    renderApp('/produtos/nada')
    expect(await screen.findByRole('alert')).toHaveTextContent(/não existe mais/)
  })
})

describe('contents of a location', () => {
  const contents = (placements: Schemas['Placement'][]) =>
    http.get(at('/locations/{locationId}'), () =>
      HttpResponse.json<Schemas['LocationContents']>({
        location: placement.location,
        version: 1,
        placements,
      }),
    )

  test('opens from the layout', async () => {
    server.use(contents([placement]))
    const { user, router } = renderApp('/planta')
    await user.click(await screen.findByRole('button', { name: 'A3' }))
    const levels = screen.getByRole('list', { name: 'Níveis da coluna A3' })
    await user.click(within(levels).getByRole('link', { name: 'Ver A3-2' }))
    expect(await screen.findByRole('heading', { name: 'Localização A3-2' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/localizacoes/id-A3-2')
    expect(screen.getByRole('row', { name: /SKU001/ })).toHaveTextContent('Calça jeans103 un.')
  })

  test('shows an empty location', async () => {
    server.use(contents([]))
    renderApp('/localizacoes/id-A3-2')
    expect(await screen.findByText(/Nenhum produto registrado aqui/)).toBeInTheDocument()
  })
})

describe('ERP', () => {
  const connect = (change: Partial<Schemas['ErpConnection']>) =>
    server.use(
      http.get(at('/integrations/erp'), () => HttpResponse.json({ ...connection, ...change })),
    )
  const run: Schemas['SyncRun'] = {
    id: 'run-1',
    status: 'running',
    startedAt: '2027-01-10T15:00:00Z',
    finishedAt: null,
    created: 0,
    updated: 0,
    error: null,
  }
  const runIs = (change: Partial<Schemas['SyncRun']>) =>
    server.use(
      http.get(at('/integrations/erp/sync-runs/{syncRunId}'), () =>
        HttpResponse.json({ ...run, ...change }),
      ),
    )

  test('shows the age of the data, the last error and test data', async () => {
    const twoHoursAgo = new Date(Date.now() - 2 * 3_600_000).toISOString()
    connect({
      provider: 'fake',
      lastSuccessfulSyncAt: twoHoursAgo,
      lastError: {
        occurredAt: '2027-01-10T15:00:00Z',
        code: 'source_unavailable',
        message: 'Source unavailable.',
      },
    })
    server.use(
      http.get(at('/sync/status'), () =>
        HttpResponse.json({ lastSuccessfulSyncAt: twoHoursAgo, stale: true }),
      ),
    )
    renderApp('/produtos')
    const panel = await screen.findByRole('region', { name: 'Dados do ERP' })
    expect(panel).toHaveTextContent('Conectado ao ERP')
    expect(panel).toHaveTextContent('Dados de teste')
    expect(panel).toHaveTextContent('Dados de 2 horas atrás')
    expect(panel).toHaveTextContent('Último erro em 10/01/2027, 12:00: O ERP não respondeu.')
    expect(await within(panel).findByText(/dados podem estar atrasados/)).toBeInTheDocument()
  })

  test('has nothing to sync without a connection', async () => {
    connect({ state: 'not_connected', lastSuccessfulSyncAt: null })
    renderApp('/produtos')
    expect(await screen.findByText('Nenhuma conta do Lexos Hub conectada')).toBeInTheDocument()
    expect(screen.getByText('Nenhuma sincronização concluída ainda.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Sincronizar agora' })).not.toBeInTheDocument()
  })

  test.each([
    [null, 'Nenhum ERP configurado'],
    ['another_erp', 'Conectado ao ERP'],
  ])('describes the provider %s', async (provider, text) => {
    connect({ provider })
    renderApp('/produtos')
    expect(await screen.findByText(text)).toBeInTheDocument()
  })

  test('syncs on demand and shows the new data', async () => {
    const keys: (string | null)[] = []
    const queries = recordSearches()
    server.use(
      http.post(at('/integrations/erp/sync-runs'), ({ request }) => {
        keys.push(request.headers.get('Idempotency-Key'))
        return keys.length === 1
          ? HttpResponse.error()
          : HttpResponse.json(run, { status: 202 })
      }),
    )
    runIs({ status: 'succeeded', created: 3, updated: 1200 })
    const { user } = renderApp('/produtos')
    const sync = await screen.findByRole('button', { name: 'Sincronizar agora' })
    await user.click(sync)
    expect(await screen.findByRole('alert')).toHaveTextContent(/Não foi possível falar/)
    const before = queries.length
    await user.click(sync)
    expect(
      await screen.findByText('Sincronização concluída. Registros novos: 3. Alterados: 1.200.'),
    ).toBeInTheDocument()
    expect(keys[1]).not.toBe(keys[0])
    await waitFor(() => expect(queries.length).toBeGreaterThan(before))
  })

  test('loads the products again after a sync that nobody saw here', async () => {
    const queries = recordSearches()
    const { client } = renderApp('/produtos')
    await screen.findByRole('link', { name: 'SKU001' })
    await screen.findByText('Conectado ao Lexos Hub')
    const before = queries.length
    connect({ lastSuccessfulSyncAt: '2027-01-10T05:00:00Z' })
    await client.invalidateQueries({ queryKey: ['erp'] })
    await waitFor(() => expect(queries.length).toBeGreaterThan(before))
  })

  test('never shows the English message of an unknown error', async () => {
    connect({
      lastError: { occurredAt: '2027-01-10T15:00:00Z', code: 'new_code', message: 'Some text' },
    })
    renderApp('/produtos')
    expect(await screen.findByText(/erro não identificado \(código new_code\)/)).toBeInTheDocument()
    expect(screen.queryByText(/Some text/)).not.toBeInTheDocument()
  })

  test('follows a sync that was already running until it fails', async () => {
    connect({ runningSyncId: 'run-1' })
    runIs({})
    renderApp('/produtos')
    expect(await screen.findByText('Sincronizando…')).toBeInTheDocument()
    // As the API does once the run ends.
    connect({ runningSyncId: null })
    expect(screen.getByRole('button', { name: 'Sincronizar agora' })).toHaveAttribute(
      'aria-disabled',
      'true',
    )
    runIs({
      status: 'failed',
      error: { occurredAt: '2027-01-10T15:00:00Z', code: 'source_unavailable', message: 'x' },
    })
    expect(
      await screen.findByText('A sincronização falhou. O ERP não respondeu.', {}, { timeout: 4000 }),
    ).toBeInTheDocument()
  })
})
