import { act, screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, test } from 'vitest'
import {
  admin,
  at,
  count,
  countPage,
  me,
  problem,
  server,
  signedIn,
  sku,
  userPage,
  users,
} from '@/test/api-mock'
import { renderApp } from '@/test/render-app'

const signedOut = http.get(at('/me'), () => problem(401, 'unauthenticated'))

async function signIn(user: ReturnType<typeof renderApp>['user'], name = 'ana') {
  await user.type(await screen.findByLabelText('Usuário'), name)
  await user.type(screen.getByLabelText('Senha'), 'uma senha longa')
  await user.click(screen.getByRole('button', { name: 'Entrar' }))
}

describe('without a session', () => {
  beforeEach(() => server.use(signedOut))

  test('signs in as a web client and shows the page that was asked for', async () => {
    let body: unknown
    server.use(
      http.post(at('/auth/login'), async ({ request }) => {
        body = await request.json()
        return signedIn(admin)
      }),
    )
    const { user, client } = renderApp()
    await screen.findByLabelText('Usuário')
    expect(document.title).toBe('Entrar | Overstock')
    await signIn(user)

    expect(await screen.findByRole('heading', { name: 'Usuários' })).toBeInTheDocument()
    expect(screen.getByRole('main')).toHaveFocus()
    expect(document.title).toBe('Usuários | Overstock')
    expect(body).toEqual({ username: 'ana', password: 'uma senha longa', client: 'web' })
    expect(localStorage).toHaveLength(0)
    expect(sessionStorage).toHaveLength(0)
    // The cache would keep the password.
    await waitFor(() => expect(client.getMutationCache().getAll()).toHaveLength(0))
  })

  test('asks for both fields before calling the API', async () => {
    const { user } = renderApp()
    await user.click(await screen.findByRole('button', { name: 'Entrar' }))
    expect(screen.getByLabelText('Usuário')).toHaveFocus()
    expect(screen.getByLabelText('Usuário')).toHaveAccessibleDescription('Informe o usuário.')
    expect(screen.getByLabelText('Senha')).toHaveAccessibleDescription('Informe a senha.')
  })

  test.each([
    ['wrong credentials', () => problem(401, 'unauthenticated'), 'Usuário ou senha incorretos.'],
    [
      'too many attempts',
      () => problem(429, 'rate_limited', {}, { 'Retry-After': '90' }),
      'Muitas tentativas seguidas. Aguarde 2 minutos e tente novamente.',
    ],
    ['no network', () => HttpResponse.error(), /Não foi possível falar com o servidor/],
    ['a server error', () => problem(500, 'internal'), /informe o código req-1 ao suporte/],
  ])('explains %s', async (_, answer, message) => {
    server.use(http.post(at('/auth/login'), answer))
    const { user } = renderApp()
    await signIn(user)
    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(screen.queryByText(/Sua sessão terminou/)).not.toBeInTheDocument()
  })

  test('takes stock staff to the counts, with nothing that only administrators can do', async () => {
    const staff = { ...admin, displayName: 'João Lima', role: 'staff' as const }
    const refused: string[] = []
    const refuse = ({ request }: { request: Request }) => {
      refused.push(new URL(request.url).pathname)
      return problem(403, 'role_not_allowed')
    }
    server.use(
      http.post(at('/auth/login'), () => {
        server.use(me(staff))
        return signedIn(staff)
      }),
      http.get(at('/users'), refuse),
      http.get(at('/counts/{countId}/result'), refuse),
      http.get(at('/counts/{countId}'), () => HttpResponse.json(count)),
      http.get(at('/counts'), () => countPage([count])),
    )
    const { user, router } = renderApp()
    await signIn(user, 'joao')
    await user.click(await screen.findByRole('link', { name: /Contar localizações/ }))
    expect(within(screen.getByRole('navigation')).getAllByRole('link')).toHaveLength(2)
    expect(await screen.findByRole('button', { name: 'Concluir contagem' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Cancelar contagem' })).not.toBeInTheDocument()
    expect(await screen.findByRole('link', { name: /Contar a próxima/ })).toBeInTheDocument()

    // Not even by typing the address.
    await act(() => router.navigate({ to: '/planta' }))
    expect(await screen.findByRole('heading', { name: 'Contagens' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/contagens')

    server.use(
      http.get(at('/counts/{countId}'), () =>
        HttpResponse.json({ ...count, status: 'completed', endedAt: '2027-01-10T06:00:00Z' }),
      ),
    )
    await act(() => router.navigate({ to: '/contagens/$countId', params: { countId: 'c2' } }))
    expect(await screen.findByText('Concluída')).toBeInTheDocument()
    expect(await screen.findByText(sku.code)).not.toHaveAttribute('href')
    expect(refused).toEqual([])
  })
})

test('opens the users page from the start page', async () => {
  const { router } = renderApp('/')
  expect(await screen.findByRole('heading', { name: 'Usuários' })).toBeInTheDocument()
  expect(router.state.location.pathname).toBe('/usuarios')
  expect(screen.getByRole('link', { name: 'Usuários' })).toHaveAttribute('aria-current', 'page')
})

test('explains an unknown address', async () => {
  renderApp('/nada')
  expect(await screen.findByRole('heading', { name: 'Página não encontrada' })).toBeInTheDocument()
})

test('lets the user try again when the session check fails', async () => {
  server.use(http.get(at('/me'), () => HttpResponse.error()))
  const { user } = renderApp()
  const retry = await screen.findByRole('button', { name: 'Tentar novamente' })
  server.use(me(admin))
  await user.click(retry)
  expect(await screen.findByRole('heading', { name: 'Usuários' })).toBeInTheDocument()
})

test('returns to sign-in when the session ends during work', async () => {
  server.use(http.get(at('/users'), () => problem(401, 'unauthenticated')))
  renderApp()
  expect(await screen.findByText(/Sua sessão terminou/)).toBeInTheDocument()
})

test('says that the user is still signed in when sign-out fails', async () => {
  server.use(http.post(at('/auth/logout'), () => HttpResponse.error()))
  const { user } = renderApp()
  await user.click(await screen.findByRole('button', { name: 'Sair' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Sua sessão continua aberta.')
})

test('counts as signed out when the session had already ended', async () => {
  server.use(http.post(at('/auth/logout'), () => problem(401, 'unauthenticated')))
  const { user } = renderApp()
  await user.click(await screen.findByRole('button', { name: 'Sair' }))
  expect(await screen.findByRole('heading', { name: 'Entrar no Overstock' })).toBeInTheDocument()
  expect(screen.queryByText(/Sua sessão terminou/)).not.toBeInTheDocument()
})

test('drops the loaded data when another tab signed in as someone else', async () => {
  const { client } = renderApp()
  await screen.findByRole('button', { name: 'Editar João Lima' })
  server.use(
    me({ ...admin, id: users[2]!.id, displayName: 'Bia Reis' }),
    http.get(at('/users'), () => new Promise<never>(() => {})),
  )
  await client.invalidateQueries({ queryKey: ['session'] })
  expect(await screen.findByText('Carregando usuários…')).toBeInTheDocument()
  expect(screen.queryByText('João Lima')).not.toBeInTheDocument()
  expect(screen.getByRole('banner')).toHaveTextContent('Bia Reis')
})

test('renaming yourself updates the name in the header', async () => {
  const renamed = { displayName: 'Ana Melo' }
  server.use(
    http.patch(at('/users/{userId}'), () => {
      server.use(me({ ...admin, ...renamed }), http.get(at('/users'), () => userPage([])))
      return HttpResponse.json({ ...users[0]!, ...renamed })
    }),
  )
  const { user } = renderApp()
  await user.click(await screen.findByRole('button', { name: 'Editar Ana Souza' }))
  await user.clear(screen.getByLabelText('Nome'))
  await user.type(screen.getByLabelText('Nome'), 'Ana Melo')
  await user.click(screen.getByRole('button', { name: 'Salvar alterações' }))
  await waitFor(() => expect(screen.getByRole('banner')).toHaveTextContent('Ana Melo'))
})

test('returns to sign-in when a change is answered with 401', async () => {
  server.use(http.patch(at('/users/{userId}'), () => problem(401, 'unauthenticated')))
  const { user } = renderApp()
  await user.click(await screen.findByRole('button', { name: 'Desativar João Lima' }))
  await user.click(screen.getByRole('button', { name: 'Desativar' }))
  expect(await screen.findByText(/Sua sessão terminou/)).toBeInTheDocument()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

test('a user who signs in next does not see data loaded by the previous one', async () => {
  server.use(
    http.post(at('/auth/logout'), () => new HttpResponse(null, { status: 204 })),
    http.post(at('/auth/login'), () => signedIn(admin)),
  )
  const { user, client } = renderApp()
  await screen.findByText(users[1]!.displayName)
  await user.click(screen.getByRole('button', { name: 'Sair' }))
  await screen.findByRole('heading', { name: 'Entrar no Overstock' })
  expect(client.getQueryData(['users'])).toBeUndefined()
  server.use(http.get(at('/users'), () => new Promise<never>(() => {})))
  await signIn(user)
  expect(await screen.findByText('Carregando usuários…')).toBeInTheDocument()
  await waitFor(() => expect(client.getQueryData(['users'])).toBeUndefined())
})

test('shows and hides the password without sending the form', async () => {
  server.use(http.get(at('/me'), () => problem(401, 'unauthenticated')))
  const { user } = renderApp()
  const password = await screen.findByLabelText('Senha')
  await user.type(password, 'uma senha')
  expect(password).toHaveAttribute('type', 'password')
  await user.click(screen.getByRole('button', { name: 'Mostrar senha' }))
  expect(password).toHaveAttribute('type', 'text')
  expect(password).toHaveValue('uma senha')
  await user.click(screen.getByRole('button', { name: 'Ocultar senha' }))
  expect(password).toHaveAttribute('type', 'password')
  expect(screen.queryByText('Informe o usuário.')).toBeNull()
})
