import { screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { beforeEach, expect, test, vi } from 'vitest'
import type { components } from '@/api/schema'
import { admin, at, me, problem, server } from '@/test/api-mock'
import { renderApp } from '@/test/render-app'

// jsdom cannot read images.
vi.mock('@/lib/photo', async (original) => ({
  ...(await original<typeof import('@/lib/photo')>()),
  toJpeg: async (file: File) => {
    if (file.type !== 'image/png') throw new Error('unreadable')
    return `data:image/jpeg;base64,${btoa(file.name)}`
  },
}))

type User = components['schemas']['CurrentUser']
const withPhoto = (user: User): User => ({ ...user, warehouse: { ...user.warehouse, photoId: 'p1' } })
const png = (name: string) => new File(['x'], name, { type: 'image/png' })
const fileInput = () => screen.getByTestId('photo-file')

const sent: unknown[] = []
beforeEach(() => {
  sent.length = 0
  server.use(
    http.put(at('/company/photo'), async ({ request }) => {
      sent.push(await request.json())
      server.use(me(withPhoto(admin)))
      return new HttpResponse(null, { status: 204 })
    }),
    http.delete(at('/company/photo'), () => {
      sent.push('removed')
      server.use(me(admin))
      return new HttpResponse(null, { status: 204 })
    }),
  )
})

test('an administrator sets and removes the photo of the company', async () => {
  const { user } = renderApp()
  const button = await screen.findByRole('button', { name: 'Foto da empresa' })
  expect(button.querySelector('img')).toBeNull()
  await user.click(button)
  await user.click(screen.getByRole('button', { name: 'Salvar foto' }))
  expect(screen.getByRole('alert')).toHaveTextContent('Escolha uma foto antes de salvar.')
  await user.upload(fileInput(), png('logo'))
  await screen.findByRole('button', { name: 'Remover foto' })
  expect(screen.queryByRole('alert')).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Salvar foto' }))
  await waitFor(() => expect(button.querySelector('img')).toHaveAttribute('src', '/api/v1/photos/p1'))
  expect(screen.queryByRole('dialog')).toBeNull()

  await user.click(button)
  await user.click(screen.getByRole('button', { name: 'Remover foto' }))
  await user.click(screen.getByRole('button', { name: 'Salvar foto' }))
  await waitFor(() => expect(button.querySelector('img')).toBeNull())
  expect(sent).toEqual([{ photo: btoa('logo') }, 'removed'])
})

test('explains a file that is no image, and a storage that is down', async () => {
  server.use(http.put(at('/company/photo'), () => problem(503, 'photos_unavailable')))
  const { user } = renderApp()
  await user.click(await screen.findByRole('button', { name: 'Foto da empresa' }))
  await user.upload(fileInput(), new File(['x'], 'x.heic', { type: 'image/heic' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(/Não foi possível abrir este arquivo/)
  await user.upload(fileInput(), png('logo'))
  await user.click(screen.getByRole('button', { name: 'Salvar foto' }))
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/serviço de fotos não respondeu/))
})

test('stock staff see the photo but cannot change it', async () => {
  server.use(me(withPhoto({ ...admin, role: 'staff' })))
  renderApp('/contagens')
  const photo = await screen.findByRole('img', { name: 'Foto da empresa mock-warehouse' })
  expect(photo.querySelector('img')).toHaveAttribute('src', '/api/v1/photos/p1')
  expect(screen.queryByRole('button', { name: 'Foto da empresa' })).toBeNull()
})

test('sends a photo to support without any text, and shows it', async () => {
  const items: components['schemas']['SupportMessage'][] = []
  server.use(
    http.get(at('/support-messages'), () => HttpResponse.json({ items, nextCursor: null })),
    http.post(at('/support-messages'), async ({ request }) => {
      sent.push(await request.json())
      items.push({ id: 'm1', body: '', authorName: 'Ana Souza', fromSupport: false, sentAt: '2027-01-10T12:00:00Z', photoId: 'p2' })
      return HttpResponse.json(items[0], { status: 201 })
    }),
  )
  const { user } = renderApp('/suporte')
  await screen.findByRole('log')
  await user.upload(fileInput(), png('erro'))
  expect(await screen.findByAltText('Foto que será enviada')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Enviar mensagem' }))
  const image = await within(screen.getByRole('log')).findByAltText('Foto enviada por Ana Souza')
  expect(image).toHaveAttribute('src', '/api/v1/photos/p2')
  expect(sent).toEqual([{ body: '', photo: btoa('erro') }])
  await waitFor(() => expect(screen.queryByAltText('Foto que será enviada')).toBeNull())
})
