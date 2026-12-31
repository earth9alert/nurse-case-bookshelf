import { useId, type ReactNode } from 'react'
import type { ToolId } from '../data/tools'

/** Little shaded pictures for each tool, drawn like the anatomy body: soft light from the upper left */
export function ToolArt({ tool, size = 40 }: { tool: ToolId; size?: number }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const sheen = `url(#${uid}s)`
  const gold = `url(#${uid}g)`
  const steel = `url(#${uid}m)`
  /** A shape with light falling on it */
  const lit = (d: string, fill: string, stroke?: string) => (
    <>
      <path d={d} fill={fill} stroke={stroke} strokeWidth={stroke ? 0.7 : undefined} strokeLinejoin="round" />
      <path d={d} fill={sheen} />
    </>
  )

  const art: Record<ToolId, ReactNode> = {
    prep: (
      <>
        {lit('M8 12 Q16 9.5 24 12.5 V40 Q16 37 8 39.5Z', '#e07ea3', '#b3577c')}
        {lit('M40 12 Q32 9.5 24 12.5 V40 Q32 37 40 39.5Z', '#d0668f', '#b3577c')}
        <path d="M11 15 Q16.5 13.4 21.5 15.4 M11 19.5 Q16.5 17.9 21.5 19.9 M11 24 Q16.5 22.4 21.5 24.4 M26.5 15.4 Q31.5 13.4 37 15 M26.5 19.9 Q31.5 17.9 37 19.5" stroke="#fff" strokeOpacity="0.75" strokeWidth="1.1" strokeLinecap="round" fill="none" />
        <circle cx="33" cy="32.5" r="8" fill="#fff" stroke="#b3577c" strokeWidth="0.8" />
        <path d="M29.6 32.6 l2.4 2.4 l4.6 -5" fill="none" stroke="#2f9e6e" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      </>
    ),
    safety: (
      <>
        {lit('M24 4.5 L39.5 10 V22 C39.5 32.5 32.8 40 24 43.5 C15.2 40 8.5 32.5 8.5 22 V10 Z', '#2f86ad', '#1f6385')}
        <path d="M24 9 L35.2 13 V22.4 C35.2 30.4 30.5 36.2 24 39.2 C17.5 36.2 12.8 30.4 12.8 22.4 V13 Z" fill="#fff" opacity="0.94" />
        <path d="M17.6 23.4 l4.6 4.6 l8.6 -9.4" fill="none" stroke="#2f9e6e" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
        <g fill="#2f86ad" opacity="0.55">
          <circle cx="19" cy="14.4" r="1.1" />
          <circle cx="24" cy="13" r="1.1" />
          <circle cx="29" cy="14.4" r="1.1" />
        </g>
      </>
    ),
    count: (
      <>
        {lit('M13 7 h20 a3 3 0 0 1 3 3 v29 a3 3 0 0 1 -3 3 h-20 a3 3 0 0 1 -3 -3 v-29 a3 3 0 0 1 3 -3Z', '#c08457', '#93603a')}
        <path d="M14 11 h18 a1.4 1.4 0 0 1 1.4 1.4 v24.4 a1.4 1.4 0 0 1 -1.4 1.4 h-18 a1.4 1.4 0 0 1 -1.4 -1.4 v-24.4 a1.4 1.4 0 0 1 1.4 -1.4Z" fill="#fff" />
        {lit('M18.5 5 h9 a1.6 1.6 0 0 1 1.6 1.6 v4.6 h-12.2 v-4.6 a1.6 1.6 0 0 1 1.6 -1.6Z', steel, '#7d8894')}
        <g fill="none" stroke="#2f9e6e" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <path d="M15.6 17.2 l1.7 1.7 l3 -3.4" />
          <path d="M15.6 23.6 l1.7 1.7 l3 -3.4" />
        </g>
        <g fill="#d3dbe3">
          <rect x="22" y="16.4" width="9" height="1.8" rx="0.9" />
          <rect x="22" y="22.8" width="7" height="1.8" rx="0.9" />
          <rect x="16" y="29.2" width="10" height="1.8" rx="0.9" />
        </g>
        <g transform="rotate(-12 34 34)">
          {lit('M27.5 27.5 h13 a1.5 1.5 0 0 1 1.5 1.5 v10 a1.5 1.5 0 0 1 -1.5 1.5 h-13 a1.5 1.5 0 0 1 -1.5 -1.5 v-10 a1.5 1.5 0 0 1 1.5 -1.5Z', '#f7f9fc', '#cdd5df')}
          <path d="M28.5 31.5 h12 M28.5 35.5 h12 M31.5 28.5 v11 M35.5 28.5 v11" stroke="#e1e6ee" strokeWidth="0.6" />
          <path d="M27.4 38.6 L41 29" stroke="#3b82c4" strokeWidth="1.2" strokeLinecap="round" />
        </g>
      </>
    ),
    instruments: (
      <>
        <g fill="none" stroke={steel} strokeLinecap="round">
          <path d="M23 25.5 L16.8 34" strokeWidth="2.6" />
          <path d="M25 25.5 L31.2 34" strokeWidth="2.6" />
          <circle cx="15.2" cy="37.6" r="4.2" strokeWidth="2.4" />
          <circle cx="32.8" cy="37.6" r="4.2" strokeWidth="2.4" />
        </g>
        <g stroke="#7d8894" strokeWidth="0.5" strokeLinejoin="round">
          <path d="M24.8 26 L14.6 6.6 Q14.4 5.4 15.6 5.9 L26.6 23.6Z" fill={steel} />
          <path d="M23.2 26 L33.4 6.6 Q33.6 5.4 32.4 5.9 L21.4 23.6Z" fill={steel} />
        </g>
        <path d="M15.6 7.2 L24.6 24.2" stroke="#fff" strokeOpacity="0.7" strokeWidth="0.7" />
        <circle cx="24" cy="25" r="1.7" fill="#5d6873" />
        <circle cx="23.5" cy="24.5" r="0.6" fill="#fff" opacity="0.8" />
      </>
    ),
    surgeons: (
      <>
        {lit('M7 47 C7 37.5 14 33 24 33 C34 33 41 37.5 41 47Z', '#3aa17e')}
        <path d="M19.5 33.4 L24 39.6 L28.5 33.4" fill="#2c8566" />
        <path d="M20.6 33 L24 37.6 L27.4 33Z" fill="#efc2a2" />
        <rect x="20.4" y="27.5" width="7.2" height="6" rx="2" fill="#efc2a2" />
        {lit('M24 9.6 C29.8 9.6 34.2 14 34.2 20.2 C34.2 26.4 29.8 31.2 24 31.2 C18.2 31.2 13.8 26.4 13.8 20.2 C13.8 14 18.2 9.6 24 9.6Z', '#f6d3b8')}
        {lit('M13.4 19.4 C13.2 10.8 18.4 6.6 24 6.6 C29.6 6.6 34.8 10.8 34.6 19.4 C31.2 16.8 27.6 15.9 24 15.9 C20.4 15.9 16.8 16.8 13.4 19.4Z', '#4f9fd6')}
        <g fill="#fff" opacity="0.55">
          <circle cx="19" cy="11.6" r="0.8" /><circle cx="24" cy="9.8" r="0.8" /><circle cx="29" cy="11.6" r="0.8" />
          <circle cx="21.4" cy="14" r="0.8" /><circle cx="26.6" cy="14" r="0.8" />
        </g>
        <path d="M14.6 22.6 L12.6 20.4 M33.4 22.6 L35.4 20.4" stroke="#b9d3e6" strokeWidth="0.8" strokeLinecap="round" />
        {lit('M15 22 C18 21.2 30 21.2 33 22 C32.8 27.6 29.2 31 24 31 C18.8 31 15.2 27.6 15 22Z', '#eaf4fb', '#b9d3e6')}
        <path d="M17 24.6 C21 25.4 27 25.4 31 24.6 M18 27.4 C21.6 28.2 26.4 28.2 30 27.4" fill="none" stroke="#c9dceb" strokeWidth="0.6" />
        <ellipse cx="20.2" cy="18.6" rx="1.2" ry="1.4" fill="#3b2a24" />
        <ellipse cx="27.8" cy="18.6" rx="1.2" ry="1.4" fill="#3b2a24" />
        <circle cx="20.6" cy="18.1" r="0.4" fill="#fff" />
        <circle cx="28.2" cy="18.1" r="0.4" fill="#fff" />
      </>
    ),
    license: (
      <>
        {lit('M8 11 h32 a3 3 0 0 1 3 3 v20 a3 3 0 0 1 -3 3 h-32 a3 3 0 0 1 -3 -3 v-20 a3 3 0 0 1 3 -3Z', '#ffffff', '#d9dcf0')}
        <path d="M5 14 a3 3 0 0 1 3 -3 h32 a3 3 0 0 1 3 3 v4 h-38Z" fill="#6b5bd6" />
        <rect x="9" y="21.5" width="9.4" height="11" rx="1.6" fill="#ebe8fc" />
        <circle cx="13.7" cy="25.4" r="2.3" fill="#9d92e6" />
        <path d="M10 32.5 C10 29 17.4 29 17.4 32.5Z" fill="#9d92e6" />
        <g fill="#cfc9f2">
          <rect x="21" y="22.5" width="15" height="1.9" rx="0.95" />
          <rect x="21" y="26.4" width="11" height="1.9" rx="0.95" />
          <rect x="21" y="30.3" width="7" height="1.9" rx="0.95" />
        </g>
        <path d="M33.2 36 L30.6 45.6 L33.4 44 L35.4 46.4 L37 37Z" fill="#e0525b" />
        <path d="M38.8 36 L41.4 45.6 L38.6 44 L36.6 46.4 L35 37Z" fill="#4d7fd8" />
        {lit('M36 27.6 a6.4 6.4 0 1 1 0 12.8 a6.4 6.4 0 1 1 0 -12.8Z', gold, '#c98a0e')}
        <path d="M36 30.4 l1.15 2.35 l2.6 0.38 l-1.88 1.83 l0.44 2.58 l-2.31 -1.22 l-2.31 1.22 l0.44 -2.58 l-1.88 -1.83 l2.6 -0.38Z" fill="#fff6d6" />
      </>
    ),
    anatomy: (
      <>
        {lit('M13.6 47 L14.8 26.6 C15.2 21.2 18.8 18.6 24 18.6 C29.2 18.6 32.8 21.2 33.2 26.6 L34.4 47Z', '#f6d6c6', '#dcb3a0')}
        <rect x="21" y="14" width="6" height="6" rx="2" fill="#f2cbb8" />
        {lit('M24 2.8 C27.4 2.8 30 5.6 30 9.4 C30 13.2 27.4 16 24 16 C20.6 16 18 13.2 18 9.4 C18 5.6 20.6 2.8 24 2.8Z', '#f6d6c6', '#dcb3a0')}
        {lit('M22.6 25 C20.8 23 17.6 23.6 17 27.4 C16.6 30.6 16.8 34.4 17.4 37 C19.4 36.2 21.6 35.4 23 34.8 C23.4 31 23.2 27.6 22.6 25Z', '#f0a6b4')}
        {lit('M25.4 25 C27.2 23 30.4 23.6 31 27.4 C31.4 30.6 31.2 34.4 30.6 37 C28.6 36.2 26.4 35.4 25 34.8 C24.6 31 24.8 27.6 25.4 25Z', '#f0a6b4')}
        {lit('M23.6 29.4 C23.2 27.6 24.6 26.8 26 27.2 C27.8 27.8 29 29.6 28.6 31.6 C28.2 33.6 26.6 35.2 25 36 C23.8 34.4 23.2 32.6 23.4 31Z', '#d2453f')}
      </>
    ),
    workout: (
      <>
        <g stroke="#f0883e" strokeWidth="1.6" strokeLinecap="round" opacity="0.55">
          <path d="M2 23 h5" /><path d="M1 28 h6" /><path d="M3 33 h4" />
        </g>
        {lit('M8 36.4 C8 33.8 9.6 32.6 11.4 32.6 L41 32.6 C43.6 32.6 45.2 34.4 44.8 36.8 C44.4 38.6 42.8 39.4 41 39.4 L10.6 39.4 C9 39.4 8 38.2 8 36.4Z', '#ffffff', '#d6dbe1')}
        <path d="M9.4 37.4 L44 37.4" stroke="#e3e7ec" strokeWidth="0.8" />
        {lit('M9.6 33 C9.6 26.6 11.4 20.6 14.4 18.4 L20.6 17.2 C22 21.2 25.4 23.6 29.4 24.2 C35.4 25 41 27.2 42.6 33Z', '#f0883e', '#c9661f')}
        <path d="M15 30 C21 28.8 28 29 35.6 30.8" fill="none" stroke="#fff" strokeWidth="1.1" strokeLinecap="round" opacity="0.85" />
        <g stroke="#fff" strokeWidth="1.2" strokeLinecap="round">
          <path d="M20.4 21.4 L23.8 19.2" /><path d="M22.8 23.4 L26.2 21.2" /><path d="M25.8 24.8 L29 22.6" />
        </g>
        <path d="M10.2 25 L14 24" stroke="#c9661f" strokeWidth="1.4" strokeLinecap="round" />
      </>
    ),
    money: (
      <>
        {lit('M22.5 5.6 a5.8 5.8 0 1 1 0 11.6 a5.8 5.8 0 1 1 0 -11.6Z', gold, '#c98a0e')}
        <circle cx="22.5" cy="11.4" r="3.8" fill="none" stroke="#c98a0e" strokeWidth="0.7" opacity="0.7" />
        <rect x="16" y="35.4" width="4.6" height="7.4" rx="1.8" fill="#ec8aa2" />
        <rect x="27.4" y="35.4" width="4.6" height="7.4" rx="1.8" fill="#ec8aa2" />
        <path d="M9.8 28.6 C6.6 28 6.4 24.6 8.6 24.4 C10.6 24.2 10.4 27 8.2 27.4" fill="none" stroke="#ec8aa2" strokeWidth="1.4" strokeLinecap="round" />
        {lit('M23.5 19.6 C31.8 19.6 38.4 24.4 38.4 30.4 C38.4 36.4 31.8 41 23.5 41 C15.2 41 9 36.4 9 30.4 C9 24.4 15.2 19.6 23.5 19.6Z', '#f6a8bb', '#e07f99')}
        <path d="M28 21.2 L31.4 16.6 L33 22.8Z" fill="#ec8aa2" />
        {lit('M38.4 27 C40.6 27 41.8 28.8 41.8 31 C41.8 33.2 40.6 35 38.4 35 C37 35 36.4 33.2 36.4 31 C36.4 28.8 37 27 38.4 27Z', '#ec8aa2', '#d87390')}
        <circle cx="39.6" cy="30" r="0.7" fill="#b45a74" />
        <circle cx="39.6" cy="32.2" r="0.7" fill="#b45a74" />
        <circle cx="32.4" cy="26.6" r="1.2" fill="#5a3340" />
        <rect x="18.6" y="21.8" width="8" height="1.6" rx="0.8" fill="#c96a83" />
      </>
    ),
    year: (
      <>
        {lit('M10 9 h28 a3.5 3.5 0 0 1 3.5 3.5 v27 a3.5 3.5 0 0 1 -3.5 3.5 h-28 a3.5 3.5 0 0 1 -3.5 -3.5 v-27 a3.5 3.5 0 0 1 3.5 -3.5Z', '#ffffff', '#e1dcef')}
        <path d="M6.5 12.5 a3.5 3.5 0 0 1 3.5 -3.5 h28 a3.5 3.5 0 0 1 3.5 3.5 v5.5 h-35Z" fill="#9b59b6" />
        <rect x="14" y="5.4" width="3.2" height="7" rx="1.6" fill="#6b7785" />
        <rect x="30.8" y="5.4" width="3.2" height="7" rx="1.6" fill="#6b7785" />
        <rect x="12" y="31" width="4.6" height="8" rx="1.2" fill="#dccbea" />
        <rect x="18.6" y="26.6" width="4.6" height="12.4" rx="1.2" fill="#bf9cdc" />
        <rect x="25.2" y="22" width="4.6" height="17" rx="1.2" fill="#9b59b6" />
        <rect x="31.8" y="28.4" width="4.6" height="10.6" rx="1.2" fill="#caaee0" />
        <path d="M42 2.5 l1.1 3 l3 1.1 l-3 1.1 l-1.1 3 l-1.1 -3 l-3 -1.1 l3 -1.1Z" fill="#f6c445" />
      </>
    ),
    shifts: (
      <>
        {lit('M10 9 h28 a3.5 3.5 0 0 1 3.5 3.5 v27 a3.5 3.5 0 0 1 -3.5 3.5 h-28 a3.5 3.5 0 0 1 -3.5 -3.5 v-27 a3.5 3.5 0 0 1 3.5 -3.5Z', '#ffffff', '#efd9df')}
        <path d="M6.5 12.5 a3.5 3.5 0 0 1 3.5 -3.5 h28 a3.5 3.5 0 0 1 3.5 3.5 v5.5 h-35Z" fill="#d76d87" />
        <rect x="14" y="5.4" width="3.2" height="7" rx="1.6" fill="#6b7785" />
        <rect x="30.8" y="5.4" width="3.2" height="7" rx="1.6" fill="#6b7785" />
        <g stroke="#f5b324" strokeWidth="1.3" strokeLinecap="round">
          <path d="M17 22.2 v1.8 M17 34.6 v1.8 M10.8 29.2 h1.8 M21.4 29.2 h1.8 M12.6 24.8 l1.2 1.2 M20.2 32.4 l1.2 1.2 M12.6 33.6 l1.2 -1.2 M20.2 26 l1.2 -1.2" />
        </g>
        {lit('M17 25.4 a3.8 3.8 0 1 1 0 7.6 a3.8 3.8 0 1 1 0 -7.6Z', '#fbbf24')}
        {lit('M33.6 23.4 C30 23.6 27.4 26.4 27.4 29.8 C27.4 33.4 30.2 36.2 33.8 36.2 C35.4 36.2 36.8 35.6 37.8 34.6 C33.8 34.4 31 31.8 31 28.6 C31 26.4 32 24.6 33.6 23.4Z', '#7c8cf0')}
      </>
    ),
    weather: (
      <>
        {lit('M18 7 a8 8 0 1 1 0 16 a8 8 0 1 1 0 -16Z', gold, '#e0a312')}
        {lit('M15 33 C11 33 8.6 30.4 8.6 27.4 C8.6 24.4 11 22 14.2 22 C15.2 17.8 19 15 23.4 15 C28.4 15 32.4 18.6 33 23.4 C36.8 23.4 39.6 26 39.6 28.6 C39.6 31.4 37.2 33 34 33Z', '#ffffff', '#cfdbe8')}
        <g stroke="#3b8fd9" strokeWidth="1.8" strokeLinecap="round">
          <path d="M15 37.4 l-1.4 3.6" /><path d="M23 37.4 l-1.4 3.6" /><path d="M31 37.4 l-1.4 3.6" />
        </g>
      </>
    ),
    scope: (
      <>
        <path d="M12.5 22 C12.5 35 19 42.5 28.5 42.5 C37.5 42.5 42.5 36 42.5 29 C42.5 21.5 36.5 17.5 30.5 18.5 C24.5 19.5 22 25.5 24.8 30.6" fill="none" stroke="#3a4553" strokeWidth="3.8" strokeLinecap="round" />
        <path d="M12.5 22 C12.5 35 19 42.5 28.5 42.5 C37.5 42.5 42.5 36 42.5 29 C42.5 21.5 36.5 17.5 30.5 18.5 C24.5 19.5 22 25.5 24.8 30.6" fill="none" stroke="#6e7d8f" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M13.4 24 C14 35 20 41.4 28.5 41.4 C36.6 41.4 41.2 35.6 41.3 29" fill="none" stroke="#fff" strokeOpacity="0.45" strokeWidth="0.7" strokeLinecap="round" />
        <circle cx="25.6" cy="32.2" r="5.6" fill="#9ef3e8" opacity="0.4" />
        <circle cx="25.4" cy="31.6" r="2.3" fill="#e9fffb" stroke="#2c3440" strokeWidth="0.8" />
        <g stroke="#3fd0c2" strokeWidth="1.1" strokeLinecap="round" opacity="0.9">
          <path d="M22.6 35.6 l-1.6 1.8" /><path d="M26.2 36.4 l0.2 2.4" /><path d="M29.2 34.4 l1.9 1.4" />
        </g>
        {lit('M8.5 5 h8 a3 3 0 0 1 3 3 v11.5 a3.5 3.5 0 0 1 -3.5 3.5 h-7 a3.5 3.5 0 0 1 -3.5 -3.5 v-11.5 a3 3 0 0 1 3 -3Z', '#4b5563', '#2c3440')}
        {lit('M18.5 6.6 a6.6 6.6 0 1 1 0 13.2 a6.6 6.6 0 1 1 0 -13.2Z', '#17938f', '#0f6f6b')}
        {lit('M18.5 9.4 a3.8 3.8 0 1 1 0 7.6 a3.8 3.8 0 1 1 0 -7.6Z', '#3cc2b6', '#0f6f6b')}
        <g stroke="#0f6f6b" strokeWidth="0.7" strokeLinecap="round">
          <path d="M18.5 7.2 v2 M24.4 13.2 h-2 M18.5 19.2 v-2 M12.6 13.2 h2" />
        </g>
        <circle cx="9.2" cy="9.4" r="1.3" fill="#e0525b" />
        <circle cx="9.2" cy="13.4" r="1.3" fill="#4d7fd8" />
      </>
    ),
    report: (
      <>
        {lit('M12 5 h18 l8 8 v28 a3 3 0 0 1 -3 3 h-23 a3 3 0 0 1 -3 -3 v-33 a3 3 0 0 1 3 -3Z', '#ffffff', '#ded8cf')}
        <path d="M30 5 v6 a2 2 0 0 0 2 2 h6Z" fill="#ebe5da" />
        <g fill="#ddd4c6">
          <rect x="13" y="15" width="16" height="1.8" rx="0.9" />
          <rect x="13" y="19.4" width="20" height="1.8" rx="0.9" />
          <rect x="13" y="23.8" width="12" height="1.8" rx="0.9" />
        </g>
        <g transform="rotate(-14 29 33)">
          <circle cx="29" cy="33" r="7.2" fill="none" stroke="#d64545" strokeWidth="1.4" />
          <path d="M25.2 31.2 a2 2 0 1 1 0 3.6 a2 2 0 1 1 0 -3.6Z M29.4 31.2 h3.6 M31.2 31.2 v5.4" fill="none" stroke="#d64545" strokeWidth="1.2" strokeLinecap="round" />
        </g>
      </>
    ),
    sutures: (
      <>
        {lit('M9 9 H39 Q41 9 41 11 V37 Q41 39 39 39 H9 Q7 39 7 37 V11 Q7 9 9 9Z', '#c98bc4', '#94508f')}
        <path d="M11 13 H37 V35 H11Z" fill="#fff" opacity="0.92" />
        <path d="M14.5 30 C14.5 21 21 15.5 29.5 16.2" fill="none" stroke={steel} strokeWidth="2.6" strokeLinecap="round" />
        <path d="M14.5 30 C14.5 21 21 15.5 29.5 16.2" fill="none" stroke="#5d6873" strokeWidth="0.5" strokeOpacity="0.5" />
        <path d="M29.5 16.2 C34 16.6 35.5 21 32.5 24.5 C29.5 28 24 27.5 24.5 31.5 C25 34.5 29 34.5 33 32" fill="none" stroke="#8a3f87" strokeWidth="1.6" strokeLinecap="round" />
        <circle cx="14.5" cy="30.4" r="1.2" fill="#5d6873" />
      </>
    ),
    positions: (
      <>
        {lit('M6 29 H42 Q43.5 29 43.5 30.5 V33 Q43.5 34.5 42 34.5 H6 Q4.5 34.5 4.5 33 V30.5 Q4.5 29 6 29Z', '#4a5d78', '#2f3e55')}
        <path d="M21 34.5 H27 V41 H21Z" fill={steel} />
        <path d="M14 41 H34 Q35 41 35 42.2 V43.4 H13 V42.2 Q13 41 14 41Z" fill={steel} stroke="#5d6873" strokeWidth="0.5" strokeOpacity="0.5" />
        {lit('M15 21.5 C17.5 19.6 21 19.4 24 20.4 L30 22 C34 22.6 37.6 22.8 40.4 23.4 L41.4 19.2 Q41.8 18 42.8 18.4 Q43.6 18.8 43.3 20 L42.2 26.4 Q41.9 28.4 40 28.4 H16.5 Q13 28.4 13 25.2 Q13 23 15 21.5Z', '#e2ae90', '#b97c5d')}
        <path d="M22.4 20 C24.8 20.6 27.6 21.4 30.4 22 L30 28.4 H22Z" fill="#53b3c4" />
        <circle cx="9.6" cy="23.6" r="4.7" fill="#e2ae90" />
        <path d="M10.4 18.9 A4.8 4.8 0 1 0 8.4 28.2 C6.6 25 7.4 21 10.4 18.9Z" fill="#53b3c4" />
        <circle cx="26" cy="27" r="6.4" fill="#d1303a" opacity="0.22" />
        <circle cx="26" cy="27" r="3.3" fill="#d1303a" stroke="#fff" strokeWidth="1.1" />
      </>
    ),
    experience: (
      <>
        {lit('M10 7 H35 Q38 7 38 10 V41 H13 Q10 41 10 38Z', '#d9a441', '#a87a24')}
        <path d="M13 37 Q13 34.5 15.5 34.5 H38 V41 H15.5 Q13 41 13 38.5Z" fill="#fff6e3" />
        <path d="M15 11 V31" stroke="#a87a24" strokeOpacity="0.45" strokeWidth="1" />
        <g fill="#fff" opacity="0.95">
          <rect x="19" y="13" width="14" height="3" rx="1.5" />
          <rect x="19" y="19" width="10" height="3" rx="1.5" />
          <rect x="19" y="25" width="12" height="3" rx="1.5" />
        </g>
        {lit('M34.5 25 L37 30.2 L42.6 31 L38.6 34.8 L39.6 40.4 L34.5 37.7 L29.4 40.4 L30.4 34.8 L26.4 31 L32 30.2Z', gold, '#c08510')}
      </>
    ),
    aquarium: (
      <>
        <path d="M13 11 C4 18 4 36 14 42 H34 C44 36 44 18 35 11 Z" fill="#e6f7fc" stroke="#7fb9cf" strokeWidth="0.8" />
        <path d="M7.4 22 Q12 19.6 17 22 T27 22 T36 22 T40.6 22 C41.6 30 39 38.6 33.6 41.2 H14.4 C9 38.6 6.4 30 7.4 22Z" fill="#5cc4e2" />
        <path d="M10 36.4 Q24 32.6 38 36.4 Q36.6 39.8 33.6 41.2 H14.4 Q11.4 39.8 10 36.4Z" fill="#f3d391" />
        <path d="M34 36 Q30.6 31 34 27 Q37.4 31 34 36Z" fill="#4fb878" />
        {lit('M12.5 28.5 L7.8 24.6 Q9.6 28.8 7.8 33 L12.5 29.6Z', '#ff9d3f')}
        {lit('M12 29 C14 22.6 24.6 21.6 28 29 C24.6 36 14 35.2 12 29Z', '#ff9d3f', '#e0661a')}
        <circle cx="23.4" cy="27.6" r="2.3" fill="#fff" />
        <circle cx="23.8" cy="27.7" r="1.5" fill="#2b2740" />
        <circle cx="23.3" cy="27.1" r="0.55" fill="#fff" />
        <circle cx="30.6" cy="24.6" r="1.3" fill="#fff" opacity="0.8" />
        <circle cx="32.4" cy="20.6" r="0.9" fill="#fff" opacity="0.8" />
        {lit('M12 8 H36 Q38 8 38 9.8 Q38 11.6 36 11.6 H12 Q10 11.6 10 9.8 Q10 8 12 8Z', '#cfeaf3', '#7fb9cf')}
        <path d="M11.6 19 Q9 25 10.4 31" fill="none" stroke="#fff" strokeOpacity="0.85" strokeWidth="1.8" strokeLinecap="round" />
      </>
    ),
    mayo: (
      <>
        <path d="M24 23 V40 M24 40 H37" stroke="#7e8a96" strokeWidth="3" strokeLinecap="round" />
        <path d="M13 41.5 H38" stroke="#5d6873" strokeWidth="3" strokeLinecap="round" />
        {lit('M7 17 H41 Q43 17 43 19 L42 25 Q41.6 27 39.6 27 H8.4 Q6.4 27 6 25 L5 19 Q5 17 7 17Z', '#3f9fae', '#1f6b79')}
        <path d="M6 21.6 Q12 24.4 18 21.6 T30 21.6 T42.4 21.6" fill="none" stroke="#fff" strokeOpacity="0.35" strokeWidth="1.2" />
        <circle cx="13" cy="14.6" r="2.3" fill="none" stroke="#b9c4cd" strokeWidth="1.6" />
        <circle cx="19" cy="14.6" r="2.3" fill="none" stroke="#b9c4cd" strokeWidth="1.6" />
        <path d="M13.8 12.4 L17.4 4.6 M18.2 12.4 L14.6 4.6" stroke="#d3dbe1" strokeWidth="1.7" strokeLinecap="round" />
        <path d="M27 16.4 V9.4" stroke="#b9c4cd" strokeWidth="2.6" strokeLinecap="round" />
        <path d="M25.9 9.6 V5.2 Q28.8 5.6 28.2 9.6Z" fill="#e4eaee" />
        {lit('M32.4 11 H39.4 Q40.4 11 40.4 12 V17 H31.4 V12 Q31.4 11 32.4 11Z', '#fff', '#d6dde2')}
      </>
    ),
    sleep: (
      <>
        {lit('M9 6 H39 Q43 6 43 10 V38 Q43 42 39 42 H9 Q5 42 5 38 V10 Q5 6 9 6Z', '#3b4294', '#272c69')}
        <path d="M35.6 11.4 A7.4 7.4 0 1 0 38.6 22.2 A6.1 6.1 0 1 1 35.6 11.4Z" fill="#ffe2a3" />
        <circle cx="13" cy="13.5" r="1" fill="#fff" />
        <circle cx="20.4" cy="10.8" r="0.7" fill="#fff" opacity="0.8" />
        <circle cx="17.6" cy="19" r="0.7" fill="#fff" opacity="0.8" />
        {lit('M9 26.5 Q9 23.6 12 23.6 H19 Q22 23.6 22 26.5 V31 H9Z', '#fff', '#c9cdf0')}
        {lit('M9 30.4 Q9 28.6 11 28.6 H35 Q39.6 28.6 39.6 33 V37.4 H9Z', '#8f97ea', '#6a72c9')}
        <path d="M9 24 V41 M39.6 33 V41" stroke="#e8c48f" strokeWidth="2.4" strokeLinecap="round" />
      </>
    ),
    handover: (
      <>
        {lit('M10 9 Q10 7 12 7 H36 Q38 7 38 9 V41 Q38 43 36 43 H12 Q10 43 10 41Z', '#8a6a45', '#5f4628')}
        <path d="M13.5 11.5 H34.5 V39.5 H13.5Z" fill="#fff" />
        {lit('M18 5 H30 Q31.5 5 31.5 6.5 V11 H16.5 V6.5 Q16.5 5 18 5Z', steel, '#7e8a96')}
        <rect x="16.5" y="16" width="4" height="4" rx="1" fill="none" stroke="#4f8a3c" strokeWidth="1.2" />
        <path d="M17.3 18 l1.1 1.1 l2 -2.4" fill="none" stroke="#4f8a3c" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="16.5" y="23.5" width="4" height="4" rx="1" fill="none" stroke="#9aa5b1" strokeWidth="1.2" />
        <path d="M23 18 H31.5 M23 25.5 H29.5" stroke="#9aa5b1" strokeWidth="1.6" strokeLinecap="round" />
        {lit('M22 33.5 H32 V30.5 L37.5 35 L32 39.5 V36.5 H22Z', '#5aa041', '#3f7a2c')}
      </>
    ),
  }

  return (
    <svg className="tool-art" width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id={`${uid}s`} cx="0.32" cy="0.25" r="0.85">
          <stop offset="0" stopColor="#fff" stopOpacity="0.55" />
          <stop offset="0.45" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.75" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.2" />
        </radialGradient>
        <linearGradient id={`${uid}g`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffe08a" />
          <stop offset="0.55" stopColor="#f6c445" />
          <stop offset="1" stopColor="#d99a12" />
        </linearGradient>
        <linearGradient id={`${uid}m`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f4f7fa" />
          <stop offset="0.5" stopColor="#c3ccd5" />
          <stop offset="1" stopColor="#8b97a3" />
        </linearGradient>
      </defs>
      <ellipse cx="24" cy="45.4" rx="15" ry="2" fill="#000" opacity="0.1" />
      {art[tool]}
    </svg>
  )
}
