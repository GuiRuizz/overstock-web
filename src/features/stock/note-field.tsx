import { Field } from '@/components/field'

type Props = { value: string; onChange: (value: string) => void; error?: string }

export function NoteField({ value, onChange, error }: Props) {
  return (
    <Field
      label="Observação (opcional)"
      autoComplete="off"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      hint="Até 300 caracteres. Fica no histórico."
      error={error}
    />
  )
}
