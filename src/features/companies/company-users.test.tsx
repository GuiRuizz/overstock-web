import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, expect, test } from 'vitest'
import type { components } from '@/api/schema'
import { admin, at, me, problem, server, userPage, users } from '@/test/api-mock'
import { renderApp } from '@/test/render-app'

type Schemas = components['schemas']

const superadmin: Schemas['CurrentUser'] = {
  ...admin,
  id: '00000000-0000-4000-8000-0000000000ff',
  role: 'superadmin',
  warehouse: { id: '00000000-0000-0000-0000-000000000000', name: 'Overstock' },
  features: [],
}
const company: Schemas['Company'] = {
  id: 'A',
  name: 'Loja Ágil',
  active: true,
  version: 1,
  awaitingReply: true,
  lastMessageAt: '2027-01-10T12:00:00Z',
  unreadMessages: 2,
  features: { web: [], app: [] },
}
const message: Schemas['SupportMessage'] = {
  id: 'm2',
  body: 'Socorro',
  authorName: 'Ana Souza',
  fromSupport: false,
  sentAt: '2027-01-10T12:00:00Z',
}

const sent: unknown[] = []
const record = async ({ request }: { request: Request }) => {
  sent.push([request.method, new URL(request.url).pathname.replace('/api/v1', ''), await request.json()])
}
beforeEach(() => {
  sent.length = 0
  server.use(
    me(superadmin),
    http.get(at('/companies'), () => HttpResponse.json({ items: [company], nextCursor: null })),
    http.get(at('/companies/A/users' as '/users'), () => userPage(users)),
    http.get(at('/users'), () => problem(403, 'role_not_allowed')),
  )
})

test('the superadmin sees and changes the users of a company', async () => {
  server.use(
    http.post(at('/companies/{companyId}/users'), async (info) => {
      await record(info)
      return HttpResponse.json(users[1], { status: 201 })
    }),
    http.patch(at('/companies/{companyId}/users/{userId}'), async (info) => {
      await record(info)
      return HttpResponse.json(users[0])
    }),
  )
  const { user } = renderApp('/empresas')
  await user.click(await screen.findByRole('link', { name: 'Usuários de Loja Ágil' }))
  const row = await screen.findByRole('row', { name: /Ana Souza/ })
  expect(row).toHaveTextContent('05/01/2027')
  expect(await screen.findByText('Loja Ágil')).toBeInTheDocument()

  // The administrator forgot the password.
  await user.click(screen.getByRole('button', { name: 'Editar Ana Souza' }))
  await user.type(screen.getByLabelText('Nova senha'), 'senha-nova-da-ana')
  await user.click(screen.getByRole('button', { name: 'Salvar alterações' }))
  expect(await screen.findByText('Alterações de Ana Souza salvas.')).toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'Desativar João Lima' }))
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Desativar' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

  await user.click(screen.getByRole('button', { name: 'Novo usuário' }))
  await user.type(screen.getByLabelText('Nome'), 'João Lima')
  await user.type(screen.getByLabelText('Usuário'), 'joao')
  await user.type(screen.getByLabelText('Senha'), 'senha-do-joao')
  await user.click(screen.getByRole('button', { name: 'Cadastrar usuário' }))
  expect(await screen.findByText('Conta de João Lima criada.')).toBeInTheDocument()

  expect(sent).toEqual([
    ['PATCH', `/companies/A/users/${users[0]!.id}`, { version: 1, password: 'senha-nova-da-ana' }],
    ['PATCH', `/companies/A/users/${users[1]!.id}`, { version: 3, active: false }],
    ['POST', '/companies/A/users', { displayName: 'João Lima', username: 'joao', role: 'staff', password: 'senha-do-joao' }],
  ])
})

test('new messages show in the menu until the conversation is open', async () => {
  let count = 2
  server.use(
    http.get(at('/support-messages/unread'), () => HttpResponse.json({ count })),
    http.get(at('/companies/{companyId}/support-messages'), () =>
      HttpResponse.json({
        items: [{ ...message, id: 'm3', fromSupport: true }, message, { ...message, id: 'm1' }],
        nextCursor: null,
      }),
    ),
    http.put(at('/companies/{companyId}/support-messages/read'), async (info) => {
      await record(info)
      count = 0
      return new HttpResponse(null, { status: 204 })
    }),
  )
  const { user } = renderApp('/empresas')
  await user.click(await screen.findByRole('link', { name: 'Suporte, 2 mensagens novas' }))
  await user.click(await screen.findByRole('link', { name: /Loja Ágil, 2 mensagens novas/ }))
  expect(await screen.findByRole('link', { name: 'Suporte' })).toBeInTheDocument()
  expect(sent).toEqual([['PUT', '/companies/A/support-messages/read', { lastMessageId: 'm2' }]])
})

test('an administrator is told about the answer of support', async () => {
  server.use(
    me(admin),
    http.get(at('/support-messages/unread'), () => HttpResponse.json({ count: 1 })),
  )
  renderApp('/planta')
  expect(await screen.findByRole('link', { name: 'Suporte, 1 mensagem nova' })).toBeInTheDocument()
  expect(screen.getByRole('complementary', { name: 'Aviso do suporte' })).toHaveTextContent(
    '1 mensagem nova do suporte.',
  )
})

test('stock staff do not ask for support messages', async () => {
  let asked = false
  server.use(
    me({ ...admin, role: 'staff' }),
    http.get(at('/support-messages/unread'), () => {
      asked = true
      return problem(403, 'role_not_allowed')
    }),
  )
  renderApp('/contagens')
  await screen.findByRole('heading', { name: 'Contagens' })
  expect(asked).toBe(false)
})
