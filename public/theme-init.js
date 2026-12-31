// Apply the saved theme before first paint to avoid a light flash in dark mode.
// A file rather than an inline script, so the Content-Security-Policy can forbid inline scripts.
try {
  var t = localStorage.getItem('nurse-bookshelf-theme')
  if (!t) t = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  document.documentElement.setAttribute('data-theme', t)
} catch { /* storage blocked: keep the default theme */ }

// A friend who has only a roster (src/utils/friends.ts): the app goes by "ตารางเวร", in the tab and
// on the home screen. "?app=roster" is how they come in before the device knows the account.
try {
  var role = localStorage.getItem('nurse-bookshelf-role')
  if (role === 'friend' || (!role && /[?&]app=roster(&|$)/.test(location.search))) {
    document.documentElement.setAttribute('data-app', 'roster')
    document.title = 'ตารางเวร'
    document.querySelector('meta[name="apple-mobile-web-app-title"]').content = 'ตารางเวร'
    document.querySelector('meta[name="description"]').content = 'ลงเวร คิดเงิน และนับวันลา'
    document.addEventListener('DOMContentLoaded', function () {
      var link = document.querySelector('link[rel="manifest"]')
      if (link) link.href = '/roster.webmanifest'
    })
  }
} catch { /* the usual name stays */ }
