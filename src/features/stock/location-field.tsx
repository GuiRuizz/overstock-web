import { useId, type ComponentProps } from 'react'
import { Field } from '@/components/field'
import { useLayout } from '@/features/layout/layout'

/** Every location of the layout, and how to find one by the code that was typed. */
export function useLocations() {
  const layout = useLayout()
  const all = layout.data?.columns.flatMap((column) => column.levels)
  return {
    all,
    find: (code: string) => all?.find((location) => location.code === code.trim().toUpperCase()),
    /** Why the typed code cannot be used, when `find` gives nothing. */
    explain(code: string) {
      if (!code.trim()) return 'Informe a localização.'
      if (all) return 'Não existe localização com este código.'
      if (layout.isError) void layout.refetch()
      return 'A lista de localizações ainda não carregou. Tente novamente.'
    },
  }
}

export function LocationField(props: ComponentProps<typeof Field>) {
  const listId = useId()
  const { all } = useLocations()
  return (
    <div>
      <Field
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        list={listId}
        {...props}
      />
      <datalist id={listId}>
        {all?.map((location) => <option key={location.id} value={location.code} />)}
      </datalist>
    </div>
  )
}
