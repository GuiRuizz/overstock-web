export const photoUrl = (id: string) => `/api/v1/photos/${id}`

/** What the API takes: the Base64 part of a data URL. */
export const base64Of = (dataUrl: string) => dataUrl.slice(dataUrl.indexOf(',') + 1)

/**
 * Turns an image into a JPEG of at most `side` pixels, as a data URL. This also drops what a phone
 * writes into the file, such as where the photo was taken. Throws if the browser cannot read it.
 */
export async function toJpeg(file: Blob, side: number, square = false): Promise<string> {
  const image = await createImageBitmap(file)
  const width = square ? Math.min(image.width, image.height) : image.width
  const height = square ? width : image.height
  const scale = Math.min(1, side / Math.max(width, height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width * scale))
  canvas.height = Math.max(1, Math.round(height * scale))
  const context = canvas.getContext('2d')!
  // A JPEG has no transparency, which would become black.
  context.fillStyle = '#fff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  const [left, top] = [(image.width - width) / 2, (image.height - height) / 2]
  context.drawImage(image, left, top, width, height, 0, 0, canvas.width, canvas.height)
  image.close()
  return canvas.toDataURL('image/jpeg', 0.85)
}
