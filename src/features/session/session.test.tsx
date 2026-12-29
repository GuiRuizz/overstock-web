import { screen, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, describe, expect, test } from 'vitest'
import { admin, at, me, problem, server, signedIn, users } from '@/test/api-mock'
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
    const { user } = renderApp()
    await signIn(user)

    expect(await screen.findByRole('heading', { name: 'Usuários' })).toBeInTheDocument()
    expect(body).toEqual({ username: 'ana', password: 'uma senha longa', client: 'web' })
    expect(localStorage).toHaveLength(0)
    expect(sessionStorage).toHaveLength(0)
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

  test('refuses a stock staff account, which can then sign out', async () => {
    const calls: string[] = []
    server.use(
      http.post(at('/auth/login'), () =>
        signedIn({ ...admin, displayName: 'João Lima', role: 'staff' }),
      ),
      http.post(at('/auth/logout'), () => {
        calls.push('logout')
        return new HttpResponse(null, { status: 204 })
      }),
      http.get(at('/users'), () => {
        calls.push('users')
        return problem(403, 'role_not_allowed')
      }),
    )
    const { user } = renderApp()
    await signIn(user, 'joao')
    expect(
      await screen.findByRole('heading', { name: 'Acesso só para administradores' }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Sair' }))
    expect(await screen.findByRole('heading', { name: 'Entrar no Overstock' })).toBeInTheDocument()
    expect(calls).toEqual(['logout'])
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
  expect(await screen.findByRole('alert')).toHaveTextContent('Você continua conectado.')
})

test('a user who signs in next does not see data loaded by the previous one', async () => {
  server.use(
    http.post(at('/auth/logout'), () => new HttpResponse(null, { status: 204 })),
    http.post(at('/auth/login'), () => signedIn(admin)),
  )
  const { user, client } = renderApp()
  await screen.findByText(users[1]!.displayName)
  await user.click(screen.getByRole('button', { name: 'Sair' }))
  server.use(http.get(at('/users'), () => new Promise<never>(() => {})))
  await signIn(user)
  expect(await screen.findByText('Carregando usuários…')).toBeInTheDocument()
  await waitFor(() => expect(client.getQueryData(['users'])).toBeUndefined())
})
