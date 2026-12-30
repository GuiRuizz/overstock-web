import { Link } from '@tanstack/react-router'
import { CircleCheckIcon, CircleOffIcon } from 'lucide-react'
import { useState } from 'react'
import { LoadError } from '@/components/load-error'
import { LoadMore } from '@/components/load-more'
import { StatusBadge } from '@/components/status-badge'
import { useCompanies } from './companies'
import {
  CompanyStatusDialog,
  DeleteCompanyDialog,
  NewCompanyDialog,
  RenameCompanyDialog,
} from './company-dialogs'
import { CompanyFeaturesDialog } from './features-dialog'

export function CompaniesPage() {
  const companies = useCompanies()
  const [notice, setNotice] = useState('')
  const items = companies.data?.pages.flatMap((page) => page.items)

  return (
    <div className="grid gap-5">
      <title>Empresas | Overstock</title>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1>Empresas</h1>
        <NewCompanyDialog onSaved={setNotice} />
      </div>
      <p role="status" className="-my-2 min-h-6 font-medium">
        {companies.isPending ? 'Carregando empresas…' : notice}
      </p>
      {items?.length === 0 && (
        <p>Nenhuma empresa cadastrada. Use “Nova empresa” para criar a primeira.</p>
      )}
      {items && items.length > 0 && (
        <div className="panel overflow-x-auto">
          <table className="w-full text-left">
            <caption className="sr-only">Empresas cadastradas</caption>
            <thead className="bg-muted text-muted-foreground border-b">
              <tr className="*:px-4 *:py-3 *:font-medium">
                <th scope="col">Nome</th>
                <th scope="col">Situação</th>
                <th scope="col">Usuários</th>
                <th scope="col">Recursos</th>
                <th scope="col">Suporte</th>
                <th scope="col">
                  <span className="sr-only">Ações</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {items.map((company) => (
                <tr key={company.id} className="*:px-4 *:py-2">
                  <th scope="row" className="min-w-40 font-medium break-words">
                    {company.name}
                  </th>
                  <td>
                    {company.active ? (
                      <StatusBadge icon={CircleCheckIcon} tone="success" label="Ativa" />
                    ) : (
                      <StatusBadge icon={CircleOffIcon} tone="neutral" label="Inativa" />
                    )}
                  </td>
                  <td>
                    <Link
                      to="/empresas/$companyId"
                      params={{ companyId: company.id }}
                      aria-label={`Usuários de ${company.name}`}
                      className="text-primary whitespace-nowrap underline"
                    >
                      Gerenciar
                    </Link>
                  </td>
                  <td className="whitespace-nowrap">
                    <CompanyFeaturesDialog company={company} onSaved={setNotice} />
                  </td>
                  <td>
                    <Link
                      to="/suporte/$companyId"
                      params={{ companyId: company.id }}
                      aria-label={`Conversa com ${company.name}${company.awaitingReply ? ', aguarda resposta' : ''}`}
                      className="text-primary whitespace-nowrap underline"
                    >
                      {company.awaitingReply ? 'Responder' : 'Conversa'}
                    </Link>
                  </td>
                  <td className="text-right whitespace-nowrap">
                    <RenameCompanyDialog company={company} onSaved={setNotice} />
                    <CompanyStatusDialog company={company} onSaved={setNotice} />
                    <DeleteCompanyDialog company={company} onSaved={setNotice} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <LoadError query={companies} />
      <LoadMore query={companies} label="Carregar mais empresas" />
    </div>
  )
}
