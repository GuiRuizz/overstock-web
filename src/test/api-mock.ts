import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import type { components, paths } from '@/api/schema'

type Schemas = components['schemas']

/** The address of a contract path, checked against the contract. */
export const at = (path: keyof paths) => `*/api/v1${path.replace(/{(\w+)}/g, ':$1')}`

export const admin: Schemas['CurrentUser'] = {
  id: '00000000-0000-4000-8000-000000000001',
  username: 'ana',
  displayName: 'Ana Souza',
  role: 'admin',
  warehouse: { id: '00000000-0000-4000-8000-0000000000aa', name: 'mock-warehouse' },
}

export const users: Schemas['User'][] = [
  { id: admin.id, username: 'ana', displayName: 'Ana Souza', role: 'admin', active: true, version: 1 },
  {
    id: '00000000-0000-4000-8000-000000000002',
    username: 'joao',
    displayName: 'João Lima',
    role: 'staff',
    active: true,
    version: 3,
  },
  {
    id: '00000000-0000-4000-8000-000000000003',
    username: 'bia',
    displayName: 'Bia Reis',
    role: 'staff',
    active: false,
    version: 2,
  },
]

export const me = (user: Schemas['CurrentUser']) => http.get(at('/me'), () => HttpResponse.json(user))

export const signedIn = (user: Schemas['CurrentUser']) =>
  HttpResponse.json<Schemas['LoginResponse']>({
    token: null,
    expiresAt: '2026-12-29T23:00:00Z',
    user,
  })

export const userPage = (items: Schemas['User'][], nextCursor: string | null = null) =>
  HttpResponse.json<Schemas['UserPage']>({ items, nextCursor })

export const problem = (
  status: number,
  code: string,
  extra: Partial<Schemas['Problem']> = {},
  headers: Record<string, string> = {},
) =>
  HttpResponse.json<Schemas['Problem']>(
    { type: 'about:blank', title: 'Error', status, code, requestId: 'req-1', ...extra },
    { status, headers: { 'Content-Type': 'application/problem+json', ...headers } },
  )

/** By default: signed in as an administrator, with three users. */
export const server = setupServer(
  me(admin),
  http.get(at('/users'), () => userPage(users)),
)
