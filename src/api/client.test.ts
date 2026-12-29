import { expect, test } from 'vitest'
import { api } from './client'

test('calls the API on the same origin as the page', async () => {
  let url = ''
  await api.GET('/meta', {
    fetch: async (request) => {
      url = request.url
      return Response.json({ contractVersion: '1.0.0', minimumAppVersion: '1.0.0' })
    },
  })
  expect(url).toBe(`${window.location.origin}/api/v1/meta`)
})
