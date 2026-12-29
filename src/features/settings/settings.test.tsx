import { screen, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, test } from 'vitest'
import type { components } from '@/api/schema'
import { at, count, problem, server, settings } from '@/test/api-mock'
import { renderApp } from '@/test/render-app'

// Far behind the warehouse, so a date shown in the browser's time zone would be a day early.
process.env.TZ = 'Pacific/Pago_Pago'

type Settings = components['schemas']['StockSettings']
const schedule = settings.schedule!
const interval = 'Intervalo entre contagens (dias)'

const serve = (value: Settings) =>
  server.use(http.get(at('/stock-settings'), () => HttpResponse.json(value)))

/** Answers changes as the server does, or with the given problem. */
function recordPatches(refusal?: () => Response) {
  const sent: unknown[] = []
  server.use(
    http.patch(at('/stock-settings'), async ({ request }) => {
      const body = (await request.json()) as Partial<Settings>
      sent.push(body)
      if (refusal) return refusal()
      const saved = { ...settings, ...body, chosen: true, version: settings.version + 1 }
      serve(saved)
      return HttpResponse.json(saved)
    }),
  )
  return sent
}

async function open() {
  const { user } = renderApp('/configuracoes')
  await screen.findByRole('radio', { name: /Volátil/ })
  return { user, save: () => user.click(screen.getByRole('button', { name: 'Salvar configurações' })) }
}

test('these tests run in another time zone', () => {
  expect(new Date().getTimezoneOffset()).toBe(660)
})

test('shows the day of the last count in the warehouse, not in UTC', async () => {
  serve({ ...settings, schedule: { ...schedule, lastCompletedAt: '2027-01-11T01:30:00Z' } })
  await open()
  expect(screen.getByText(/Última contagem concluída em 10\/01\/2027/)).toBeInTheDocument()
})

test.each([
  ['due_today', 'Hoje é dia de contagem.'],
  ['overdue', 'A contagem está atrasada: venceu em 13/01/2027.'],
] as const)('reminds of a count that is %s on every screen', async (status, text) => {
  serve({ ...settings, schedule: { ...schedule, status } })
  const { user } = renderApp('/usuarios')
  const reminder = await screen.findByRole('complementary', { name: 'Lembrete de contagem' })
  expect(reminder).toHaveTextContent(text)
  await user.click(screen.getByRole('link', { name: 'Ver detalhes' }))
  expect(await screen.findByRole('heading', { name: 'Contagens' })).toBeInTheDocument()
})

test.each([
  ['upcoming', schedule],
  ['not scheduled', null],
])('gives no reminder when the count is %s', async (_, value) => {
  serve({ ...settings, schedule: value })
  await open()
  expect(screen.queryByRole('complementary')).not.toBeInTheDocument()
})

test.each([
  ['upcoming', 'Próxima contagem: 13/01/2027'],
  ['due_today', 'A contagem vence hoje, 13/01/2027'],
  ['overdue', 'Contagem atrasada: venceu em 13/01/2027'],
] as const)('shows a count that is %s', async (status, text) => {
  serve({ ...settings, schedule: { ...schedule, status } })
  await open()
  expect(screen.getByText(text)).toBeInTheDocument()
  expect(screen.getByText(/Última contagem concluída em 10\/01\/2027/)).toBeInTheDocument()
})

test('shows no due date or interval in fixed mode', async () => {
  serve({ ...settings, stockMode: 'fixed', schedule: null })
  await open()
  expect(screen.getByRole('radio', { name: /Fixo/ })).toBeChecked()
  expect(screen.queryByRole('region', { name: 'Próxima contagem' })).not.toBeInTheDocument()
  expect(screen.queryByLabelText(interval)).not.toBeInTheDocument()
})

test('asks for the mode during setup, and sends it even if it is the default', async () => {
  serve({ ...settings, chosen: false, schedule: null })
  const sent = recordPatches()
  const { user, save } = await open()
  expect(screen.getByRole('radio', { name: /Volátil/ })).not.toBeChecked()
  await save()
  expect(screen.getByText('Escolha um dos modos.')).toBeInTheDocument()
  expect(sent).toEqual([])

  await user.click(screen.getByRole('radio', { name: /Volátil/ }))
  await save()
  expect(await screen.findByText('Configurações salvas.')).toBeInTheDocument()
  expect(sent).toEqual([{ version: 5, stockMode: 'volatile' }])
  expect(screen.queryByText(/Escolha como este armazém trabalha/)).not.toBeInTheDocument()
})

test('changes the interval with a shortcut, then again from the new version', async () => {
  const sent = recordPatches()
  const { user, save } = await open()
  await user.click(screen.getByRole('button', { name: '2 semanas' }))
  expect(screen.getByLabelText(interval)).toHaveValue('14')
  await save()
  expect(await screen.findByText('Configurações salvas.')).toBeInTheDocument()

  await user.clear(screen.getByLabelText(interval))
  await user.type(screen.getByLabelText(interval), '90')
  await save()
  await waitFor(() => expect(sent).toHaveLength(2))
  expect(sent).toEqual([
    { version: 5, countIntervalDays: 14 },
    { version: 6, countIntervalDays: 90 },
  ])
})

test.each(['0', '91', '3,5', ''])('refuses an interval of "%s"', async (text) => {
  const sent = recordPatches()
  const { user, save } = await open()
  await user.clear(screen.getByLabelText(interval))
  if (text) await user.type(screen.getByLabelText(interval), text)
  await save()
  expect(screen.getByLabelText(interval)).toHaveAccessibleDescription(/número inteiro de 1 a 90/)
  expect(screen.getByLabelText(interval)).toHaveFocus()
  expect(sent).toEqual([])
})

test('says when there is nothing to save', async () => {
  const sent = recordPatches()
  const { save } = await open()
  await save()
  expect(screen.getByText('Não há alterações para salvar.')).toBeInTheDocument()
  expect(sent).toEqual([])
})

test('a refused change to fixed leads to the full count', async () => {
  const sent = recordPatches(() => problem(409, 'full_count_required'))
  const bodies: unknown[] = []
  server.use(
    http.post(at('/counts'), async ({ request }) => {
      bodies.push(await request.json())
      return HttpResponse.json({ ...count, withQuantities: true }, { status: 201 })
    }),
  )
  const { user, save } = await open()
  await user.click(screen.getByRole('radio', { name: /Fixo/ }))
  await save()
  await user.click(await screen.findByRole('button', { name: 'Iniciar contagem completa' }))
  expect(screen.getByRole('radio', { name: /Completa, com quantidades/ })).toBeChecked()
  await user.click(screen.getByRole('button', { name: 'Iniciar contagem' }))
  expect(await screen.findByRole('heading', { name: /Contagem de/ })).toBeInTheDocument()
  expect(bodies).toEqual([{ withQuantities: true }])
  // Starting the count must not send the settings form again.
  expect(sent).toHaveLength(1)
})

test('a change refused by an open count links to it', async () => {
  recordPatches(() => problem(409, 'count_in_progress', { countId: count.id }))
  const { user, save } = await open()
  await user.click(screen.getByRole('radio', { name: /Fixo/ }))
  await save()
  expect(await screen.findByRole('link', { name: 'Ver a contagem em andamento' })).toHaveAttribute(
    'href',
    `/contagens/${count.id}`,
  )
})

test.each([
  ['full_count_required', /conclua uma contagem completa com quantidades/],
  ['orders_being_picked', /há pedidos em separação/],
  ['count_in_progress', /há uma contagem em andamento/],
])('explains why the change to fixed is refused: %s', async (code, message) => {
  const sent = recordPatches(() => problem(409, code))
  const { user, save } = await open()
  await user.click(screen.getByRole('radio', { name: /Fixo/ }))
  expect(screen.getByText(/é preciso ter concluído nas últimas 24 horas/)).toBeInTheDocument()
  await save()
  const alert = await screen.findByRole('alert')
  expect(alert).toHaveTextContent('O modo não mudou')
  expect(alert).toHaveTextContent(message)
  expect(sent).toEqual([{ version: 5, stockMode: 'fixed' }])
})

test('a version conflict keeps the newer settings until the user loads them', async () => {
  const sent = recordPatches(() => problem(409, 'version_conflict'))
  const { user, save } = await open()
  serve({ ...settings, countIntervalDays: 20, version: 9 })
  await user.click(screen.getByRole('button', { name: '1 semana' }))
  await save()
  expect(await screen.findByRole('alert')).toHaveTextContent(/Nada foi salvo/)
  await save()
  await waitFor(() => expect(sent).toHaveLength(2))
  expect(sent[1]).toEqual({ version: 5, countIntervalDays: 7 })

  await user.click(await screen.findByRole('button', { name: /Descartar minha edição/ }))
  await waitFor(() => expect(screen.getByLabelText(interval)).toHaveValue('20'))
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Salvar configurações' })).toHaveFocus()
})

test.each([
  ['403', () => problem(403, 'role_not_allowed'), /não tem permissão/],
  ['a network failure', () => HttpResponse.error(), /Não foi possível falar com o servidor/],
])('explains %s when saving', async (_, answer, message) => {
  recordPatches(answer)
  const { user, save } = await open()
  await user.click(screen.getByRole('button', { name: '1 semana' }))
  await save()
  expect(await screen.findByRole('alert')).toHaveTextContent(message)
  expect(screen.getByLabelText(interval)).toHaveValue('7')
})

test('can load the settings again after a failure', async () => {
  server.use(http.get(at('/stock-settings'), () => HttpResponse.error()))
  const { user } = renderApp('/configuracoes')
  await screen.findByRole('alert')
  serve(settings)
  await user.click(screen.getByRole('button', { name: 'Tentar novamente' }))
  expect(await screen.findByRole('radio', { name: /Volátil/ })).toBeChecked()
})
