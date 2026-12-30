import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ShieldCheckIcon } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { api, request } from '@/api/client'
import { errorMessage, refusedFields } from '@/api/error-message'
import type { components } from '@/api/schema'
import { ErrorAlert } from '@/components/error-alert'
import { Field } from '@/components/field'
import { RadioOption } from '@/components/radio-option'
import { Button } from '@/components/ui/button'
import { connectionKey, providers, type Provider } from './providers'

type Schemas = components['schemas']
type Errors = Partial<Record<keyof Schemas['ErpConnectionInput'], string>>

type Props = {
  provider: Provider
  /** The connection in use, when it is of this same ERP. */
  current?: Schemas['ErpConnection']
  replacesAnother: boolean
  onConnected: () => void
  onCancel?: () => void
}

const isHttps = (address: string) => {
  try {
    return new URL(address).protocol === 'https:'
  } catch {
    return false
  }
}

export function ConnectForm({ provider, current, replacesAnother, onConnected, onCancel }: Props) {
  const queryClient = useQueryClient()
  const { name, address, company, site, withKey, needs } = providers[provider]
  const [useKey, setUseKey] = useState(false)
  const [errors, setErrors] = useState<Errors>({})
  const formRef = useRef<HTMLFormElement>(null)
  useEffect(() => {
    formRef.current?.querySelector<HTMLElement>('[aria-invalid=true]')?.focus()
  }, [errors])

  const connect = useMutation({
    mutationFn: (body: Schemas['ErpConnectionInput']) => request(api.PUT('/integrations/erp', { body })),
    // Do not keep the password longer than the request.
    gcTime: 0,
    onSuccess: async (connection) => {
      await queryClient.cancelQueries({ queryKey: connectionKey })
      queryClient.setQueryData(connectionKey, connection)
      void queryClient.invalidateQueries({ queryKey: ['erp'] })
      onConnected()
    },
    onError: (error) => setErrors(refusedFields(error)),
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (connect.isPending) return
    connect.reset()
    const data = new FormData(event.currentTarget)
    const text = (field: string) => String(data.get(field) ?? '').trim()
    const body: Schemas['ErpConnectionInput'] = {
      provider,
      baseUrl: text('baseUrl'),
      ...(company && { company: text('company') }),
      site: text('site'),
      ...(useKey
        ? { apiKey: text('apiKey') }
        : { username: text('username'), password: String(data.get('password')) }),
    }
    const required = 'Preencha este campo.'
    const found: Errors = {
      ...(!isHttps(body.baseUrl) && { baseUrl: 'Informe um endereço que comece com https://.' }),
      ...(company && !body.company && { company: required }),
      ...(!site.optional && !body.site && { site: required }),
      ...(useKey
        ? !body.apiKey && { apiKey: required }
        : { ...(!body.username && { username: required }), ...(!body.password && { password: required }) }),
    }
    setErrors(found)
    if (Object.keys(found).length === 0) connect.mutate(body)
  }

  return (
    <form ref={formRef} noValidate onSubmit={submit} aria-label={`Conexão com o ${name}`} className="grid gap-5">
      <Field
        label="Endereço da API"
        name="baseUrl"
        type="url"
        autoComplete="off"
        spellCheck={false}
        maxLength={500}
        placeholder={address.placeholder}
        defaultValue={current?.baseUrl ?? ''}
        hint={`${address.hint} Precisa começar com https:// e abrir pela internet.`}
        error={errors.baseUrl}
      />
      <div className="grid items-start gap-5 sm:grid-cols-2">
        {company && (
          <Field
            label={company.label}
            name="company"
            autoComplete="off"
            spellCheck={false}
            maxLength={100}
            defaultValue={current?.company ?? ''}
            hint={company.hint}
            error={errors.company}
          />
        )}
        <Field
          label={site.label}
          name="site"
          autoComplete="off"
          spellCheck={false}
          maxLength={100}
          defaultValue={current?.site ?? ''}
          hint={site.hint}
          error={errors.site}
        />
      </div>
      {withKey && (
        <fieldset>
          <legend className="mb-1 font-medium">Forma de acesso</legend>
          <RadioOption
            name="access"
            checked={!useKey}
            onChange={() => setUseKey(false)}
            label="Usuário e senha"
            hint="Um usuário de comunicação do S/4HANA."
          />
          <RadioOption
            name="access"
            checked={useKey}
            onChange={() => setUseKey(true)}
            label="Chave de API"
            hint="Para quem publica as APIs pelo SAP API Management."
          />
        </fieldset>
      )}
      {useKey ? (
        <Field
          label="Chave de API"
          name="apiKey"
          type="password"
          autoComplete="off"
          maxLength={4000}
          error={errors.apiKey}
        />
      ) : (
        <div className="grid items-start gap-5 sm:grid-cols-2">
          <Field
            label="Usuário do ERP"
            name="username"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={200}
            error={errors.username}
          />
          <Field
            label="Senha do ERP"
            name="password"
            type="password"
            autoComplete="new-password"
            maxLength={1000}
            error={errors.password}
          />
        </div>
      )}
      <p className="text-muted-foreground flex items-start gap-2 text-sm">
        <ShieldCheckIcon aria-hidden className="text-success mt-0.5 size-4 shrink-0" />
        <span>
          {needs} O Overstock só lê os dados e guarda o acesso criptografado. Use um usuário criado só para isso.
        </span>
      </p>
      {replacesAnother && (
        <p className="notice">
          Os produtos com o mesmo SKU continuam nos lugares em que estão. Os outros ficam inativos, e os pedidos em
          aberto da origem atual são cancelados.
        </p>
      )}
      {connect.isError && <ErrorAlert>{errorMessage(connect.error)}</ErrorAlert>}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" aria-disabled={connect.isPending}>
          {connect.isPending ? 'Testando a conexão…' : 'Testar e conectar'}
        </Button>
        {onCancel && (
          <Button variant="outline" onClick={() => !connect.isPending && onCancel()}>
            Cancelar
          </Button>
        )}
      </div>
    </form>
  )
}
