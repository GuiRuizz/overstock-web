import { Link, Outlet } from '@tanstack/react-router'
import type { components } from '@/api/schema'
import { SignOutButton } from '@/features/session/sign-out-button'
import { CountReminder } from '@/features/settings/count-reminder'

const screens = [
  { to: '/planta', label: 'Planta' },
  { to: '/produtos', label: 'Produtos' },
  { to: '/contagens', label: 'Contagens' },
  { to: '/historico', label: 'Histórico' },
  { to: '/configuracoes', label: 'Configurações' },
  { to: '/usuarios', label: 'Usuários' },
] as const

export function AppShell({ user }: { user: components['schemas']['CurrentUser'] }) {
  const shown = screens.filter(({ to }) => user.role === 'admin' || to === '/contagens')
  return (
    <>
      <header className="on-primary bg-primary text-primary-foreground">
        <a
          href="#content"
          className="bg-background text-foreground sr-only z-10 p-3 focus:not-sr-only focus:absolute"
        >
          Pular para o conteúdo
        </a>
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-8 gap-y-2 px-6 py-2">
          <p className="text-xl font-semibold">Overstock</p>
          <nav aria-label="Principal" className="flex flex-1 flex-wrap gap-x-5">
            {shown.map(({ to, label }) => (
              <Link
                key={to}
                to={to}
                className="inline-block border-b-4 border-transparent px-1 py-2 font-medium aria-[current=page]:border-beam"
              >
                {label}
              </Link>
            ))}
          </nav>
          <p className="text-right text-sm">
            <span className="block font-medium">{user.displayName}</span>
            <span className="block">{user.warehouse.name}</span>
          </p>
          <SignOutButton />
        </div>
      </header>
      <CountReminder />
      <main id="content" tabIndex={-1} className="mx-auto max-w-6xl p-6 outline-none">
        <Outlet />
      </main>
    </>
  )
}
