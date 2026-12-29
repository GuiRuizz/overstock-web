/** Works on the digits, not on decimal numbers, so no value is ever rounded. */
export function formatMetres(mm: number): string {
  const size = Math.abs(mm)
  const decimals = String(size % 1000).padStart(3, '0').replace(/0+$/, '')
  return `${mm < 0 ? '-' : ''}${Math.floor(size / 1000)}${decimals && `,${decimals}`}`
}

/** Millimetres, or undefined. A dot is refused: "1.250" could be 1,25 or 1250 metres. */
export function parseMetres(text: string): number | undefined {
  const match = /^(-?)(\d+)(?:,(\d{1,3}))?$/.exec(text.trim())
  if (!match) return undefined
  const size = Number(match[2]) * 1000 + Number((match[3] ?? '').padEnd(3, '0'))
  return match[1] && size ? -size : size
}
