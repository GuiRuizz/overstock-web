import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, onTestFinished, test } from 'vitest'
import { at, problem, server, userPage, users } from '@/test/api-mock'
import { renderApp } from '@/test/render-app'

const [ana, joao, bia] = users as [(typeof users)[0], (typeof users)[0], (typeof users)[0]]
type Browser = ReturnType<typeof renderApp>['user']

const row = (name: RegExp) => screen.findByRole('row', { name })

async function fillNewUser(user: Browser) {
  await user.click(await screen.findByRole('button', { name: 'Novo usuário' }))
  await user.type(screen.getByLabelText('Nome'), 'Rui Alves')
  await user.type(screen.getByLabelText('Usuário'), 'rui')
  await user.type(screen.getByLabelText('Senha'), 'senha-do-rui')
}
const submitNew = (user: Browser) =>
  user.click(screen.getByRole('button', { name: 'Cadastrar usuário' }))

test('lists users with role and status in text', async () => {
  renderApp()
  expect(await row(/Ana Souza/)).toHaveTextContent('Ana Souza (você)anaAdministradorAtivo')
  expect(await row(/Bia Reis/)).toHaveTextContent('EstoqueInativo')
})

test('shows an empty list', async () => {
  server.use(http.get(at('/users'), () => userPage([])))
  renderApp()
  expect(await screen.findByText(/Nenhum usuário cadastrado/)).toBeInTheDocument()
})

test('loads the next page with the cursor', async () => {
  server.use(
    http.get(at('/users'), ({ request }) =>
      new URL(request.url).searchParams.get('cursor') === 'p2'
        ? userPage([bia])
        : userPage([ana, joao], 'p2'),
    ),
  )
  const { user } = renderApp()
  const focused: (string | null)[] = []
  const record = (event: FocusEvent) => focused.push((event.target as HTMLElement).textContent)
  document.addEventListener('focusin', record)
  onTestFinished(() => document.removeEventListener('focusin', record))
  await user.click(await screen.findByRole('button', { name: 'Carregar mais usuários' }))
  expect(await row(/Bia Reis/)).toBeInTheDocument()
  expect(await row(/João Lima/)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Carregar mais usuários' })).not.toBeInTheDocument()
  expect(screen.getByText('Fim da lista.')).toHaveFocus()
  // The text must be there when the focus arrives, or a screen reader announces nothing.
  expect(focused.at(-1)).toBe('Fim da lista.')
})

test.each([
  ['403', () => problem(403, 'role_not_allowed'), /não tem permissão/],
  ['a network failure', () => HttpResponse.error(), /Não foi possível falar com o servidor/],
])('explains %s in the list and can try again', async (_, answer, message) => {
  server.use(http.get(at('/users'), answer))
  const { user } = renderApp()
  expect(await screen.findByRole('alert')).toHaveTextContent(message)
  server.use(http.get(at('/users'), () => userPage(users)))
  await user.click(screen.getByRole('button', { name: 'Tentar novamente' }))
  expect(await row(/João Lima/)).toBeInTheDocument()
})

test('checks a new user before calling the API', async () => {
  const { user } = renderApp()
  await user.click(await screen.findByRole('button', { name: 'Novo usuário' }))
  await user.type(screen.getByLabelText('Usuário'), 'Rui Á')
  await user.type(screen.getByLabelText('Senha'), 'curta')
  await submitNew(user)
  expect(screen.getByLabelText('Nome')).toHaveFocus()
  expect(screen.getByLabelText('Nome')).toHaveAccessibleDescription('Informe o nome.')
  expect(screen.getByLabelText('Usuário')).toHaveAccessibleDescription(/letras minúsculas sem acento/)
  expect(screen.getByLabelText('Senha')).toHaveAccessibleDescription(/Use de 10 a 200 caracteres/)
})

test('creates a user, and a retry after a lost answer keeps the idempotency key', async () => {
  const sent: { key: string | null; body: unknown }[] = []
  server.use(
    http.post(at('/users'), async ({ request }) => {
      sent.push({ key: request.headers.get('Idempotency-Key'), body: await request.json() })
      if (sent.length < 3) return HttpResponse.error()
      return HttpResponse.json({ ...joao, displayName: 'Rui Alves' }, { status: 201 })
    }),
  )
  const { user, client } = renderApp()
  await fillNewUser(user)
  await submitNew(user)
  expect(await screen.findByRole('alert')).toHaveTextContent(/Não foi possível falar com o servidor/)
  await submitNew(user)
  await waitFor(() => expect(sent).toHaveLength(2))
  await screen.findByRole('alert')

  // Different content is a different submission.
  await user.click(screen.getByRole('radio', { name: /Administrador/ }))
  await submitNew(user)

  expect(await screen.findByText('Conta de Rui Alves criada.')).toBeInTheDocument()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Novo usuário' })).toHaveFocus()
  expect(sent[0]!.key).toMatch(/^[0-9a-f-]{36}$/)
  expect(sent[1]).toEqual(sent[0])
  expect(sent[2]!.key).not.toBe(sent[0]!.key)
  expect(sent[2]!.body).toEqual({
    username: 'rui',
    displayName: 'Rui Alves',
    role: 'admin',
    password: 'senha-do-rui',
  })
  // The cache would keep the password.
  await waitFor(() => expect(client.getMutationCache().getAll()).toHaveLength(0))
})

test('a new form never repeats the answer of an earlier one', async () => {
  const keys: (string | null)[] = []
  server.use(
    http.post(at('/users'), ({ request }) => {
      keys.push(request.headers.get('Idempotency-Key'))
      return HttpResponse.error()
    }),
  )
  const { user } = renderApp()
  while (keys.length < 2) {
    await fillNewUser(user)
    await submitNew(user)
    await screen.findByRole('alert')
    await user.click(screen.getByRole('button', { name: 'Cancelar' }))
  }
  expect(keys).toHaveLength(2)
  expect(keys[1]).not.toBe(keys[0])
})

test('points to the username when it is taken', async () => {
  server.use(http.post(at('/users'), () => problem(409, 'username_taken')))
  const { user } = renderApp()
  await fillNewUser(user)
  await submitNew(user)
  await waitFor(() =>
    expect(screen.getByLabelText('Usuário')).toHaveAccessibleDescription(/já está em uso/),
  )
  expect(screen.getByLabelText('Usuário')).toHaveFocus()
})

test('points to the field that the server refused', async () => {
  server.use(
    http.post(at('/users'), () =>
      problem(400, 'validation_failed', { errors: [{ field: 'password', code: 'too_common' }] }),
    ),
  )
  const { user } = renderApp()
  await fillNewUser(user)
  await submitNew(user)
  await waitFor(() =>
    expect(screen.getByLabelText('Senha')).toHaveAccessibleDescription(/não aceitou este valor/),
  )
})

test('uses a new key after the server refuses a reused one', async () => {
  const keys: (string | null)[] = []
  server.use(
    http.post(at('/users'), ({ request }) => {
      keys.push(request.headers.get('Idempotency-Key'))
      return problem(422, 'idempotency_key_reused')
    }),
  )
  const { user } = renderApp()
  await fillNewUser(user)
  await submitNew(user)
  expect(await screen.findByRole('alert')).toHaveTextContent(/Confira a lista/)
  await submitNew(user)
  await waitFor(() => expect(keys).toHaveLength(2))
  expect(keys[1]).not.toBe(keys[0])
})

function recordPatches(answer: () => Response) {
  const sent: unknown[] = []
  server.use(
    http.patch(at('/users/{userId}'), async ({ request, params }) => {
      sent.push({ id: params.userId, ...((await request.json()) as object) })
      return answer()
    }),
  )
  return sent
}

test('sends only what changed when editing', async () => {
  const sent = recordPatches(() => HttpResponse.json({ ...joao, displayName: 'João Melo' }))
  const { user } = renderApp()
  await user.click(await screen.findByRole('button', { name: 'Editar João Lima' }))
  await user.clear(screen.getByLabelText('Nome'))
  await user.type(screen.getByLabelText('Nome'), 'João Melo')
  await user.click(screen.getByRole('button', { name: 'Salvar alterações' }))
  expect(await screen.findByText('Alterações de João Melo salvas.')).toBeInTheDocument()
  expect(sent).toEqual([{ id: joao.id, version: 3, displayName: 'João Melo' }])
})

test('changes a password', async () => {
  const sent = recordPatches(() => HttpResponse.json(joao))
  const { user } = renderApp()
  await user.click(await screen.findByRole('button', { name: 'Editar João Lima' }))
  await user.type(screen.getByLabelText('Nova senha'), 'outra senha boa')
  await user.click(screen.getByRole('button', { name: 'Salvar alterações' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect(sent).toEqual([{ id: joao.id, version: 3, password: 'outra senha boa' }])
})

test('a version conflict never overwrites the newer data', async () => {
  const sent = recordPatches(() => problem(409, 'version_conflict'))
  const { user } = renderApp()
  await user.click(await screen.findByRole('button', { name: 'Editar João Lima' }))
  server.use(
    http.get(at('/users'), () => userPage([ana, { ...joao, displayName: 'João Novo', version: 4 }])),
  )
  await user.type(screen.getByLabelText('Nome'), ' Jr')
  const save = screen.getByRole('button', { name: 'Salvar alterações' })
  await user.click(save)
  expect(await screen.findByRole('alert')).toHaveTextContent(/Feche e abra de novo/)
  await screen.findByText('João Novo')
  await user.click(save)
  await waitFor(() => expect(sent).toHaveLength(2))
  expect(sent[1]).toEqual(sent[0])
  await screen.findByRole('alert')

  await user.click(screen.getByRole('button', { name: 'Cancelar' }))
  await user.click(screen.getByRole('button', { name: 'Editar João Novo' }))
  expect(screen.getByLabelText('Nome')).toHaveValue('João Novo')
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

test('asks before deactivating, and Escape returns to the button', async () => {
  const sent = recordPatches(() => HttpResponse.json({ ...joao, active: false }))
  const { user } = renderApp()
  const open = await screen.findByRole('button', { name: 'Desativar João Lima' })
  await user.click(open)
  await user.keyboard('{Escape}')
  expect(open).toHaveFocus()
  expect(sent).toEqual([])

  await user.click(open)
  const dialog = screen.getByRole('dialog', { name: 'Desativar João Lima?' })
  await user.click(within(dialog).getByRole('button', { name: 'Desativar' }))
  expect(await screen.findByText('Conta de João Lima desativada.')).toBeInTheDocument()
  expect(sent).toEqual([{ id: joao.id, version: 3, active: false }])
})

test('activates a user', async () => {
  const sent = recordPatches(() => HttpResponse.json({ ...bia, active: true }))
  const { user } = renderApp()
  await user.click(await screen.findByRole('button', { name: 'Ativar Bia Reis' }))
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Ativar' }))
  expect(await screen.findByText('Conta de Bia Reis ativada.')).toBeInTheDocument()
  expect(sent).toEqual([{ id: bia.id, version: 2, active: true }])
})

test('explains why the last administrator stays', async () => {
  recordPatches(() => problem(409, 'last_admin'))
  const { user } = renderApp()
  await user.click(await screen.findByRole('button', { name: 'Desativar Ana Souza' }))
  expect(screen.getByRole('dialog')).toHaveAccessibleDescription(
    'Esta é a sua conta: você sairá agora e não poderá mais entrar.',
  )
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Desativar' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(/único administrador ativo/)
})
