/** Clipboard API first; the old select-and-copy where that is blocked (some in-app browsers) */
export async function copyText(body: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(body)
    return true
  } catch {
    const ta = document.createElement('textarea')
    ta.value = body
    ta.setAttribute('readonly', '')
    ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0'
    document.body.append(ta)
    ta.select()
    let ok = false
    try { ok = document.execCommand('copy') } catch { /* ignore */ }
    ta.remove()
    return ok
  }
}
