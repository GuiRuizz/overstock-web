import { Link, Outlet } from '@tanstack/react-router'
import {
  BoxesIcon,
  Building2Icon,
  ClipboardCheckIcon,
  HistoryIcon,
  MessagesSquareIcon,
  PackageOpenIcon,
  SlidersHorizontalIcon,
  UsersIcon,
  WarehouseIcon,
} from 'lucide-react'
import type { components } from '@/api/schema'
import { Logo } from '@/components/logo'
import { ThemeMenu } from '@/features/appearance/theme-menu'
import { CompanyPhoto } from '@/features/session/company-photo'
import { isPageOn } from '@/features/session/features'
import { SignOutButton } from '@/features/session/sign-out-button'
import { CountReminder } from '@/features/settings/count-reminder'
import { UnreadBadge, UnreadReminder, useUnread } from '@/features/support/unread'
import { cn } from '@/lib/utils'
import type { ReactNode } from 'react'

const support = { to: '/suporte', label: 'Suporte', icon: MessagesSquareIcon } as const

const screens = [
  { to: '/planta', label: 'Planta', icon: WarehouseIcon },
  { to: '/produtos', label: 'Produtos', icon: BoxesIcon },
  { to: '/pedidos', label: 'Pedidos', icon: PackageOpenIcon },
  { to: '/contagens', label: 'Contagens', icon: ClipboardCheckIcon },
  { to: '/historico', label: 'Histórico', icon: HistoryIcon },
  { to: '/configuracoes', label: 'Configurações', icon: SlidersHorizontalIcon },
  { to: '/usuarios', label: 'Usuários', icon: UsersIcon },
  support,
] as const

const superadminScreens = [{ to: '/empresas', label: 'Empresas', icon: Building2Icon }, support] as const

type Props = { user: components['schemas']['CurrentUser']; children?: ReactNode }

/** The menu is a sidebar on wide screens, and a bar at the bottom on phones and tablets. */
export function AppShell({ user, children = <Outlet /> }: Props) {
  const superadmin = user.role === 'superadmin'
  const unread = useUnread(superadmin || user.role === 'admin')
  const shown = superadmin
    ? superadminScreens
    : screens.filter(
        ({ to }) =>
          (user.role === 'admin' || to === '/pedidos' || to === '/contagens') &&
          isPageOn(user.features, to),
      )
  return (
    <div className="relative min-h-dvh lg:grid lg:grid-cols-[15.5rem_minmax(0,1fr)]">
      <header className="bg-background flex flex-wrap items-center gap-x-4 gap-y-2 border-b px-4 py-2.5 sm:max-lg:pr-20 lg:sticky lg:top-0 lg:h-dvh lg:flex-col lg:flex-nowrap lg:items-stretch lg:gap-8 lg:overflow-y-auto lg:border-r lg:border-b-0 lg:p-5">
        <a
          href="#content"
          className="bg-background sr-only z-50 rounded-lg p-3 focus:not-sr-only focus:absolute"
        >
          Pular para o conteúdo
        </a>
        <Logo alt="Overstock" className="h-7 max-lg:my-2 lg:mt-2 lg:h-9 lg:self-start" />
        <nav
          aria-label="Principal"
          className="bg-background fixed inset-x-0 bottom-0 z-40 flex justify-around overflow-x-auto border-t pb-[env(safe-area-inset-bottom)] lg:static lg:flex-col lg:justify-start lg:gap-1 lg:overflow-visible lg:border-0 lg:pb-0"
        >
          {shown.map(({ to, label, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              className="text-muted-foreground hover:text-foreground lg:hover:bg-muted relative aria-[current=page]:text-primary lg:aria-[current=page]:bg-button flex min-h-14 flex-col items-center justify-center gap-1 px-1 text-xs font-semibold -outline-offset-2! lg:min-h-11 lg:flex-row lg:justify-start lg:gap-3 lg:rounded-lg lg:px-3 lg:text-base lg:outline-offset-2! lg:aria-[current=page]:text-white"
            >
              <Icon aria-hidden className="size-5 shrink-0" />
              {label}
              {to === '/suporte' && (
                <UnreadBadge count={unread} className="absolute top-1 left-1/2 lg:static lg:ml-auto" />
              )}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex flex-wrap max-sm:w-full items-center justify-end gap-3 lg:mt-auto lg:ml-0 lg:justify-between lg:border-t lg:pt-4">
          <p className="min-w-0 text-right text-sm max-sm:grow max-sm:text-left lg:basis-full lg:text-left">
            <span className="block font-semibold break-words">{user.displayName}</span>
            <span className="text-muted-foreground block break-words">
              {superadmin ? 'Superadmin' : user.warehouse.name}
            </span>
          </p>
          <ThemeMenu />
          <SignOutButton />
        </div>
      </header>
      {!superadmin && (
        <div className="absolute top-2.5 right-4 grid lg:top-4 lg:right-10">
          <CompanyPhoto user={user} />
        </div>
      )}
      {/* The space at the top is for the photo. */}
      <div className={superadmin ? 'min-w-0' : 'min-w-0 lg:pt-19'}>
        {!superadmin && <UnreadReminder count={unread} />}
        {!superadmin && <CountReminder />}
        <main
          id="content"
          tabIndex={-1}
          className={cn('mx-auto max-w-6xl px-4 pt-6 pb-24 outline-none sm:px-6 lg:px-10 lg:pb-10', superadmin && 'lg:pt-10')}
        >
          {children}
        </main>
      </div>
    </div>
  )
}
