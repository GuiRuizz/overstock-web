import {
  createRootRoute,
  createRoute,
  createRouter,
  Link,
  redirect,
  type RouterHistory,
} from '@tanstack/react-router'
import { useEffect, useRef } from 'react'
import { errorMessage } from './api/error-message'
import { AppShell } from './components/app-shell'
import { ErrorAlert } from './components/error-alert'
import { Button } from './components/ui/button'
import { LayoutPage } from './features/layout/layout-page'
import { LoginScreen } from './features/session/login-screen'
import { useSession } from './features/session/session'
import { SignOutButton } from './features/session/sign-out-button'
import { SettingsPage } from './features/settings/settings-page'
import { UsersPage } from './features/users/users-page'

/** Without a session the sign-in screen takes the place of any page, so the address is kept. */
function Root() {
  const session = useSession()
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
        <h1 className="text-2xl font-semibold">Overstock</h1>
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
  if (user.role !== 'admin') {
    return (
      <main
        id="content"
        tabIndex={-1}
        className="mx-auto grid max-w-lg justify-items-start gap-4 p-6 outline-none"
      >
        <title>Acesso só para administradores | Overstock</title>
        <h1 className="text-2xl font-semibold">Acesso só para administradores</h1>
        <p>
          Você entrou como {user.displayName}, uma conta sem acesso à administração. Para separar
          pedidos e fazer contagens, use o aplicativo Overstock. Se você precisa administrar o
          estoque, peça a um administrador para mudar seu perfil.
        </p>
        <SignOutButton />
      </main>
    )
  }
  return <AppShell key={user.id} user={user} />
}

const rootRoute = createRootRoute({
  component: Root,
  notFoundComponent: () => (
    <>
      <title>Página não encontrada | Overstock</title>
      <h1 className="text-2xl font-semibold">Página não encontrada</h1>
      <Link to="/usuarios" className="text-primary underline">
        Ir para Usuários
      </Link>
    </>
  ),
  errorComponent: () => (
    <main className="grid justify-items-start gap-4 p-6">
      <title>Erro | Overstock</title>
      <h1 className="text-2xl font-semibold">Esta página parou de funcionar</h1>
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

const layoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/planta',
  component: LayoutPage,
})

const settingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/configuracoes',
  component: SettingsPage,
})

const routeTree = rootRoute.addChildren([homeRoute, layoutRoute, settingsRoute, usersRoute])

export function createAppRouter(history?: RouterHistory) {
  return createRouter({ routeTree, history })
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createAppRouter>
  }
}
