import { ApiError } from './client'

const byCode: Record<string, string> = {
  validation_failed: 'Confira os dados informados.',
  username_taken: 'Este nome de usuário já está em uso. Escolha outro.',
  last_admin:
    'Este é o único administrador ativo. Antes, torne outra pessoa administradora ou ative outra conta de administrador.',
  version_conflict:
    'Este usuário foi alterado depois que você abriu esta janela. Feche e abra de novo para ver os dados atuais.',
  idempotency_key_reused:
    'Não foi possível confirmar este envio. Confira a lista antes de tentar novamente.',
}

const byStatus: Record<number, string> = {
  403: 'Sua conta não tem permissão para fazer isso.',
  404: 'Este registro não existe mais. Atualize a página.',
}

export function errorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) {
    return 'Não foi possível falar com o servidor. Verifique a conexão e tente novamente.'
  }
  if (error.status === 429) {
    const wait =
      error.retryAfter > 0 ? `Aguarde ${formatWait(error.retryAfter)}` : 'Aguarde um pouco'
    return `Muitas tentativas seguidas. ${wait} e tente novamente.`
  }
  const known = byCode[error.problem?.code ?? ''] ?? byStatus[error.status]
  if (known) return known
  const id = error.problem?.requestId
  return `O servidor não concluiu a operação. Tente novamente.${id ? ` Se continuar, informe o código ${id} ao suporte.` : ''}`
}

function formatWait(seconds: number) {
  const [value, unit] = seconds < 60 ? [seconds, 'segundo'] : [Math.ceil(seconds / 60), 'minuto']
  return `${value} ${unit}${value === 1 ? '' : 's'}`
}
