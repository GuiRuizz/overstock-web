import { StatusBadge } from '@/components/status-badge'
import { Link, useParams } from '@tanstack/react-router'
import { CircleCheckIcon, CircleOffIcon } from 'lucide-react'
import { useState } from 'react'
import { LoadError } from '@/components/load-error'
import { LoadMore } from '@/components/load-more'
import { Button } from '@/components/ui/button'
import { useCompany } from '@/features/companies/companies'
import { useSession } from '@/features/session/session'
import { StatusDialog } from './status-dialog'
import { UserDialog } from './user-dialog'
import { roleLabels, type User } from './user-form'
import { useUsers } from './users'

export function UsersPage() {
  return (
    <div className="grid gap-5">
      <title>Usuários | Overstock</title>
      <Users />
    </div>
  )
}

/** The superadmin manages the users of any company here. */
export function CompanyUsersPage() {
  const { companyId } = useParams({ from: '/empresas/$companyId' })
  const name = useCompany(companyId)?.name ?? 'Empresa'
  return (
    <div className="grid gap-5">
      <title>{`Usuários | ${name} | Overstock`}</title>
      <div>
        <Link to="/empresas" className="text-primary underline">
          Todas as empresas
        </Link>
        <p className="text-muted-foreground mt-2 font-medium break-words">{name}</p>
      </div>
      <Users key={companyId} companyId={companyId} />
    </div>
  )
}

function Users({ companyId }: { companyId?: string }) {
  const users = useUsers(companyId)
  const [notice, setNotice] = useState('')
  const items = users.data?.pages.flatMap((page) => page.items)

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1>Usuários</h1>
        <UserDialog companyId={companyId} trigger={<Button>Novo usuário</Button>} onSaved={setNotice} />
      </div>
      <p role="status" className="-my-2 min-h-6 font-medium">
        {users.isPending ? 'Carregando usuários…' : notice}
      </p>
      {items?.length === 0 && <p>Nenhum usuário cadastrado. Use “Novo usuário” para criar o primeiro.</p>}
      {items && items.length > 0 && <UsersTable companyId={companyId} users={items} onSaved={setNotice} />}
      <LoadError query={users} />
      <LoadMore query={users} label="Carregar mais usuários" />
    </>
  )
}

type TableProps = { companyId?: string; users: User[]; onSaved: (message: string) => void }

function UsersTable({ companyId, users, onSaved }: TableProps) {
  const ownId = useSession().data?.user?.id
  return (
    <div className="panel overflow-x-auto">
      <table className="w-full text-left">
        <caption className="sr-only">Usuários cadastrados</caption>
        <thead className="bg-muted text-muted-foreground border-b">
          <tr className="*:px-4 *:py-3 *:font-medium">
            <th scope="col">Nome</th>
            <th scope="col">Usuário</th>
            <th scope="col">Perfil</th>
            <th scope="col">Situação</th>
            {companyId && <th scope="col">Cadastro</th>}
            <th scope="col">
              <span className="sr-only">Ações</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {users.map((user) => (
            <tr key={user.id} className="*:px-4 *:py-2">
              <th scope="row" className="font-medium break-words">
                {user.displayName}
                {user.id === ownId && <span className="text-muted-foreground font-normal"> (você)</span>}
              </th>
              <td className="break-all">{user.username}</td>
              <td>{roleLabels[user.role] ?? 'Outro perfil'}</td>
              <td>
                {user.active ? (
                  <StatusBadge icon={CircleCheckIcon} tone="success" label="Ativo" />
                ) : (
                  <StatusBadge icon={CircleOffIcon} tone="neutral" label="Inativo" />
                )}
              </td>
              {companyId && <td>{new Date(user.createdAt).toLocaleDateString('pt-BR')}</td>}
              <td className="text-right whitespace-nowrap">
                <UserDialog
                  companyId={companyId}
                  user={user}
                  onSaved={onSaved}
                  trigger={
                    <Button variant="ghost" aria-label={`Editar ${user.displayName}`}>
                      Editar
                    </Button>
                  }
                />
                <StatusDialog
                  user={user}
                  companyId={companyId}
                  isOwn={user.id === ownId}
                  onSaved={onSaved}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
