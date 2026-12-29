import type { components } from '@/api/schema'

type Schemas = components['schemas']
export type User = Schemas['User']
export type UserValues = Schemas['UserCreate']
export type FieldErrors = Partial<Record<keyof UserValues, string>>

export const roleLabels: Record<string, string> = { admin: 'Administrador', staff: 'Estoque' }

export function readValues(form: HTMLFormElement, user?: User): UserValues {
  const data = new FormData(form)
  return {
    username: user?.username ?? String(data.get('username')).trim(),
    displayName: String(data.get('displayName')).trim(),
    role: data.get('role') as Schemas['Role'],
    password: String(data.get('password')),
  }
}

/** The limits are those of UserCreate and UserUpdate in the contract, which count characters. */
export function validate(values: UserValues, user?: User): FieldErrors {
  const errors: FieldErrors = {}
  const nameLength = [...values.displayName].length
  const passwordLength = [...values.password].length
  if (nameLength < 1) errors.displayName = 'Informe o nome.'
  else if (nameLength > 100) errors.displayName = 'Use no máximo 100 caracteres.'
  if (!user && !/^[a-z0-9._-]{3,60}$/.test(values.username)) {
    errors.username =
      'Use de 3 a 60 caracteres: letras minúsculas sem acento, números, ponto, hífen ou sublinhado.'
  }
  if (!(user && passwordLength === 0) && (passwordLength < 10 || passwordLength > 200)) {
    errors.password = 'Use de 10 a 200 caracteres.'
  }
  return errors
}

/**
 * Only what changed, because sending the role or the password ends the user's sessions.
 * The role is empty when the user has one that this version does not know: it is then kept.
 */
export function changes(values: UserValues, user: User): Omit<Schemas['UserUpdate'], 'version'> {
  return {
    ...(values.displayName !== user.displayName && { displayName: values.displayName }),
    ...(values.role && values.role !== user.role && { role: values.role }),
    ...(values.password && { password: values.password }),
  }
}
