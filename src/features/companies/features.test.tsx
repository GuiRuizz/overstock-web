import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, test } from 'vitest'
import type { components } from '@/api/schema'
import { admin, at, me, problem, server, settings } from '@/test/api-mock'
import { renderApp } from '@/test/render-app'

type Schemas = components['schemas']

const company: Schemas['Company'] = {
  id: 'A',
  name: 'Empresa A',
  active: true,
  version: 4,
  awaitingReply: false,
  lastMessageAt: null,
  unreadMessages: 0,
  features: { web: ['orders', 'counts', 'moves', 'history'], app: ['orders', 'counts', 'barcode'] },
}
const menu = () =>
  within(screen.getByRole('navigation', { name: 'Principal' }))
    .getAllByRole('link')
    .map((link) => link.textContent)

test('the superadmin turns a feature off on one platform', async () => {
  let saved = company
  const sent: unknown[] = []
  server.use(
    me({ ...admin, role: 'superadmin', features: [] }),
    http.get(at('/companies'), () => HttpResponse.json({ items: [saved], nextCursor: null })),
    http.patch(at('/companies/{companyId}'), async ({ request }) => {
      const body = (await request.json()) as Schemas['CompanyUpdate']
      sent.push(body)
      if (sent.length === 1) return problem(409, 'version_conflict')
      saved = { ...company, version: 5, features: body.features! }
      return HttpResponse.json(saved)
    }),
  )
  const { user } = renderApp('/empresas')
  const open = await screen.findByRole('button', { name: 'Recursos de Empresa A' })
  expect(open).toHaveTextContent('Todos ligados')

  // Closing without saving forgets the change.
  await user.click(open)
  await user.click(screen.getByRole('checkbox', { name: 'Pedidos na Web' }))
  await user.click(screen.getByRole('button', { name: 'Cancelar' }))
  await user.click(open)
  expect(screen.getByRole('checkbox', { name: 'Pedidos na Web' })).toBeChecked()
  expect(screen.queryByRole('checkbox', { name: 'Código de barras na Web' })).toBeNull()

  await user.click(screen.getByRole('checkbox', { name: 'Contagens no App' }))
  await user.click(screen.getByRole('button', { name: 'Salvar recursos' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('foram alterados')
  expect(screen.getByRole('checkbox', { name: 'Contagens no App' })).not.toBeChecked()
  await user.click(screen.getByRole('button', { name: 'Salvar recursos' }))

  expect(await screen.findByText('Recursos de Empresa A salvos.')).toBeVisible()
  expect(sent[1]).toEqual({
    version: 4,
    features: { web: company.features.web, app: ['orders', 'barcode'] },
  })
  await waitFor(() => expect(open).toHaveTextContent('6 de 7 ligados'))
})

test('what is off disappears for the company', async () => {
  server.use(
    me({ ...admin, features: [] }),
    http.get(at('/stock-settings'), () =>
      HttpResponse.json({
        ...settings,
        openCountId: 'id-count',
        schedule: { ...settings.schedule!, status: 'overdue' },
      }),
    ),
  )
  const { router } = renderApp('/produtos/id-SKU001')
  expect(await screen.findByRole('button', { name: /Corrigir/ })).toBeVisible()
  expect(menu()).toEqual(['Planta', 'Produtos', 'Configurações', 'Usuários', 'Suporte'])
  expect(screen.queryByRole('button', { name: /Mover/ })).toBeNull()
  expect(screen.queryByRole('link', { name: /histórico/ })).toBeNull()
  expect(screen.queryByRole('complementary', { name: 'Lembrete de contagem' })).toBeNull()

  await router.navigate({ to: '/historico' })
  expect(await screen.findByRole('heading', { name: 'Usuários' })).toBeVisible()
  await router.navigate({ to: '/configuracoes' })
  expect(await screen.findByText(/Contagem atrasada/)).toBeVisible()
  expect(screen.queryByRole('link', { name: /contagem em andamento/ })).toBeNull()
})

test('stock staff start at the first page that is on', async () => {
  server.use(
    me({ ...admin, role: 'staff', features: ['orders'] }),
    http.get(at('/orders'), () => HttpResponse.json({ items: [], nextCursor: null })),
  )
  const { router } = renderApp('/contagens')
  expect(await screen.findByRole('heading', { name: 'Pedidos' })).toBeVisible()
  expect(router.state.location.pathname).toBe('/pedidos')
  expect(menu()).toEqual(['Pedidos'])
})

test('stock staff without any feature on the web are told so', async () => {
  server.use(me({ ...admin, role: 'staff', features: [] }))
  renderApp('/pedidos')
  expect(await screen.findByRole('heading', { name: 'Nenhum recurso ligado na web' })).toBeVisible()
  expect(screen.getByRole('button', { name: 'Sair' })).toBeVisible()
})
