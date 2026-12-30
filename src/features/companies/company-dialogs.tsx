import { useRef, useState, type FormEvent } from 'react'
import { api, isGone, problemCode, request } from '@/api/client'
import { errorMessage, refusedFields } from '@/api/error-message'
import type { components } from '@/api/schema'
import { useDialogSave } from '@/api/use-dialog-save'
import { ErrorAlert } from '@/components/error-alert'
import { Field } from '@/components/field'
import { FormDialog } from '@/components/form-dialog'
import { Button } from '@/components/ui/button'
import { validate } from '@/features/users/user-form'
import { useRefreshCompanies, type Company } from './companies'

type Schemas = components['schemas']
type Errors = { company?: string; displayName?: string; username?: string; password?: string }
type OnSaved = (message: string) => void

const text = (data: FormData, name: string) => String(data.get(name)).trim()

function checkName(name: string) {
  if (!name) return 'Informe o nome da empresa.'
  return [...name].length > 100 ? 'Use no máximo 100 caracteres.' : undefined
}

export function NewCompanyDialog({ onSaved }: { onSaved: OnSaved }) {
  const [errors, setErrors] = useState<Errors>({})
  const form = useDialogSave({
    send: (body: Schemas['CompanyCreate'], key) =>
      request(api.POST('/companies', { params: { header: { 'Idempotency-Key': key } }, body })),
    onSaved: ({ name }) => onSaved(`Empresa ${name} cadastrada.`),
    refresh: useRefreshCompanies(),
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (form.save.isPending) return
    const data = new FormData(event.currentTarget)
    const name = text(data, 'company')
    const admin = {
      displayName: text(data, 'displayName'),
      username: text(data, 'username'),
      password: String(data.get('password')),
    }
    const company = checkName(name)
    const found: Errors = { ...(company && { company }), ...validate({ ...admin, role: 'admin' }) }
    setErrors(found)
    if (Object.keys(found).length > 0) return
    form.save.mutate(
      { name, admin },
      {
        onError: (error) => {
          const code = problemCode(error)
          const refused = refusedFields(error)
          setErrors(
            code === 'company_name_taken'
              ? { company: errorMessage(error) }
              : code === 'username_taken'
                ? { username: errorMessage(error) }
                : {
                    company: refused.name,
                    displayName: refused['admin.displayName'],
                    username: refused['admin.username'],
                    password: refused['admin.password'],
                  },
          )
        },
      },
    )
  }

  return (
    <FormDialog
      open={form.open}
      onOpenChange={(open) => form.changeOpen(open) && setErrors({})}
      trigger={<Button>Nova empresa</Button>}
      title="Nova empresa"
      description="A empresa começa vazia. O administrador dela monta a planta e cadastra a equipe."
      errors={errors}
      submitLabel="Cadastrar empresa"
      pending={form.save.isPending}
      onSubmit={submit}
    >
      <Field label="Nome da empresa" name="company" autoComplete="off" error={errors.company} />
      <fieldset className="grid gap-5 border-t pt-4">
        <legend className="float-left font-bold">Primeiro administrador</legend>
        <Field label="Nome" name="displayName" autoComplete="off" error={errors.displayName} />
        <Field
          label="Usuário"
          name="username"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          hint="É o nome usado para entrar, como maria.silva. Não pode ser mudado depois."
          error={errors.username}
        />
        <Field
          label="Senha"
          name="password"
          type="password"
          autoComplete="new-password"
          hint="No mínimo 10 caracteres. Informe à pessoa por um meio seguro."
          error={errors.password}
        />
      </fieldset>
      {form.save.isError && !errors.company && !errors.username && (
        <ErrorAlert>{errorMessage(form.save.error)}</ErrorAlert>
      )}
    </FormDialog>
  )
}

const useUpdateCompany = (company: Company, onSaved: (saved: Company) => void) =>
  useDialogSave({
    send: (body: Schemas['CompanyUpdate']) =>
      request(
        api.PATCH('/companies/{companyId}', { params: { path: { companyId: company.id } }, body }),
      ),
    onSaved,
    refresh: useRefreshCompanies(),
  })

type RowProps = { company: Company; onSaved: OnSaved }

export function RenameCompanyDialog({ company, onSaved }: RowProps) {
  const [error, setError] = useState<{ name?: string }>({})
  const form = useUpdateCompany(company, ({ name }) => onSaved(`Nome mudado para ${name}.`))
  return (
    <FormDialog
      open={form.open}
      onOpenChange={(open) => form.changeOpen(open) && setError({})}
      trigger={
        <Button variant="ghost" aria-label={`Renomear ${company.name}`}>
          Renomear
        </Button>
      }
      title={`Renomear ${company.name}`}
      description="A equipe da empresa vê este nome no menu."
      errors={error}
      submitLabel="Salvar nome"
      pending={form.save.isPending}
      onSubmit={(event) => {
        event.preventDefault()
        if (form.save.isPending) return
        const name = text(new FormData(event.currentTarget), 'name')
        const found = checkName(name)
        setError({ name: found })
        if (!found) form.save.mutate({ version: company.version, name })
      }}
    >
      <Field
        label="Nome da empresa"
        name="name"
        autoComplete="off"
        defaultValue={company.name}
        error={error.name}
      />
      {form.save.isError && <ErrorAlert>{errorMessage(form.save.error)}</ErrorAlert>}
    </FormDialog>
  )
}

export function CompanyStatusDialog({ company, onSaved }: RowProps) {
  const verb = company.active ? 'Desativar' : 'Ativar'
  const form = useUpdateCompany(company, ({ name, active }) =>
    onSaved(`Empresa ${name} ${active ? 'ativada' : 'desativada'}.`),
  )
  return (
    <FormDialog
      open={form.open}
      onOpenChange={form.changeOpen}
      trigger={
        <Button variant="ghost" aria-label={`${verb} ${company.name}`}>
          {verb}
        </Button>
      }
      title={`${verb} ${company.name}?`}
      description={
        company.active
          ? 'Todas as pessoas da empresa saem agora e não podem mais entrar, na web nem no app. Os dados são mantidos, e você pode ativá-la de novo.'
          : 'As pessoas da empresa poderão entrar de novo com as senhas que já tinham.'
      }
      submitLabel={verb}
      destructive={company.active}
      pending={form.save.isPending}
      onSubmit={(event) => {
        event.preventDefault()
        if (form.save.isPending) return
        form.save.mutate({ version: company.version, active: !company.active })
      }}
    >
      {form.save.isError && <ErrorAlert>{errorMessage(form.save.error)}</ErrorAlert>}
    </FormDialog>
  )
}

export function DeleteCompanyDialog({ company, onSaved }: RowProps) {
  const gone = useRef(false)
  const form = useDialogSave({
    send: ({ version }: { version: number }) =>
      request(
        api.DELETE('/companies/{companyId}', {
          params: { path: { companyId: company.id }, query: { version } },
        }),
      ).catch((error: unknown) => {
        // Already gone, for example when the answer to an earlier try was lost.
        if (!isGone(error)) throw error
      }),
    onSaved: () => {
      gone.current = true
      onSaved(`Empresa ${company.name} excluída.`)
    },
    refresh: useRefreshCompanies(),
  })
  return (
    <FormDialog
      open={form.open}
      onOpenChange={form.changeOpen}
      trigger={
        <Button variant="ghost" aria-label={`Excluir ${company.name}`}>
          Excluir
        </Button>
      }
      title={`Excluir ${company.name}?`}
      description="Exclui a empresa e os usuários dela, e não pode ser desfeito. Só funciona para empresas que ainda não foram usadas."
      submitLabel="Excluir empresa"
      destructive
      pending={form.save.isPending}
      onSubmit={(event) => {
        event.preventDefault()
        if (!form.save.isPending) form.save.mutate({ version: company.version })
      }}
      rowGone={gone}
    >
      {form.save.isError && <ErrorAlert>{errorMessage(form.save.error)}</ErrorAlert>}
    </FormDialog>
  )
}
