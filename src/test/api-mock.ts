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
  features: ['orders', 'counts', 'moves', 'history'],
}

const createdAt = '2027-01-05T12:00:00Z'
export const users: Schemas['User'][] = [
  { id: admin.id, username: 'ana', displayName: 'Ana Souza', role: 'admin', active: true, version: 1, createdAt },
  {
    id: '00000000-0000-4000-8000-000000000002',
    username: 'joao',
    displayName: 'João Lima',
    role: 'staff',
    active: true,
    version: 3,
    createdAt,
  },
  {
    id: '00000000-0000-4000-8000-000000000003',
    username: 'bia',
    displayName: 'Bia Reis',
    role: 'staff',
    active: false,
    version: 2,
    createdAt,
  },
]

const column = (
  code: string,
  version: number,
  levels: number,
  place: Pick<Schemas['Column'], 'xMm' | 'yMm' | 'rotationDeg'>,
): Schemas['Column'] => ({
  id: `id-${code}`,
  roomId: 'id-room',
  code,
  ...place,
  widthMm: 2700,
  depthMm: 1100,
  heightMm: 6005,
  version,
  levels: Array.from({ length: levels }, (_, index) => ({
    id: `id-${code}-${index + 1}`,
    columnId: `id-${code}`,
    level: index + 1,
    code: `${code}-${index + 1}`,
    stockMode: 'volatile',
  })),
})

export const columns = [
  column('A10', 1, 2, { xMm: 9000, yMm: 0, rotationDeg: 90 }),
  column('A3', 4, 3, { xMm: -1250, yMm: 3007, rotationDeg: 0 }),
] as const

export const room: Schemas['Room'] = { id: 'id-room', name: 'Sala principal', floor: null, version: 2 }

export const layout = (
  items: readonly Schemas['Column'][],
  floor: Schemas['FloorSize'] | null = null,
  others: Schemas['Room'][] = [],
) =>
  HttpResponse.json<Schemas['Layout']>({
    warehouseId: admin.warehouse.id,
    floor,
    rooms: [{ ...room, floor }, ...others],
    columns: [...items],
  })

export const settings: Schemas['StockSettings'] = {
  stockMode: 'volatile',
  countIntervalDays: 3,
  chosen: true,
  timeZone: 'America/Sao_Paulo',
  // The 10th in São Paulo, still the 9th in Pago Pago.
  schedule: { lastCompletedAt: '2027-01-10T04:00:00Z', dueDate: '2027-01-13', status: 'upcoming' },
  openCountId: null,
  version: 5,
}

export const sku: Schemas['Sku'] = {
  id: 'id-SKU001',
  code: 'SKU001',
  name: 'Calça jeans',
  photoUrl: null,
  barcode: '0789',
  active: true,
  erpUnits: 50,
  needsLocation: false,
  placedUnits: null,
  unplacedUnits: null,
  overplacedUnits: null,
}

/** 5 × 12, 2 × 20 and 3 loose units of the SKU at A3-2. */
export const placement: Schemas['Placement'] = {
  id: 'id-placement',
  sku,
  location: columns[1].levels[1]!,
  quantity: {
    boxes: [
      { unitsPerBox: 12, count: 5 },
      { unitsPerBox: 20, count: 2 },
    ],
    looseUnits: 3,
    totalUnits: 103,
  },
  quantityRecordedAt: '2027-01-08T15:00:00Z',
  reservedUnits: 0,
  lastSeenAt: '2027-01-10T04:00:00Z',
  possiblyOutdated: false,
  reportedMissingAt: null,
  version: 4,
}

/** The same warehouse in fixed mode. */
export const fixedColumns = columns.map((item) => ({
  ...item,
  levels: item.levels.map((level) => ({ ...level, stockMode: 'fixed' as const })),
}))
export const fixedPlacement: Schemas['Placement'] = {
  ...placement,
  location: fixedColumns[1]!.levels[1]!,
}

export const skuPage = (items: Schemas['Sku'][], nextCursor: string | null = null) =>
  HttpResponse.json<Schemas['SkuPage']>({ items, nextCursor })

export const skuDetail = (placements: Schemas['Placement'][], item = sku) =>
  HttpResponse.json<Schemas['SkuDetail']>({ sku: item, placements })

export const connection: Schemas['ErpConnection'] = {
  state: 'connected',
  provider: 'lexos_hub',
  baseUrl: null,
  company: null,
  site: null,
  hasWebhook: false,
  lastSuccessfulSyncAt: '2027-01-10T04:00:00Z',
  lastError: null,
  runningSyncId: null,
}

/** Open, with one of two locations visited. */
export const count: Schemas['Count'] = {
  id: 'id-count',
  status: 'open',
  withQuantities: false,
  startedAt: '2027-01-10T04:00:00Z',
  startedBy: 'Ana Souza',
  endedAt: null,
  visitedLocations: 1,
  totalLocations: 2,
}

export const countPage = (items: Schemas['Count'][], nextCursor: string | null = null) =>
  HttpResponse.json<Schemas['CountPage']>({ items, nextCursor })

export const countLocations = (visited: boolean[]) =>
  HttpResponse.json<Schemas['CountLocations']>({
    items: visited.map((done, index) => ({
      location: columns[1].levels[index]!,
      visited: done,
      finishedAt: done ? '2027-01-10T05:00:00Z' : null,
      finishedBy: done ? 'João Lima' : null,
    })),
  })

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

/** By default: signed in as an administrator, with three users, two columns, volatile stock and one SKU. */
export const server = setupServer(
  me(admin),
  http.get(at('/users'), () => userPage(users)),
  http.get(at('/support-messages/unread'), () => HttpResponse.json({ count: 0 })),
  http.put(at('/support-messages/read'), () => new HttpResponse(null, { status: 204 })),
  http.put(at('/companies/{companyId}/support-messages/read'), () => new HttpResponse(null, { status: 204 })),
  http.get(at('/layout'), () => layout(columns)),
  http.get(at('/stock-settings'), () => HttpResponse.json(settings)),
  http.get(at('/counts'), () => countPage([])),
  http.get(at('/placements/reported-missing'), () => HttpResponse.json({ items: [], nextCursor: null })),
  http.get(at('/counts/{countId}'), () => HttpResponse.json(count)),
  http.get(at('/counts/{countId}/locations'), () => countLocations([true, false])),
  http.get(at('/counts/{countId}/not-found-skus'), () => skuPage([sku])),
  http.get(at('/skus'), () => skuPage([sku])),
  http.get(at('/skus/{skuId}'), () => skuDetail([placement])),
  http.get(at('/integrations/erp'), () => HttpResponse.json(connection)),
  http.get(at('/sync/status'), () =>
    HttpResponse.json<Schemas['SyncStatus']>({
      lastSuccessfulSyncAt: connection.lastSuccessfulSyncAt,
      stale: false,
    }),
  ),
)
