import type { components } from '@/api/schema'

export type Provider = components['schemas']['ErpProvider']
type Text = { label: string; hint: string; optional?: boolean }

/** What each ERP calls the settings of the contract. */
export const providers: Record<
  Provider,
  {
    name: string
    description: string
    address: { hint: string; placeholder: string }
    company?: Text
    site: Text
    withKey?: boolean
    needs: string
  }
> = {
  sap_business_one: {
    name: 'SAP Business One',
    description: 'Pequenas e médias empresas',
    address: { hint: 'Endereço da Service Layer, com a porta.', placeholder: 'https://sap.suaempresa.com.br:50000' },
    company: { label: 'Banco da empresa', hint: 'O nome do banco de dados (CompanyDB), como SBO_EMPRESA.' },
    site: { label: 'Depósito (opcional)', hint: 'O código do depósito no SAP, como 01. Vazio soma todos.', optional: true },
    needs: 'O usuário precisa poder ler itens e pedidos de venda pela Service Layer.',
  },
  sap_s4hana: {
    name: 'SAP S/4HANA',
    description: 'Grandes empresas',
    address: { hint: 'Endereço das APIs, sem o trecho /sap/opu.', placeholder: 'https://my000000-api.s4hana.cloud.sap' },
    site: { label: 'Centro', hint: 'O código do centro (plant) deste armazém, como 1010.' },
    withKey: true,
    needs: 'O acesso precisa incluir as APIs de produto, estoque de material e ordem de venda.',
  },
  protheus: {
    name: 'TOTVS Protheus',
    description: 'REST do Protheus',
    address: { hint: 'Endereço do REST do Protheus, com a porta e o caminho.', placeholder: 'https://protheus.suaempresa.com.br:8443/rest' },
    company: { label: 'Empresa e filial', hint: 'Os códigos separados por vírgula, como 01,0101.' },
    site: { label: 'Armazém', hint: 'O código do armazém (local) no Protheus, como 01.' },
    needs: 'O REST precisa estar com SECURITY=1, e o usuário precisa poder ler as tabelas SB1, SB2 e SC9.',
  },
  oracle_fusion: {
    name: 'Oracle Fusion Cloud ERP',
    description: 'Oracle Cloud SCM',
    address: { hint: 'O endereço que você usa para entrar no Oracle, só até .com.', placeholder: 'https://empresa.fa.ocs.oraclecloud.com' },
    site: { label: 'Organização de estoque', hint: 'O código da organização deste armazém, como M1.' },
    needs: 'O usuário precisa poder consultar itens, saldos de estoque e pedidos de venda pela API REST.',
  },
}

const names: Partial<Record<string, string>> = {
  ...Object.fromEntries(Object.entries(providers).map(([id, { name }]) => [id, name])),
  lexos_hub: 'Lexos Hub',
}

/** Any other, such as one added later, is just "ERP". */
export const providerName = (provider: string) => names[provider] ?? 'ERP'

export const connectionKey = ['erp', 'connection']
