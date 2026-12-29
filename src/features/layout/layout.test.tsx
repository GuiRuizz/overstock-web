import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, test } from 'vitest'
import { at, columns, layout, problem, server } from '@/test/api-mock'
import { renderApp } from '@/test/render-app'

const [a10, a3] = columns
type Browser = ReturnType<typeof renderApp>['user']

const onPlan = (code: string) => document.querySelector(`[data-column=${code}]`)!
const save = (user: Browser) => user.click(screen.getByRole('button', { name: 'Salvar alterações' }))

async function openEdit(code = 'A3') {
  const page = renderApp('/planta')
  await page.user.click(await screen.findByRole('button', { name: `Editar coluna ${code}` }))
  return page
}

async function replace(user: Browser, label: string, text: string) {
  await user.clear(screen.getByLabelText(label))
  await user.type(screen.getByLabelText(label), text)
}

async function fillNewColumn(user: Browser) {
  await user.click(await screen.findByRole('button', { name: 'Nova coluna' }))
  for (const [label, text] of [
    ['Código', 'b7'],
    ['Posição X (m)', '-1,005'],
    ['Posição Y (m)', '0'],
    ['Largura (m)', '2,7'],
    ['Profundidade (m)', '1,1'],
    ['Altura (m)', '6'],
    ['Níveis', '4'],
  ] as const) {
    await user.type(screen.getByLabelText(label), text)
  }
}

function recordPatches(answer: () => Response) {
  const sent: unknown[] = []
  server.use(
    http.patch(at('/columns/{columnId}'), async ({ request, params }) => {
      sent.push({ id: params.columnId, ...((await request.json()) as object) })
      return answer()
    }),
  )
  return sent
}

test('lists the columns in natural order, with metres', async () => {
  renderApp('/planta')
  await screen.findByRole('button', { name: 'A3' })
  const rows = screen.getAllByRole('row').slice(1)
  expect(rows[0]).toHaveTextContent('A3-1,25; 3,0072,7 × 1,1 × 6,0050°3')
  expect(rows[1]).toHaveTextContent('A109; 02,7 × 1,1 × 6,00590°2')
})

test('draws the plan with Y up and counter-clockwise rotation', async () => {
  renderApp('/planta')
  await screen.findByRole('button', { name: 'A3' })
  expect(onPlan('A3')).toHaveAttribute('transform', 'translate(-1250 -3007)')
  expect(onPlan('A10').querySelector('rect')).toHaveAttribute('transform', 'rotate(-90)')
})

test('selects a column on the plan or in the table', async () => {
  const { user } = renderApp('/planta')
  const row = await screen.findByRole('button', { name: 'A10' })
  await user.click(onPlan('A10'))
  expect(row).toHaveAttribute('aria-pressed', 'true')
  expect(row).toHaveFocus()

  await user.tab({ shift: true })
  await user.tab({ shift: true })
  await user.tab({ shift: true })
  expect(screen.getByRole('button', { name: 'A3' })).toHaveFocus()
  await user.keyboard('{Enter}')
  expect(row).toHaveAttribute('aria-pressed', 'false')
  expect(onPlan('A3').querySelector('rect')).toHaveAttribute('stroke-width', '2')
})

test('shows an empty layout', async () => {
  server.use(http.get(at('/layout'), () => layout([])))
  renderApp('/planta')
  expect(await screen.findByText(/Nenhuma coluna cadastrada/)).toBeInTheDocument()
})

test('can load the layout again after a failure', async () => {
  server.use(http.get(at('/layout'), () => HttpResponse.error()))
  const { user } = renderApp('/planta')
  expect(await screen.findByRole('alert')).toHaveTextContent(/Não foi possível falar com o servidor/)
  server.use(http.get(at('/layout'), () => layout(columns)))
  await user.click(screen.getByRole('button', { name: 'Tentar novamente' }))
  expect(await screen.findByRole('button', { name: 'A3' })).toBeInTheDocument()
})

test('creates a column in millimetres, and a retry keeps the idempotency key', async () => {
  const sent: { key: string | null; body: unknown }[] = []
  server.use(
    http.post(at('/columns'), async ({ request }) => {
      sent.push({ key: request.headers.get('Idempotency-Key'), body: await request.json() })
      if (sent.length === 1) return HttpResponse.error()
      return HttpResponse.json({ ...a3, code: 'B7' }, { status: 201 })
    }),
  )
  const { user } = renderApp('/planta')
  await fillNewColumn(user)
  await user.click(screen.getByRole('button', { name: 'Criar coluna' }))
  await screen.findByRole('alert')
  await user.click(screen.getByRole('button', { name: 'Criar coluna' }))
  expect(await screen.findByText('Coluna B7 criada.')).toBeInTheDocument()
  expect(sent[0]!.body).toEqual({
    roomId: 'id-room',
    code: 'B7',
    xMm: -1005,
    yMm: 0,
    widthMm: 2700,
    depthMm: 1100,
    heightMm: 6000,
    rotationDeg: 0,
    levelCount: 4,
  })
  expect(sent[0]!.key).toMatch(/^[0-9a-f-]{36}$/)
  expect(sent[1]).toEqual(sent[0])
})

test('a new form never repeats the answer of an earlier one', async () => {
  const keys: (string | null)[] = []
  server.use(
    http.post(at('/columns'), ({ request }) => {
      keys.push(request.headers.get('Idempotency-Key'))
      return HttpResponse.error()
    }),
  )
  const { user } = renderApp('/planta')
  while (keys.length < 2) {
    await fillNewColumn(user)
    await user.click(screen.getByRole('button', { name: 'Criar coluna' }))
    await screen.findByRole('alert')
    await user.click(screen.getByRole('button', { name: 'Cancelar' }))
  }
  expect(keys).toHaveLength(2)
  expect(keys[1]).not.toBe(keys[0])
})

test('checks a column before calling the API', async () => {
  const { user } = await openEdit()
  await replace(user, 'Código', 'A-3')
  await replace(user, 'Posição X (m)', '1.25')
  await replace(user, 'Posição Y (m)', '1000,001')
  await replace(user, 'Largura (m)', '0')
  await replace(user, 'Rotação (graus)', '360')
  await replace(user, 'Níveis', '51')
  await save(user)
  expect(screen.getByLabelText('Código')).toHaveFocus()
  for (const [label, message] of [
    ['Código', /letras sem acento ou números/],
    ['Posição X (m)', /com vírgula/],
    ['Posição Y (m)', 'Use um valor de -1000 a 1000 metros.'],
    ['Largura (m)', 'Use um valor de 0,001 a 100 metros.'],
    ['Rotação (graus)', /de 0 a 359/],
    ['Níveis', /de 1 a 50/],
  ] as const) {
    expect(screen.getByLabelText(label)).toHaveAccessibleDescription(message)
  }
})

test('sends only what changed, by keyboard alone', async () => {
  const sent = recordPatches(() => HttpResponse.json({ ...a3, version: 5 }))
  const { user } = renderApp('/planta')
  const edit = await screen.findByRole('button', { name: 'Editar coluna A3' })
  edit.focus()
  await user.keyboard('{Enter}')
  await replace(user, 'Posição Y (m)', '3,008')
  await user.keyboard('{Enter}')
  expect(await screen.findByText('Alterações da coluna A3 salvas.')).toBeInTheDocument()
  expect(sent).toEqual([{ id: a3.id, version: 4, yMm: 3008 }])
  expect(edit).toHaveFocus()
})

test('points to the code when it is taken', async () => {
  recordPatches(() => problem(409, 'column_code_taken'))
  const { user } = await openEdit()
  await replace(user, 'Código', 'A10')
  await save(user)
  await waitFor(() =>
    expect(screen.getByLabelText('Código')).toHaveAccessibleDescription(/Já existe uma coluna/),
  )
})

test('a version conflict never overwrites the newer data', async () => {
  const sent = recordPatches(() => problem(409, 'version_conflict'))
  const { user } = await openEdit()
  server.use(http.get(at('/layout'), () => layout([a10, { ...a3, code: 'A4', version: 5 }])))
  await replace(user, 'Níveis', '5')
  await save(user)
  expect(await screen.findByRole('alert')).toHaveTextContent(/Feche e abra de novo/)
  await screen.findByText('A4', { selector: 'button' })
  await save(user)
  await waitFor(() => expect(sent).toHaveLength(2))
  expect(sent[1]).toEqual({ id: a3.id, version: 4, levelCount: 5 })
})

test('explains that the column being edited was removed', async () => {
  recordPatches(() => problem(404, 'not_found'))
  const { user } = await openEdit()
  server.use(http.get(at('/layout'), () => layout([a10])))
  await replace(user, 'Níveis', '5')
  await save(user)
  expect(await screen.findByText(/A coluna A3 já foi removida/)).toBeInTheDocument()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(screen.getByRole('main')).toHaveFocus()
})

test('a 404 that does not come from the API is only an error', async () => {
  recordPatches(() => new HttpResponse('not here', { status: 404 }))
  const { user } = await openEdit()
  await replace(user, 'Níveis', '5')
  await save(user)
  expect(await screen.findByRole('alert')).toHaveTextContent(/O servidor não concluiu a operação/)
})

const contents = [
  { locationCode: 'A3-3', skuCode: 'SKU001', name: 'Calça', totalUnits: 63 },
  { locationCode: 'A3-3', skuCode: 'SKU002', name: 'Camisa', totalUnits: null },
]

test('shows what is stored in a level that cannot be removed', async () => {
  recordPatches(() => problem(409, 'location_not_empty', { contents }))
  const { user } = await openEdit()
  await replace(user, 'Níveis', '2')
  await save(user)
  const stored = within(await screen.findByRole('list', { name: 'Produtos guardados' }))
  const items = stored.getAllByRole('listitem')
  expect(items[0]).toHaveTextContent('A3-3Calça (SKU001)63 un.')
  expect(items[1]).toHaveTextContent('A3-3Camisa (SKU002)Quantidade desconhecida')
})

async function remove(answer: () => Response) {
  const urls: string[] = []
  server.use(
    http.delete(at('/columns/{columnId}'), ({ request }) => {
      urls.push(request.url)
      return answer()
    }),
  )
  const { user } = renderApp('/planta')
  await user.click(await screen.findByRole('button', { name: 'Remover coluna A3' }))
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Remover' }))
  return urls
}

test('shows what is stored in a column that cannot be removed', async () => {
  await remove(() => problem(409, 'location_not_empty', { contents }))
  expect(await screen.findByRole('alert')).toHaveTextContent(/Há produtos guardados/)
  expect(screen.getByRole('list', { name: 'Produtos guardados' })).toHaveTextContent('Calça')
  expect(onPlan('A3')).toBeInTheDocument()
})

test('does not take a 404 from a proxy as a removal', async () => {
  await remove(() => new HttpResponse('not here', { status: 404 }))
  expect(await screen.findByRole('alert')).toHaveTextContent(/O servidor não concluiu a operação/)
  expect(onPlan('A3')).toBeInTheDocument()
})

test.each([
  ['removed now', () => new HttpResponse(null, { status: 204 })],
  ['already gone', () => problem(404, 'not_found')],
])('takes a column %s off the plan', async (_, answer) => {
  const urls = await remove(() => {
    server.use(http.get(at('/layout'), () => layout([a10])))
    return answer()
  })
  expect(await screen.findByText('Coluna A3 removida.')).toBeInTheDocument()
  await waitFor(() => expect(onPlan('A3')).toBeNull())
  expect(screen.getByRole('main')).toHaveFocus()
  expect(urls[0]).toMatch(/\/columns\/id-A3\?version=4$/)
})
