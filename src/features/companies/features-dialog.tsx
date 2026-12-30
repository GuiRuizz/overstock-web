import { useState } from 'react'
import { errorMessage } from '@/api/error-message'
import { ErrorAlert } from '@/components/error-alert'
import { FormDialog } from '@/components/form-dialog'
import { Button } from '@/components/ui/button'
import type { Feature } from '@/features/session/features'
import type { Company } from './companies'
import { useUpdateCompany } from './use-update-company'

const platforms = [
  ['web', 'Web'],
  ['app', 'App'],
] as const
type Platform = (typeof platforms)[number][0]

const features: { id: Feature; label: string; hint: string; on: Platform[] }[] = [
  { id: 'orders', label: 'Pedidos', hint: 'Ver e separar pedidos', on: ['web', 'app'] },
  { id: 'counts', label: 'Contagens', hint: 'Fazer o inventário', on: ['web', 'app'] },
  { id: 'moves', label: 'Movimentação', hint: 'Mudar produtos de lugar', on: ['web'] },
  { id: 'history', label: 'Histórico', hint: 'Ver tudo o que mudou no estoque', on: ['web'] },
  { id: 'barcode', label: 'Código de barras', hint: 'Ler com a câmera do celular', on: ['app'] },
]
const total = features.flatMap(({ on }) => on).length

type Props = { company: Company; onSaved: (message: string) => void }

export function CompanyFeaturesDialog({ company, onSaved }: Props) {
  // Null until something changes, so an open dialog starts from the current data.
  const [edited, setEdited] = useState<Company['features'] | null>(null)
  const form = useUpdateCompany(company, ({ name }) => onSaved(`Recursos de ${name} salvos.`))
  const chosen = edited ?? company.features
  const count = features.flatMap(({ id, on }) =>
    on.filter((platform) => company.features[platform].includes(id)),
  ).length

  const toggle = (platform: Platform, id: Feature) =>
    setEdited({
      ...chosen,
      [platform]: chosen[platform].includes(id)
        ? chosen[platform].filter((other) => other !== id)
        : [...chosen[platform], id],
    })

  return (
    <FormDialog
      open={form.open}
      onOpenChange={(open) => form.changeOpen(open) && setEdited(null)}
      trigger={
        <Button variant="ghost" className="-ml-4" aria-label={`Recursos de ${company.name}`}>
          {count === total ? 'Todos ligados' : `${count} de ${total} ligados`}
        </Button>
      }
      title={`Recursos de ${company.name}`}
      description="O que estiver desligado some para todos da empresa naquela plataforma. Os dados são mantidos."
      submitLabel="Salvar recursos"
      pending={form.save.isPending}
      onSubmit={(event) => {
        event.preventDefault()
        if (!form.save.isPending) form.save.mutate({ version: company.version, features: chosen })
      }}
    >
      <table className="w-full text-left">
        <caption className="sr-only">Recursos ligados em cada plataforma</caption>
        <thead className="text-muted-foreground border-b">
          <tr className="*:py-2 *:font-medium">
            <th scope="col">Recurso</th>
            {platforms.map(([platform, label]) => (
              <th key={platform} scope="col" className="w-16 text-center">
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y">
          {features.map(({ id, label, hint, on }) => (
            <tr key={id}>
              <th scope="row" className="py-2 font-medium">
                {label}
                <span className="text-muted-foreground block text-sm font-normal">{hint}</span>
              </th>
              {platforms.map(([platform, name]) => (
                <td key={platform} className="text-center">
                  {on.includes(platform) ? (
                    <label className="inline-grid size-11 cursor-pointer place-items-center">
                      <input
                        type="checkbox"
                        aria-label={`${label} ${platform === 'web' ? 'na' : 'no'} ${name}`}
                        className="accent-primary size-5"
                        checked={chosen[platform].includes(id)}
                        onChange={() => toggle(platform, id)}
                      />
                    </label>
                  ) : (
                    <span className="text-muted-foreground">
                      <span aria-hidden>–</span>
                      <span className="sr-only">Não existe nesta plataforma</span>
                    </span>
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {form.save.isError && <ErrorAlert>{errorMessage(form.save.error)}</ErrorAlert>}
    </FormDialog>
  )
}
