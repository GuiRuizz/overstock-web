import logo from '@/assets/logo.png'
import { cn } from '@/lib/utils'

/** In the dark, the letters become white and the blues lighter, by how blue each pixel is. */
export function Logo({ alt, className }: { alt: string; className: string }) {
  return (
    <>
      <svg aria-hidden className="absolute size-0">
        <filter id="logo-dark" colorInterpolationFilters="sRGB">
          <feColorMatrix values="0 0 -0.794 0 1.086  0 0 -0.508 0 1.055  0 0 0.045 0 0.957  0 0 0 1 0" />
        </filter>
      </svg>
      <img
        src={logo}
        alt={alt}
        width={665}
        height={120}
        className={cn('w-auto dark:[filter:url(#logo-dark)]', className)}
      />
    </>
  )
}
