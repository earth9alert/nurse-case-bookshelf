/** Can this device's share sheet take the file? (LINE, Photos and the like on a phone) */
export function canShareFile(file: File): boolean {
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean }
  try {
    return typeof nav.share === 'function' && Boolean(nav.canShare?.({ files: [file] }))
  } catch {
    return false
  }
}

/** Saves the file through the browser, as a download */
export function downloadFile(file: File): void {
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = file.name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
