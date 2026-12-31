import type { SVGProps } from 'react'

/**
 * One consistent line-icon set for the app chrome (buttons, menus, status), so controls
 * no longer mix emoji styles across iPad, Android and desktop. 24×24, stroke = currentColor.
 */
const PATHS = {
  star: <path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" />,
  pencil: (
    <>
      <path d="M4 20h4.2L19.5 8.7a2.1 2.1 0 0 0 0-3L18.3 4.5a2.1 2.1 0 0 0-3 0L4 15.8V20z" />
      <path d="M13.5 6.5l4 4" />
    </>
  ),
  copy: (
    <>
      <rect x="8.5" y="8.5" width="11.5" height="11.5" rx="2.5" />
      <path d="M15.5 8.5V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7.5a2 2 0 0 0 2 2h2.5" />
    </>
  ),
  printer: (
    <>
      <path d="M7 9V4h10v5" />
      <path d="M7 17H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2" />
      <rect x="7" y="14" width="10" height="6.5" rx="1" />
    </>
  ),
  trash: (
    <>
      <path d="M4 7h16" />
      <path d="M9.5 7V4.5h5V7" />
      <path d="M6 7l1 12.5a1.5 1.5 0 0 0 1.5 1.5h7a1.5 1.5 0 0 0 1.5-1.5L18 7" />
      <path d="M10 11v6M14 11v6" />
    </>
  ),
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  moon: <path d="M20 14.6A8.2 8.2 0 0 1 9.4 4a7.5 7.5 0 1 0 10.6 10.6z" />,
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5.5l3.5 2" />
    </>
  ),
  /** Five petals round a centre */
  flower: (
    <>
      <circle cx="12" cy="12" r="2.3" />
      <path d="M12 9.7C8.6 7.6 9.4 3 12 3s3.4 4.6 0 6.7M14.2 11.3c.9-3.9 5.5-4.5 6.4-2 .8 2.5-3.3 4.7-6.4 2M13.4 13.9c4 .4 6 4.5 3.9 6-2.2 1.5-5.5-1.8-3.9-6M10.6 13.900c1.6 4.2-1.7 7.5-3.9 6-2.1-1.5-.1-5.6 3.9-6M9.8 11.300c-3.1 2.7-7.2.5-6.4-2 .9-2.5 5.5-1.9 6.4 2" />
    </>
  ),
  arrowLeft: <path d="M19 12H5M11 6l-6 6 6 6" />,
  arrowRight: <path d="M5 12h14M13 6l6 6-6 6" />,
  chevronRight: <path d="M9 6l6 6-6 6" />,
  chevronDown: <path d="M6 9l6 6 6-6" />,
  undo: <path d="M8.5 5L4 9.5 8.5 14M4 9.5h9.5a5.5 5.5 0 0 1 0 11H9" />,
  plus: <path d="M12 5v14M5 12h14" />,
  x: <path d="M6 6l12 12M18 6L6 18" />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  search: (
    <>
      <circle cx="11" cy="11" r="6.5" />
      <path d="M20 20l-4.2-4.2" />
    </>
  ),
  cloud: <path d="M7.5 18.5a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18.4 9a4.75 4.75 0 0 1-.9 9.5z" />,
  cloudCheck: (
    <>
      <path d="M7.5 18.5a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18.4 9a4.75 4.75 0 0 1-.9 9.5z" />
      <path d="M9.5 13.5l2 2 3.5-3.5" />
    </>
  ),
  cloudOff: (
    <>
      <path d="M8.5 8.4A6 6 0 0 1 18.4 9a4.75 4.75 0 0 1 2.3 7.6M17 18.5H7.5a4.5 4.5 0 0 1-1.1-8.86" />
      <path d="M3 3l18 18" />
    </>
  ),
  sync: (
    <>
      <path d="M20 11a8 8 0 0 0-14.3-4.9L4 8" />
      <path d="M4 4v4h4" />
      <path d="M4 13a8 8 0 0 0 14.3 4.9L20 16" />
      <path d="M20 20v-4h-4" />
    </>
  ),
  alert: (
    <>
      <path d="M10.3 4.3L2.6 17.6A2 2 0 0 0 4.3 20.6h15.4a2 2 0 0 0 1.7-3L13.7 4.3a2 2 0 0 0-3.4 0z" />
      <path d="M12 9.5v4.5M12 17.2v.1" />
    </>
  ),
  device: (
    <>
      <rect x="6.5" y="2.5" width="11" height="19" rx="2.5" />
      <path d="M11 18h2" />
    </>
  ),
  dot: <circle cx="12" cy="12" r="3.5" />,
  book: (
    <>
      <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z" />
      <path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5" />
    </>
  ),
  bookOpen: (
    <>
      <path d="M3 5.5c2.8-1.3 5.8-1.3 9 .8 3.2-2.1 6.2-2.1 9-.8v13c-2.8-1.3-5.8-1.3-9 .8-3.2-2.1-6.2-2.1-9-.8z" />
      <path d="M12 6.3v13" />
    </>
  ),
  notebook: (
    <>
      <rect x="5" y="3" width="14" height="18" rx="2.5" />
      <path d="M9 3v18M12.5 8H16M12.5 12H16" />
    </>
  ),
  image: (
    <>
      <rect x="3" y="4.5" width="18" height="15" rx="2.5" />
      <circle cx="9" cy="10" r="1.8" />
      <path d="M21 16l-5.2-5.2L6 19.5" />
    </>
  ),
  camera: (
    <>
      <path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.8l1.5-2h4.4l1.5 2h1.8A2.5 2.5 0 0 1 20 8.5v8A2.5 2.5 0 0 1 17.5 19h-11A2.5 2.5 0 0 1 4 16.5z" />
      <circle cx="12" cy="12.5" r="3.5" />
    </>
  ),
  download: <path d="M12 4v11M7 10.5l5 4.5 5-4.5M5 20h14" />,
  upload: <path d="M12 20V9M7 13.5l5-4.5 5 4.5M5 4h14" />,
  fileText: (
    <>
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
      <path d="M14 3v5h5M9 13h6M9 17h6" />
    </>
  ),
  folder: <path d="M3 7.5A2.5 2.5 0 0 1 5.5 5h4l2 2.5h7A2.5 2.5 0 0 1 21 10v7.5a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z" />,
  broom: (
    <>
      <path d="M14 3.5l-3.5 8" />
      <path d="M7.5 11.5h7l1.5 9H6z" />
      <path d="M9.5 15.5l-.5 5M12 15.5v5" />
    </>
  ),
  rotate: (
    <>
      <path d="M4 12a8 8 0 1 0 2.6-5.9" />
      <path d="M4 4v4h4" />
    </>
  ),
  lifebuoy: (
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="3.5" />
      <path d="M5.6 5.6l3.9 3.9M14.5 14.5l3.9 3.9M18.4 5.6l-3.9 3.9M9.5 14.5l-3.9 3.9" />
    </>
  ),
  grip: (
    <>
      <circle cx="9" cy="6" r="1.2" />
      <circle cx="15" cy="6" r="1.2" />
      <circle cx="9" cy="12" r="1.2" />
      <circle cx="15" cy="12" r="1.2" />
      <circle cx="9" cy="18" r="1.2" />
      <circle cx="15" cy="18" r="1.2" />
    </>
  ),
  sparkle: <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z" />,
  cards: (
    <>
      <rect x="7" y="3.5" width="13" height="16" rx="2.5" />
      <path d="M4 7.5v11A2.5 2.5 0 0 0 6.5 21H15" />
      <path d="M11 9.5h5M11 13h3" />
    </>
  ),
  volume: (
    <>
      <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
      <path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11" />
    </>
  ),
  stop: <rect x="6.5" y="6.5" width="11" height="11" rx="2" />,
  play: <path d="M8 5.5v13l10.5-6.5z" />,
  pause: <path d="M8.5 5.5v13M15.5 5.5v13" />,
  screenOn: (
    <>
      <rect x="4" y="3" width="16" height="13" rx="2.5" />
      <path d="M9 20.5h6M12 16v4.5" />
      <path d="M12 6.5v1.2M8.6 8l.8.8M15.4 8l-.8.8M9.5 12a2.5 2.5 0 0 1 5 0" />
    </>
  ),
  calendar: (
    <>
      <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
      <path d="M3.5 10h17M8 3v4M16 3v4" />
    </>
  ),
  flame: <path d="M12 21c-3.9 0-6.5-2.6-6.5-6.2 0-3.4 2.4-5.4 3.6-8.3.4 1.8 1.4 3 2.6 3.6C12 7 13 4.6 15 3c.3 3 3.5 5.6 3.5 10.8 0 4-2.7 7.2-6.5 7.2z" />,
  listCheck: (
    <>
      <path d="M11 6h9M11 12h9M11 18h9" />
      <path d="M3.5 6l1.5 1.5L7.5 5M3.5 12l1.5 1.5L7.5 11M3.5 18l1.5 1.5 2.5-2.5" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8" r="3.8" />
      <path d="M4.5 20.5c.8-3.8 3.8-6 7.5-6s6.7 2.2 7.5 6" />
    </>
  ),
  chart: <path d="M4 20.5h16M6.5 17v-5M11 17V7M15.5 17v-7.5M20 17V4.5" />,
  bell: <path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15zM10 21h4" />,
  clipboard: (
    <>
      <rect x="5" y="4.5" width="14" height="16.5" rx="2.5" />
      <path d="M9 4.5V3.5h6v1M9 4.5a1.5 1.5 0 0 0 1.5 1.5h3A1.5 1.5 0 0 0 15 4.5" />
      <path d="M8.5 11.5l2 2 4-4M8.5 17h7" />
    </>
  ),
  swap: <path d="M4 8h13l-3.5-3.5M20 16H7l3.5 3.5" />,
  board: (
    <>
      <rect x="3" y="4" width="18" height="12.5" rx="2" />
      <path d="M7 8.3h10M7 12.2h6M8.5 16.5L7 21M15.5 16.5L17 21" />
    </>
  ),
  drop: <path d="M12 3c3.9 4.3 6.3 7.6 6.3 11.1a6.3 6.3 0 0 1-12.6 0C5.7 10.6 8.1 7.3 12 3z" />,
  cup: <path d="M5 9h11.5v5.5A4.5 4.5 0 0 1 12 19H9.5A4.5 4.5 0 0 1 5 14.5zM16.5 10.5h1.2a2.3 2.3 0 0 1 0 4.6h-1.4M8.6 3.5c-.9 1 .9 1.7 0 2.8M12.4 3.5c-.9 1 .9 1.7 0 2.8" />,
  waves: <path d="M2.5 8.5c1.6-1.7 3.2-1.7 4.8 0s3.2 1.7 4.8 0 3.2-1.7 4.8 0 3.1 1.7 4.6 0M2.5 13.5c1.6-1.7 3.2-1.7 4.8 0s3.2 1.7 4.8 0 3.2-1.7 4.8 0 3.1 1.7 4.6 0M2.5 18.5c1.6-1.7 3.2-1.7 4.8 0s3.2 1.7 4.8 0 3.2-1.7 4.8 0 3.1 1.7 4.6 0" />,
  wind: <path d="M3 9h11.5a2.7 2.7 0 1 0-2.6-3.4M3 13h15.8a2.6 2.6 0 1 1-2.5 3.3M3 17h7.6a2.2 2.2 0 1 1-2.1 2.8" />,
  rain: <path d="M7.3 14a4 4 0 0 1-.5-7.96A5.4 5.4 0 0 1 17.2 6a4.1 4.1 0 0 1-.6 8M8.5 17l-1 3M12.5 16l-1 3M16.5 17l-1 3" />,
  bed: (
    <>
      <path d="M3 18.5V6M3 14.5h18v4M21 14.5V12a3 3 0 0 0-3-3h-7v5.5" />
      <circle cx="7" cy="11" r="1.8" />
    </>
  ),
  scissors: (
    <>
      <circle cx="6" cy="6.5" r="2.6" />
      <circle cx="6" cy="17.5" r="2.6" />
      <path d="M8.3 8.1L20 18.5M8.3 15.9L20 5.5" />
    </>
  ),
  idCard: (
    <>
      <rect x="3.5" y="5" width="17" height="14" rx="2.5" />
      <circle cx="9" cy="10.8" r="2.2" />
      <path d="M5.8 16.2c.7-1.6 1.9-2.4 3.2-2.4s2.5.8 3.2 2.4M14.5 10h3.5M14.5 13.5h3.5" />
    </>
  ),
  mail: (
    <>
      <rect x="3" y="5.5" width="18" height="13.5" rx="2.5" />
      <path d="M3.8 7.2l8.2 6.3 8.2-6.3" />
    </>
  ),
  gift: (
    <>
      <path d="M4.5 12v7a1.5 1.5 0 0 0 1.5 1.5h12a1.5 1.5 0 0 0 1.5-1.5v-7M3 8h18v4H3zM12 8v12.5" />
      <path d="M12 8C9.8 8 7.5 7.3 7.5 5.3S10.8 3.4 12 8c1.2-4.6 4.5-4.7 4.5-2.7S14.2 8 12 8z" />
    </>
  ),
  heart: <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />,
  lock: (
    <>
      <rect x="5" y="10.5" width="14" height="10" rx="2.5" />
      <path d="M8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3M12 14.5v2.5" />
    </>
  ),
  run: (
    <>
      <circle cx="15" cy="4.5" r="2" />
      <path d="M6.5 11l3-3.2 4.2.4 2.3 3.3 3 .8M10.5 8.5 9 14l3.6 2.6-1.4 5M9 14l-1.6 3.4-3.9.6" />
    </>
  ),
  body: (
    <>
      <circle cx="12" cy="4.6" r="2.1" />
      <path d="M7 8.6h10M12 8.6v6M12 14.6l-2.6 6.4M12 14.6l2.6 6.4M7 8.6l-1.6 5.6M17 8.6l1.6 5.6" />
    </>
  ),
  mapPin: (
    <>
      <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z" />
      <circle cx="12" cy="10" r="2.4" />
    </>
  ),
  locate: (
    <>
      <circle cx="12" cy="12" r="6.5" />
      <circle cx="12" cy="12" r="2" />
      <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3" />
    </>
  ),
  umbrella: (
    <>
      <path d="M3 12a9 9 0 0 1 18 0z" />
      <path d="M12 12v6.5a2 2 0 0 1-4 0M12 3v0" />
    </>
  ),
  wallet: (
    <>
      <path d="M19 7V5.5A1.5 1.5 0 0 0 17.5 4h-12A2.5 2.5 0 0 0 3 6.5v11A2.5 2.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V15" />
      <path d="M3 6.5A2.5 2.5 0 0 0 5.5 9h13A1.5 1.5 0 0 1 20 10.5V15h-4a2 2 0 0 1 0-4h4" />
    </>
  ),
  home: (
    <>
      <path d="M4 11.2 12 4.5l8 6.7V19a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19z" />
      <path d="M9.5 20.5v-5.8h5v5.8" />
    </>
  ),
  grid: (
    <>
      <rect x="4" y="4" width="6.5" height="6.5" rx="1.6" />
      <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6" />
      <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6" />
      <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6" />
    </>
  ),
} as const

export type IconName = keyof typeof PATHS

interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'name'> {
  name: IconName
  size?: number
  /** Filled shape (used for the "on" state of the favorite star) */
  filled?: boolean
}

export function Icon({ name, size = 20, filled = false, className, ...rest }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={`icon${className ? ` ${className}` : ''}`}
      {...rest}
    >
      {PATHS[name]}
    </svg>
  )
}

/** The app's logo: an open book on a tile in the colour of the season */
export function AppLogo({ size = 40 }: { size?: number }) {
  return (
    <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true" focusable="false" className="app-logo">
      <defs>
        <linearGradient id="app-logo-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={{ stopColor: 'var(--brand-light)' }} />
          <stop offset="1" style={{ stopColor: 'var(--brand)' }} />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="12" fill="url(#app-logo-bg)" />
      <path
        d="M9 13.2c3.4-1.5 7-1.4 11 1 4-2.4 7.6-2.5 11-1v14.3c-3.4-1.5-7-1.4-11 1-4-2.4-7.6-2.5-11-1z"
        fill="#fff"
        opacity="0.95"
      />
      <path d="M20 14.2v14.3" style={{ stroke: 'var(--brand)' }} strokeWidth="1.6" strokeLinecap="round" />
      <path d="M12.5 17.5h4.5M12.5 21h4.5M23 17.5h4.5M23 21h4.5" style={{ stroke: 'color-mix(in srgb, var(--brand) 50%, #fff)' }} strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  )
}
