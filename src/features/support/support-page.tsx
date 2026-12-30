import { Link, useParams } from '@tanstack/react-router'
import { ChevronRightIcon, CircleOffIcon, MessageCircleQuestionIcon } from 'lucide-react'
import { LoadError } from '@/components/load-error'
import { LoadMore } from '@/components/load-more'
import { StatusBadge } from '@/components/status-badge'
import { useCompanies, useCompany, type Company } from '@/features/companies/companies'
import { useIsSuperadmin } from '@/features/session/session'
import { Conversation } from './conversation'
import { UnreadBadge } from './unread'

/** An administrator writes to support here. The superadmin sees every company that wrote. */
export function SupportPage() {
  if (useIsSuperadmin()) return <Inbox />
  return (
    <div className="grid max-w-3xl gap-5">
      <title>Suporte | Overstock</title>
      <div>
        <h1>Suporte</h1>
        <p className="text-muted-foreground mt-1">
          Fale com a equipe do Overstock. Todos os administradores da sua empresa veem esta conversa.
        </p>
      </div>
      <Conversation />
    </div>
  )
}

/** Those that wait for an answer come first, and then the most recent. */
const byUrgency = (a: Company, b: Company) =>
  Number(b.awaitingReply) - Number(a.awaitingReply) ||
  (b.lastMessageAt ?? '').localeCompare(a.lastMessageAt ?? '')

function Inbox() {
  const companies = useCompanies(30_000)
  const conversations = companies.data?.pages
    .flatMap((page) => page.items)
    .filter((company) => company.lastMessageAt)
    .sort(byUrgency)
  return (
    <div className="grid max-w-3xl gap-5">
      <title>Suporte | Overstock</title>
      <h1>Suporte</h1>
      {companies.isPending && <p role="status">Carregando conversas…</p>}
      {conversations?.length === 0 && (
        <p>
          Nenhuma empresa escreveu ainda. Para começar uma conversa, abra{' '}
          <Link to="/empresas" className="text-primary underline">
            Empresas
          </Link>
          .
        </p>
      )}
      {conversations && conversations.length > 0 && (
        <ul className="panel divide-y">
          {conversations.map((company) => (
            <li key={company.id}>
              <Link
                to="/suporte/$companyId"
                params={{ companyId: company.id }}
                className="hover:bg-muted flex min-h-16 flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 -outline-offset-2!"
              >
                <span className="flex min-w-40 grow items-center gap-2 font-semibold break-words">
                  {company.name}
                  <UnreadBadge count={company.unreadMessages} />
                </span>
                {company.awaitingReply && (
                  <StatusBadge icon={MessageCircleQuestionIcon} tone="notice" label="Aguarda resposta" />
                )}
                {!company.active && <StatusBadge icon={CircleOffIcon} tone="neutral" label="Inativa" />}
                <span className="text-muted-foreground text-sm">
                  {new Date(company.lastMessageAt!).toLocaleString('pt-BR', {
                    dateStyle: 'short',
                    timeStyle: 'short',
                  })}
                </span>
                <ChevronRightIcon aria-hidden className="text-muted-foreground size-5 shrink-0" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      <LoadError query={companies} />
      <LoadMore query={companies} label="Carregar mais conversas" />
    </div>
  )
}

export function CompanySupportPage() {
  const { companyId } = useParams({ from: '/suporte/$companyId' })
  const company = useCompany(companyId)
  const name = company?.name ?? 'Conversa'
  return (
    <div className="grid max-w-3xl gap-5">
      <title>{`${name} | Suporte | Overstock`}</title>
      <div>
        <Link to="/suporte" className="text-primary underline">
          Todas as conversas
        </Link>
        <h1 className="mt-2 break-words">{name}</h1>
        {company && !company.active && (
          <p className="text-muted-foreground mt-1">
            Empresa inativa: ninguém dela consegue entrar para ler sua resposta.
          </p>
        )}
      </div>
      <Conversation key={companyId} companyId={companyId} />
    </div>
  )
}
