import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { expect, test } from 'vitest'
import type { components } from '@/api/schema'
import { at, connection, problem, server } from '@/test/api-mock'
import { renderApp } from '@/test/render-app'

type Connection = components['schemas']['ErpConnection']
type Input = components['schemas']['ErpConnectionInput']

const none: Connection = { ...connection, state: 'not_connected', provider: null, lastSuccessfulSyncAt: null }
const protheus: Connection = {
  ...connection,
  provider: 'protheus',
  baseUrl: 'https://erp.example.com/rest',
  company: '01,0101',
  site: '01',
}
const serve = (value: Connection) =>
  server.use(http.get(at('/integrations/erp'), () => HttpResponse.json(value)))

/** Answers as the server does, or with the given problem. */
function recordConnections(refusal?: () => Response) {
  const sent: Input[] = []
  server.use(
    http.put(at('/integrations/erp'), async ({ request }) => {
      const body = (await request.json()) as Input
      sent.push(body)
      if (refusal) return refusal()
      const saved = { ...protheus, provider: body.provider, baseUrl: body.baseUrl }
      serve(saved)
      return HttpResponse.json(saved)
    }),
  )
  return sent
}

async function open(value: Connection) {
  serve(value)
  const { user } = renderApp('/configuracoes')
  const section = await screen.findByRole('region', { name: 'Conexão com o ERP' })
  await waitFor(() => expect(section).not.toHaveTextContent('Carregando'))
  return {
    user,
    section,
    choose: async (name: RegExp) => {
      await user.click(within(section).getByRole('button', { name: /Escolha o seu ERP|SAP|Protheus|Oracle|Lexos/ }))
      await user.click(await screen.findByRole('menuitemradio', { name }))
    },
  }
}

test('connects Protheus and forgets the password', async () => {
  const sent = recordConnections()
  const { user, section, choose } = await open(none)
  expect(section).toHaveTextContent('Sem conexão')
  await choose(/Protheus/)
  const submit = screen.getByRole('button', { name: 'Testar e conectar' })
  await user.click(submit)
  expect(sent).toHaveLength(0)
  const address = screen.getByLabelText('Endereço da API')
  expect(address).toHaveFocus()
  expect(address).toHaveAccessibleDescription(/comece com https/)

  await user.type(address, 'https://erp.example.com/rest')
  await user.type(screen.getByLabelText('Empresa e filial'), '01,0101')
  await user.type(screen.getByLabelText('Armazém'), '01')
  await user.type(screen.getByLabelText('Usuário do ERP'), 'overstock')
  await user.type(screen.getByLabelText('Senha do ERP'), ' secret ')
  await user.click(submit)
  expect(await screen.findByText(/TOTVS Protheus conectado/)).toBeInTheDocument()
  expect(sent).toEqual([
    {
      provider: 'protheus',
      baseUrl: 'https://erp.example.com/rest',
      company: '01,0101',
      site: '01',
      username: 'overstock',
      password: ' secret ',
    },
  ])

  await user.click(screen.getByRole('button', { name: 'Alterar conexão' }))
  expect(screen.getByLabelText('Endereço da API')).toHaveValue('https://erp.example.com/rest')
  expect(screen.getByLabelText('Senha do ERP')).toHaveValue('')
})

test('S/4HANA accepts a key instead of a user', async () => {
  const sent = recordConnections()
  const { user, choose } = await open(none)
  await choose(/S\/4HANA/)
  await user.type(screen.getByLabelText('Endereço da API'), 'https://my1-api.s4hana.cloud.sap')
  await user.type(screen.getByLabelText('Centro'), '1010')
  await user.click(screen.getByRole('radio', { name: /Chave de API/ }))
  expect(screen.queryByLabelText('Senha do ERP')).not.toBeInTheDocument()
  await user.type(screen.getByLabelText('Chave de API', { selector: 'input[name=apiKey]' }), 'key')
  await user.click(screen.getByRole('button', { name: 'Testar e conectar' }))
  await waitFor(() =>
    expect(sent).toEqual([
      { provider: 'sap_s4hana', baseUrl: 'https://my1-api.s4hana.cloud.sap', site: '1010', apiKey: 'key' },
    ]),
  )
})

test.each([
  ['erp_refused', /recusou o acesso, e nada foi salvo/],
  ['erp_unreachable', /não respondeu, e nada foi salvo/],
  ['erp_unexpected_answer', /não como a API deste ERP/],
  ['erp_no_data', /não há produtos ou saldos/],
])('explains %s and keeps what was typed', async (code, text) => {
  recordConnections(() => problem(422, code))
  const { user } = await open(protheus)
  await user.click(screen.getByRole('button', { name: 'Alterar conexão' }))
  await user.type(screen.getByLabelText('Usuário do ERP'), 'overstock')
  await user.type(screen.getByLabelText('Senha do ERP'), 'secret')
  await user.click(screen.getByRole('button', { name: 'Testar e conectar' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(text)
  expect(screen.getByLabelText('Senha do ERP')).toHaveValue('secret')
})

test('says what happens to the data of another ERP', async () => {
  const { user, choose } = await open(protheus)
  await user.click(screen.getByRole('button', { name: 'Alterar conexão' }))
  expect(screen.queryByText(/pedidos em aberto da origem atual/)).not.toBeInTheDocument()
  await choose(/Oracle/)
  expect(screen.getByText(/pedidos em aberto da origem atual/)).toBeInTheDocument()
})

test('Lexos Hub is not ready to connect', async () => {
  const { choose } = await open(none)
  await choose(/Lexos Hub/)
  expect(screen.getByText(/ainda não pode ser conectado/)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Testar e conectar' })).not.toBeInTheDocument()
})

test('asks the superadmin for another ERP', async () => {
  const sent: unknown[] = []
  server.use(
    http.post(at('/support-messages'), async ({ request }) => {
      sent.push(await request.json())
      return HttpResponse.json({}, { status: 201 })
    }),
  )
  const { user, section } = await open(none)
  await user.click(within(section).getByRole('button', { name: /Escolha o seu ERP/ }))
  await user.click(await screen.findByRole('menuitem', { name: 'Adicionar outro ERP' }))
  const dialog = await screen.findByRole('dialog', { name: 'Adicionar outro ERP' })
  const submit = within(dialog).getByRole('button', { name: 'Enviar pedido' })
  await user.click(submit)
  expect(within(dialog).getByLabelText('Nome do ERP')).toHaveAccessibleDescription('Informe o nome do ERP.')
  await user.type(within(dialog).getByLabelText('Nome do ERP'), 'Sankhya')
  await user.type(within(dialog).getByLabelText(/Documentação/), 'https://example.com/api')
  await user.click(submit)
  expect(await screen.findByText(/Pedido do Sankhya enviado/)).toBeInTheDocument()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(sent).toEqual([{ body: 'Pedido de novo ERP: Sankhya\nDocumentação da API: https://example.com/api' }])
})

test('shows the webhook address once', async () => {
  server.use(http.put(at('/integrations/erp/webhook'), () => HttpResponse.json({ secret: 'ABC' })))
  const { user } = await open(protheus)
  await user.click(screen.getByRole('button', { name: 'Gerar endereço' }))
  expect(await screen.findByLabelText('Endereço do webhook')).toHaveValue(
    `${window.location.origin}/api/v1/webhooks/erp/ABC`,
  )
  await user.click(screen.getByRole('button', { name: 'Copiar' }))
  expect(await screen.findByRole('button', { name: 'Copiado' })).toBeInTheDocument()
})

test('disconnects after asking', async () => {
  let deleted = 0
  server.use(
    http.delete(at('/integrations/erp'), () => {
      deleted++
      serve(none)
      return new HttpResponse(null, { status: 204 })
    }),
  )
  const { user, section } = await open({ ...protheus, state: 'action_required' })
  expect(section).toHaveTextContent('Refaça a conexão')
  await user.click(screen.getByRole('button', { name: 'Desconectar' }))
  const dialog = await screen.findByRole('dialog', { name: 'Desconectar o TOTVS Protheus?' })
  expect(deleted).toBe(0)
  await user.click(within(dialog).getByRole('button', { name: 'Desconectar' }))
  expect(await screen.findByText('ERP desconectado.')).toBeInTheDocument()
  expect(section).toHaveTextContent('Sem conexão')
})
