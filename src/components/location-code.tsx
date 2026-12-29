/** The pin of the logo, 14 by 18. */
export const pinPath =
  'M7 18C6.6 18 6.3 17.8 6 17.4 3.2 13.6 0 10.2 0 7a7 7 0 0 1 14 0c0 3.200-3.200 6.600-6 10.400C7.700 17.800 7.400 18 7 18ZM7 4.300a2.700 2.700 0 1 0 0 5.400 2.700 2.700 0 0 0 0-5.400Z'

/** Marks every address in the warehouse the same way. The room only matters when there are several. */
export function LocationCode({ code, room }: { code: string; room?: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 font-semibold whitespace-nowrap">
      <svg viewBox="0 0 14 18" aria-hidden className="fill-primary h-4 shrink-0">
        <path d={pinPath} />
      </svg>
      {code}
      {room && <span className="font-medium">({room})</span>}
    </span>
  )
}
