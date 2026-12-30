import { ImagePlusIcon } from 'lucide-react'
import { useRef } from 'react'
import { Button } from '@/components/ui/button'
import { toJpeg } from '@/lib/photo'

type Props = {
  label: string
  /** The longest side of the photo that is sent, in pixels. */
  side: number
  square?: boolean
  onPhoto: (dataUrl: string) => void
  onError: (message: string) => void
}

export function PhotoButton({ label, side, square, onPhoto, onError }: Props) {
  const input = useRef<HTMLInputElement>(null)
  async function choose(file: File) {
    try {
      onPhoto(await toJpeg(file, side, square))
    } catch {
      onError('Não foi possível abrir este arquivo. Escolha uma imagem JPG, PNG ou WebP.')
    }
  }
  return (
    <>
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        data-testid="photo-file"
        onChange={(event) => {
          const file = event.target.files?.[0]
          // So choosing the same file again also counts as a change.
          event.target.value = ''
          if (file) void choose(file)
        }}
      />
      <Button variant="outline" onClick={() => input.current?.click()}>
        <ImagePlusIcon aria-hidden />
        {label}
      </Button>
    </>
  )
}
