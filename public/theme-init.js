// Apply the saved theme before first paint to avoid a light flash in dark mode.
// A file rather than an inline script, so the Content-Security-Policy can forbid inline scripts.
try {
  var t = localStorage.getItem('nurse-bookshelf-theme')
  if (!t) t = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  document.documentElement.setAttribute('data-theme', t)
} catch { /* storage blocked: keep the default theme */ }
