import { ApiError } from './client'

const byCode: Record<string, string> = {
  validation_failed: 'Confira os dados informados.',
  not_found: 'Este registro não existe mais. Atualize a página.',
  username_taken: 'Este nome de usuário já está em uso. Escolha outro.',
  company_name_taken: 'Já existe uma empresa com este nome. Escolha outro.',
  company_in_use:
    'Esta empresa já tem estantes, contagens, movimentações ou mensagens, por isso não pode ser excluída. Desative a empresa: ninguém dela poderá entrar, e os dados são mantidos.',
  company_inactive:
    'O acesso da sua empresa está desativado. Fale com o responsável pelo Overstock.',
  feature_disabled:
    'Este recurso está desligado para a sua empresa na web. Fale com o responsável pelo Overstock.',
  last_admin:
    'Este é o único administrador ativo. Antes, torne outra pessoa administradora ou ative outra conta de administrador.',
  version_conflict:
    'Estes dados foram alterados depois que você abriu esta janela. Feche e abra de novo para ver os dados atuais.',
  column_code_taken: 'Já existe uma coluna com este código. Escolha outro.',
  room_name_taken: 'Já existe uma sala com este nome. Escolha outro.',
  room_not_empty:
    'Ainda há estantes nesta sala. Remova as estantes ou mude cada uma de sala em “Editar”.',
  last_room: 'O armazém precisa ter pelo menos uma sala.',
  room_removed: 'Esta sala foi removida. Escolha outra.',
  location_not_empty:
    'Há produtos guardados no que você quer remover. Leve-os para outro lugar e tente novamente.',
  location_in_use:
    'Um pedido ainda não concluído usa este lugar. Espere a conclusão do pedido e tente novamente.',
  full_count_required:
    'O modo não mudou. Antes, conclua uma contagem completa com quantidades: ela precisa passar por todas as localizações e informar a quantidade de cada produto. Depois, você tem 24 horas para mudar para o modo fixo.',
  orders_being_picked:
    'O modo não mudou, porque há pedidos em separação. Espere que sejam concluídos ou liberados e tente novamente.',
  count_in_progress:
    'O modo não mudou, porque há uma contagem em andamento. Conclua ou cancele a contagem e tente novamente.',
  mode_not_volatile:
    'A contagem é só para o estoque volátil, e o armazém está no modo fixo. Atualize a página.',
  count_closed:
    'Esta contagem já foi concluída ou cancelada. Feche esta janela para ver a situação atual.',
  count_incomplete:
    'A contagem não foi concluída, porque ainda faltam localizações ou produtos. Confira o que falta antes de concluir.',
  quantity_required: 'Informe a quantidade. Neste lugar o estoque é fixo.',
  location_removed: 'Esta localização foi removida da planta. Escolha outra.',
  insufficient_stock:
    'Não há essa quantidade registrada no lugar de origem. Confira as caixas de cada tamanho e as unidades avulsas.',
  stock_reserved:
    'Há unidades reservadas para pedidos. Mova uma quantidade menor ou espere a conclusão dos pedidos.',
  order_not_open: 'Este pedido já foi separado ou cancelado.',
  order_being_picked: 'Outra pessoa já está separando este pedido.',
  picker_busy: 'Você já está separando outro pedido. Conclua ou libere esse pedido antes.',
  session_expired:
    'A separação foi encerrada, porque o pedido foi liberado ou ficou 2 horas sem ações. Comece de novo: o que já foi separado continua registrado.',
  not_session_owner: 'Outra pessoa está separando este pedido agora.',
  order_cancelled: 'O pedido foi cancelado no ERP.',
  order_completed: 'A separação deste pedido já foi concluída.',
  units_exceed_line: 'O pedido não precisa de tantas unidades. Confira quanto ainda falta.',
  units_exceed_return: 'Não há tantas unidades a devolver. Confira a quantidade atual.',
  pick_already_undone: 'Esta retirada já foi desfeita ou devolvida.',
  not_recorded_here: 'O produto já não está registrado neste lugar. Confira o lugar atual na lista.',
  not_reserved_here:
    'O pedido não tem mais essas unidades reservadas neste lugar. Confira a lista, que foi atualizada.',
  tasks_open:
    'Ainda há unidades reservadas para pegar. Confirme “Peguei” ou “Não encontrei” em cada lugar.',
  units_missing: 'Ainda faltam unidades neste pedido. Feche esta janela e confira a lista.',
  returns_pending: 'Antes de concluir, devolva ao estoque as unidades separadas a mais.',
  photos_unavailable:
    'O serviço de fotos não respondeu. Tente de novo daqui a pouco. O resto do sistema funciona normalmente.',
  request_too_large: 'A foto é grande demais. Escolha outra.',
  not_connected: 'Nenhuma conta do ERP está conectada.',
  erp_unreachable:
    'O ERP não respondeu, e nada foi salvo. Confira o endereço e a porta, e se ele abre pela internet com um certificado HTTPS válido.',
  erp_refused:
    'O ERP recusou o acesso, e nada foi salvo. Confira o usuário, a senha ou a chave, e as permissões.',
  erp_unexpected_answer:
    'O endereço respondeu, mas não como a API deste ERP. Nada foi salvo. Confira o endereço e os dados da empresa.',
  erp_no_data:
    'O acesso funciona, mas não há produtos ou saldos para mostrar. Nada foi salvo. Confira a empresa e o local de estoque informados.',
  erp_connections_unavailable:
    'Este servidor ainda não está preparado para guardar o acesso ao ERP. Fale com o responsável pelo Overstock.',
  idempotency_key_reused:
    'Não foi possível confirmar este envio. Confira a lista antes de tentar novamente.',
}

const byStatus: Record<number, string> = {
  403: 'Sua conta não tem permissão para fazer isso.',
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

/** A message for each form field that the server named in a validation error. */
export function refusedFields(error: unknown): Record<string, string> {
  const errors = (error instanceof ApiError && error.problem?.errors) || []
  return Object.fromEntries(errors.map(({ field }) => [field, 'O servidor não aceitou este valor.']))
}

function formatWait(seconds: number) {
  const [value, unit] = seconds < 60 ? [seconds, 'segundo'] : [Math.ceil(seconds / 60), 'minuto']
  return `${value} ${unit}${value === 1 ? '' : 's'}`
}
