import { useEffect, useState, type ImgHTMLAttributes } from 'react'
import { cachedImageUrl, resolveImageUrl } from '../utils/imageStorage'

/** A photo address as stored in the data → what the browser can load (signed link for Storage) */
function useImageSrc(src: string | undefined): string | undefined {
  const [resolved, setResolved] = useState<{ from: string; url: string } | null>(null)

  useEffect(() => {
    if (!src || cachedImageUrl(src) === src) return
    let alive = true
    void resolveImageUrl(src).then((url) => {
      if (alive) setResolved({ from: src, url })
    })
    return () => {
      alive = false
    }
  }, [src])

  if (!src) return undefined
  if (resolved?.from === src) return resolved.url
  return cachedImageUrl(src) ?? undefined
}

/**
 * <img> for photos kept in the private Storage bucket (data: URLs and other links pass through).
 * Decodes off the main thread and fades in once loaded, instead of popping in line by line.
 */
export function CloudImg({ src, onLoad, ...rest }: ImgHTMLAttributes<HTMLImageElement> & { src?: string }) {
  const url = useImageSrc(src)
  const [loaded, setLoaded] = useState<string | null>(null)
  if (!url) return <img decoding="async" {...rest} data-cloud="" data-loading="true" />
  return (
    <img
      decoding="async"
      {...rest}
      src={url}
      data-cloud=""
      data-loaded={loaded === url ? '' : undefined}
      onLoad={(e) => {
        setLoaded(url)
        onLoad?.(e)
      }}
    />
  )
}
