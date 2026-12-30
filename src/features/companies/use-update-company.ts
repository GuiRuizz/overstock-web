import { api, request } from '@/api/client'
import type { components } from '@/api/schema'
import { useDialogSave } from '@/api/use-dialog-save'
import { useRefreshCompanies, type Company } from './companies'

export const useUpdateCompany = (company: Company, onSaved: (saved: Company) => void) =>
  useDialogSave({
    send: (body: components['schemas']['CompanyUpdate']) =>
      request(
        api.PATCH('/companies/{companyId}', { params: { path: { companyId: company.id } }, body }),
      ),
    onSaved,
    refresh: useRefreshCompanies(),
  })
