import { act, screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, expect, test } from 'vitest'
import type { components } from '@/api/schema'
import { admin, at, me, problem, server, signedIn } from '@/test/api-mock'
import { renderApp } from '@/test/render-app'

type Schemas = components['schemas']
type Browser = ReturnType<typeof renderApp>['user']

const superadmin: Schemas['CurrentUser'] = {
  ...admin,
  displayName: 'Gui Reis',
  role: 'superadmin',
  warehouse: { id: '00000000-0000-0000-0000-000000000000', name: 'Overstock' },
  features: [],
}
const company = (id: string, extra: Partial<Schemas['Company']> = {}): Schemas['Company'] => ({
  id,
  name: `Empresa ${id}`,
  active: true,
  version: 4,
  awaitingReply: false,
  lastMessageAt: null,
  unreadMessages: 0,
  features: { web: ['orders', 'counts', 'moves', 'history'], app: ['orders', 'counts', 'barcode'] },
  ...extra,
})
const message = (id: string, extra: Partial<Schemas['SupportMessage']> = {}) => ({
  id,
  body: `Texto ${id}`,
  authorName: 'Ana Souza',
  fromSupport: false,
  sentAt: '2027-01-10T12:00:00Z',
  ...extra,
})
const listOf = (...items: Schemas['Company'][]) =>
  http.get(at('/companies'), () => HttpResponse.json({ items, nextCursor: null }))
const messages = (...items: ReturnType<typeof message>[]) =>
  HttpResponse.json({ items, nextCursor: null })

const refused: string[] = []
beforeEach(() => {
  refused.length = 0
  const refuse = ({ request }: { request: Request }) => {
    refused.push(new URL(request.url).pathname)
    return problem(403, 'role_not_allowed')
  }
  server.use(
    me(superadmin),
    listOf(company('A'), company('B', { active: false })),
    http.get(at('/stock-settings'), refuse),
    http.get(at('/users'), refuse),
  )
})

async function fillCompany(user: Browser) {
  await user.click(await screen.findByRole('button', { name: 'Nova empresa' }))
  await user.type(screen.getByLabelText('Nome da empresa'), 'Loja Ágil')
  await user.type(screen.getByLabelText('Nome'), 'Bia Reis')
  await user.type(screen.getByLabelText('Usuário'), 'bia')
  await user.type(screen.getByLabelText('Senha'), 'senha-da-bia')
}
const submit = (user: Browser) =>
  user.click(screen.getByRole('button', { name: 'Cadastrar empresa' }))

test('the superadmin has only companies and support, whatever the address', async () => {
  const { router } = renderApp('/planta')
  expect(await screen.findByRole('row', { name: /Empresa A/ })).toHaveTextContent('Ativa')
  expect(screen.getByRole('row', { name: /Empresa B/ })).toHaveTextContent('Inativa')
  expect(router.state.location.pathname).toBe('/empresas')
  const links = within(screen.getByRole('navigation')).getAllByRole('link')
  expect(links.map((link) => link.textContent)).toEqual(['Empresas', 'Suporte'])
  expect(screen.getByRole('banner')).toHaveTextContent('Superadmin')
  expect(refused).toEqual([])
})

test('an administrator does not reach the pages of the superadmin', async () => {
  server.use(
    me(admin),
    http.get(at('/support-messages'), () => messages()),
  )
  const { router } = renderApp('/empresas')
  await waitFor(() => expect(router.state.location.pathname).toBe('/usuarios'))
  await act(() => router.navigate({ to: '/suporte/$companyId', params: { companyId: 'A' } }))
  await waitFor(() => expect(router.state.location.pathname).toBe('/usuarios'))
})

test('registers a company with its administrator', async () => {
  let body: unknown
  server.use(
    http.post(at('/companies'), async ({ request }) => {
      body = await request.json()
      return HttpResponse.json(company('C', { name: 'Loja Ágil' }), { status: 201 })
    }),
  )
  const { user, client } = renderApp('/empresas')
  await fillCompany(user)
  await submit(user)
  expect(await screen.findByText('Empresa Loja Ágil cadastrada.')).toBeInTheDocument()
  expect(body).toEqual({
    name: 'Loja Ágil',
    admin: { username: 'bia', displayName: 'Bia Reis', password: 'senha-da-bia' },
  })
  // The cache would keep the password.
  await waitFor(() => expect(client.getMutationCache().getAll()).toHaveLength(0))
})

test('checks a new company before calling the API', async () => {
  const { user } = renderApp('/empresas')
  await user.click(await screen.findByRole('button', { name: 'Nova empresa' }))
  await submit(user)
  expect(screen.getByLabelText('Nome da empresa')).toHaveFocus()
  expect(screen.getByLabelText('Nome da empresa')).toHaveAccessibleDescription(
    'Informe o nome da empresa.',
  )
  expect(screen.getByLabelText('Senha')).toHaveAccessibleDescription(/Use de 10 a 200 caracteres/)
})

test.each([
  ['company_name_taken', 'Nome da empresa', /Já existe uma empresa/],
  ['username_taken', 'Usuário', /já está em uso/],
])('points to the field for %s', async (code, label, text) => {
  server.use(http.post(at('/companies'), () => problem(409, code)))
  const { user } = renderApp('/empresas')
  await fillCompany(user)
  await submit(user)
  await waitFor(() => expect(screen.getByLabelText(label)).toHaveAccessibleDescription(text))
  expect(screen.getByLabelText(label)).toHaveFocus()
})

test('deactivates, activates and renames', async () => {
  const sent: unknown[] = []
  server.use(
    http.patch(at('/companies/{companyId}'), async ({ request, params }) => {
      const body = (await request.json()) as Partial<Schemas['Company']>
      sent.push({ id: params.companyId, ...body })
      return HttpResponse.json({ ...company(String(params.companyId)), ...body })
    }),
  )
  const { user } = renderApp('/empresas')
  await user.click(await screen.findByRole('button', { name: 'Desativar Empresa A' }))
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Desativar' }))
  expect(await screen.findByText('Empresa Empresa A desativada.')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Ativar Empresa B' }))
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Ativar' }))
  expect(await screen.findByText('Empresa Empresa B ativada.')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Renomear Empresa A' }))
  await user.clear(screen.getByLabelText('Nome da empresa'))
  await user.type(screen.getByLabelText('Nome da empresa'), 'Nova')
  await user.click(screen.getByRole('button', { name: 'Salvar nome' }))
  expect(await screen.findByText('Nome mudado para Nova.')).toBeInTheDocument()
  expect(sent).toEqual([
    { id: 'A', version: 4, active: false },
    { id: 'B', version: 4, active: true },
    { id: 'A', version: 4, name: 'Nova' },
  ])
})

test('deletes only a company that was never used', async () => {
  server.use(http.delete(at('/companies/{companyId}'), () => problem(409, 'company_in_use')))
  const { user } = renderApp('/empresas')
  await user.click(await screen.findByRole('button', { name: 'Excluir Empresa A' }))
  const confirm = screen.getByRole('button', { name: 'Excluir empresa' })
  await user.click(confirm)
  expect(await screen.findByRole('alert')).toHaveTextContent(/Desative a empresa/)
  server.use(
    http.delete(at('/companies/{companyId}'), () => new HttpResponse(null, { status: 204 })),
    listOf(company('B')),
  )
  await user.click(confirm)
  expect(await screen.findByText('Empresa Empresa A excluída.')).toBeInTheDocument()
  await waitFor(() => expect(screen.queryByRole('row', { name: /Empresa A/ })).toBeNull())
})

test('shows first who waits for an answer, and answers', async () => {
  let answered: unknown
  server.use(
    listOf(
      company('A'),
      company('B', { lastMessageAt: '2027-01-12T12:00:00Z' }),
      company('C', { lastMessageAt: '2027-01-10T12:00:00Z', awaitingReply: true }),
    ),
    http.get(at('/companies/{companyId}/support-messages'), ({ params }) =>
      params.companyId === 'C' ? messages(message('2'), message('1')) : problem(404, 'not_found'),
    ),
    http.post(at('/companies/{companyId}/support-messages'), async ({ request }) => {
      answered = await request.json()
      server.use(
        http.get(at('/companies/{companyId}/support-messages'), () =>
          messages(message('3', { fromSupport: true, body: 'Vou ver.' }), message('2'), message('1')),
        ),
      )
      return HttpResponse.json(message('3'), { status: 201 })
    }),
  )
  const { user } = renderApp('/suporte')
  const links = within(await screen.findByRole('main')).findAllByRole('link')
  expect((await links).map((link) => link.textContent)).toEqual([
    expect.stringMatching(/^Empresa CAguarda resposta/),
    expect.stringMatching(/^Empresa B/),
  ])
  await user.click((await links)[0]!)
  const log = await screen.findByRole('log')
  expect(within(log).getAllByRole('article').map((item) => item.textContent)).toEqual([
    expect.stringContaining('Texto 1'),
    expect.stringContaining('Texto 2'),
  ])
  await user.click(screen.getByRole('button', { name: 'Enviar mensagem' }))
  expect(screen.getByLabelText('Sua resposta')).toHaveAccessibleDescription(
    'Escreva a mensagem ou anexe uma foto.',
  )
  await user.type(screen.getByLabelText('Sua resposta'), ' Vou ver. ')
  await user.click(screen.getByRole('button', { name: 'Enviar mensagem' }))
  expect(await within(log).findByText('Vou ver.')).toBeInTheDocument()
  expect(answered).toEqual({ body: 'Vou ver.' })
  expect(screen.getByLabelText('Sua resposta')).toHaveValue('')
})

test('an administrator writes to support, and a lost answer does not send twice', async () => {
  const keys: (string | null)[] = []
  server.use(
    me(admin),
    http.get(at('/support-messages'), () => messages()),
    http.get(at('/companies'), () => {
      refused.push('/companies')
      return problem(403, 'role_not_allowed')
    }),
    http.post(at('/support-messages'), ({ request }) => {
      keys.push(request.headers.get('Idempotency-Key'))
      return keys.length === 1
        ? HttpResponse.error()
        : HttpResponse.json(message('1'), { status: 201 })
    }),
  )
  const { user } = renderApp('/suporte')
  expect(await screen.findByText(/Ainda não há mensagens/)).toBeInTheDocument()
  await user.type(screen.getByLabelText('Sua mensagem'), 'Socorro')
  await user.click(screen.getByRole('button', { name: 'Enviar mensagem' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(/Não foi possível falar/)
  expect(screen.getByLabelText('Sua mensagem')).toHaveValue('Socorro')
  await user.click(screen.getByRole('button', { name: 'Enviar mensagem' }))
  await waitFor(() => expect(screen.getByLabelText('Sua mensagem')).toHaveValue(''))
  expect(keys[1]).toBe(keys[0])
  expect(refused).not.toContain('/companies')
})

test('explains that the company was deactivated', async () => {
  server.use(
    http.get(at('/me'), () => problem(401, 'unauthenticated')),
    http.post(at('/auth/login'), () => problem(403, 'company_inactive')),
  )
  const { user } = renderApp('/')
  await user.type(await screen.findByLabelText('Usuário'), 'ana')
  await user.type(screen.getByLabelText('Senha'), 'uma senha longa')
  await user.click(screen.getByRole('button', { name: 'Entrar' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(/acesso da sua empresa está desativado/)
  server.use(http.post(at('/auth/login'), () => signedIn(superadmin)))
  await user.click(screen.getByRole('button', { name: 'Entrar' }))
  expect(await screen.findByRole('heading', { name: 'Empresas' })).toBeInTheDocument()
})
