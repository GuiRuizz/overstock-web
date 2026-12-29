import { createRootRoute, createRoute, createRouter, type RouterHistory } from '@tanstack/react-router'

const rootRoute = createRootRoute()

const homeRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: () => (
    <main className="p-8">
      <h1 className="text-2xl font-semibold">Overstock</h1>
      <p>Administração do estoque</p>
    </main>
  ),
})

const routeTree = rootRoute.addChildren([homeRoute])

export function createAppRouter(history?: RouterHistory) {
  return createRouter({ routeTree, history })
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createAppRouter>
  }
}
