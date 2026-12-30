import {
  createRootRoute,
  createRoute,
  createRouter,
  Link,
  Navigate,
  redirect,
  type RouterHistory,
  useRouterState,
} from '@tanstack/react-router'
import { useEffect, useRef } from 'react'
import { errorMessage } from './api/error-message'
import type { components } from './api/schema'
import { AppShell } from './components/app-shell'
import { ErrorAlert } from './components/error-alert'
import { Button } from './components/ui/button'
import { CompaniesPage } from './features/companies/companies-page'
import { LayoutPage } from './features/layout/layout-page'
import { isPageOn } from './features/session/features'
import { LoginScreen } from './features/session/login-screen'
import { useSession } from './features/session/session'
import { SettingsPage } from './features/settings/settings-page'
import { CountLocationPage } from './features/counts/count-location-page'
import { CountPage } from './features/counts/count-page'
import { CountsPage } from './features/counts/counts-page'
import { OrderPage } from './features/orders/order-page'
import { orderList, OrdersPage, type OrderSearch } from './features/orders/orders-page'
import { isDay } from './features/settings/stock-settings'
import { HistoryPage, type HistorySearch } from './features/stock/history-page'
import { LocationPage } from './features/stock/location-page'
import { ReportedPage } from './features/stock/reported-page'
import { SkuPage } from './features/stock/sku-page'
import { SkusPage } from './features/stock/skus-page'
import type { SkuFilter } from './features/stock/stock'
import { CompanySupportPage, SupportPage } from './features/support/support-page'
import { CompanyUsersPage, UsersPage } from './features/users/users-page'

/** Each role has its own pages. The API refuses everything else, so other addresses lead to the first that is on. */
const pagesOf: Record<
  components['schemas']['AccountRole'],
  { allowed: RegExp; first: ('/empresas' | '/usuarios' | '/contagens' | '/pedidos')[] }
> = {
  superadmin: { allowed: /^\/(empresas|suporte)(\/|$)/, first: ['/empresas'] },
  admin: { allowed: /^\/(?!empresas(\/|$)|suporte\/.)/, first: ['/usuarios'] },
  staff: { allowed: /^\/(contagens|pedidos)(\/|$)/, first: ['/contagens', '/pedidos'] },
}

/** Without a session the sign-in screen takes the place of any page, so the address is kept. */
function Root() {
  const session = useSession()
  // The page on the screen. During a redirect, the address already is the next one.
  const pathname = useRouterState({ select: ({ matches }) => matches.at(-1)?.pathname ?? '/' })
  const wasSignedOut = useRef(false)
  const signedOut = session.data && !session.data.user
  useEffect(() => {
    // The sign-in form is gone, and the focus with it.
    if (wasSignedOut.current && signedOut === false) document.getElementById('content')?.focus()
    wasSignedOut.current = signedOut === true
  }, [signedOut])

  if (session.isPending) {
    return (
      <p role="status" className="p-6">
        <title>Overstock</title>
        Carregando…
      </p>
    )
  }
  if (!session.data) {
    return (
      <main className="mx-auto grid max-w-lg justify-items-start gap-4 p-6">
        <title>Erro | Overstock</title>
        <h1>Overstock</h1>
        <ErrorAlert>{errorMessage(session.error)}</ErrorAlert>
        <Button
          aria-disabled={session.isFetching}
          onClick={() => !session.isFetching && session.refetch()}
        >
          {session.isFetching ? 'Carregando…' : 'Tentar novamente'}
        </Button>
      </main>
    )
  }
  const { user, expired } = session.data
  if (!user) return <LoginScreen expired={expired} />
  const pages = pagesOf[user.role] ?? pagesOf.staff
  const first = pages.first.find((page) => isPageOn(user.features, page))
  if (!first) {
    return (
      <AppShell key={user.id} user={user}>
        <title>Overstock</title>
        <h1>Nenhum recurso ligado na web</h1>
        <p className="mt-4">Use o aplicativo no celular, ou fale com o administrador da sua empresa.</p>
      </AppShell>
    )
  }
  if (!pages.allowed.test(pathname) || !isPageOn(user.features, pathname)) {
    return <Navigate to={first} replace />
  }
  return <AppShell key={user.id} user={user} />
}

const rootRoute = createRootRoute({
  component: Root,
  notFoundComponent: () => (
    <>
      <title>Página não encontrada | Overstock</title>
      <h1>Página não encontrada</h1>
      <Link to="/usuarios" className="text-primary underline">
        Ir para Usuários
      </Link>
    </>
  ),
  errorComponent: () => (
    <main className="grid justify-items-start gap-4 p-6">
      <title>Erro | Overstock</title>
      <h1>Esta página parou de funcionar</h1>
      <Button onClick={() => window.location.reload()}>Recarregar a página</Button>
    </main>
  ),
})

const homeRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  beforeLoad: () => {
    throw redirect({ to: '/usuarios', replace: true })
  },
})

const usersRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/usuarios',
  component: UsersPage,
})

const companiesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/empresas',
  component: CompaniesPage,
})

const companyUsersRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/empresas/$companyId',
  component: CompanyUsersPage,
})

const supportRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/suporte',
  component: SupportPage,
})

const companySupportRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/suporte/$companyId',
  component: CompanySupportPage,
})

// The router reads a value such as 123 in the address as a number.
const text = (value: unknown) =>
  typeof value === 'string' || typeof value === 'number' ? String(value) || undefined : undefined
const day = (value: unknown) =>
  typeof value === 'string' && isDay(value) ? value : undefined

const layoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/planta',
  validateSearch: ({ sala }): { sala?: string } => ({ sala: text(sala) }),
  component: LayoutPage,
})

const settingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/configuracoes',
  component: SettingsPage,
})

const skusRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/produtos',
  validateSearch: ({ q, list }): SkuFilter => ({
    q: text(q)?.slice(0, 100),
    list: list === 'needs_location' || list === 'overplaced' ? list : undefined,
  }),
  component: SkusPage,
})

const reportedRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/produtos/nao-encontrados',
  component: ReportedPage,
})

const skuRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/produtos/$skuId',
  component: SkuPage,
})

const locationRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/localizacoes/$locationId',
  component: LocationPage,
})

const ordersRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/pedidos',
  validateSearch: ({ list, number }): OrderSearch => ({
    list: orderList(list),
    number: text(number)?.slice(0, 100),
  }),
  component: OrdersPage,
})

const orderRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/pedidos/$orderId',
  component: OrderPage,
})

const countsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/contagens',
  component: CountsPage,
})

const countRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/contagens/$countId',
  component: CountPage,
})

const countLocationRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/contagens/$countId/localizacoes/$locationId',
  component: CountLocationPage,
})

const historyRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/historico',
  validateSearch: (search): HistorySearch => ({
    skuId: text(search.skuId),
    locationId: text(search.locationId),
    userId: text(search.userId),
    from: day(search.from),
    to: day(search.to),
  }),
  component: HistoryPage,
})

const routeTree = rootRoute.addChildren([
  homeRoute,
  layoutRoute,
  skusRoute,
  reportedRoute,
  skuRoute,
  locationRoute,
  ordersRoute,
  orderRoute,
  countsRoute,
  countRoute,
  countLocationRoute,
  historyRoute,
  settingsRoute,
  usersRoute,
  companiesRoute,
  companyUsersRoute,
  supportRoute,
  companySupportRoute,
])

export function createAppRouter(history?: RouterHistory) {
  return createRouter({ routeTree, history })
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createAppRouter>
  }
}
