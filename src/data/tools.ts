import type { CSSProperties } from 'react'

export type ToolId =
  | 'count' | 'instruments' | 'surgeons' | 'license' | 'anatomy' | 'workout' | 'money' | 'year'
  | 'shifts' | 'weather' | 'report' | 'scope' | 'safety' | 'prep' | 'sutures' | 'experience' | 'handover'

/** Each tool's colour, taken from its picture: tints its tile, its page and its empty state */
export const TOOL_TONE: Record<ToolId, string> = {
  count: '#c9773d',
  instruments: '#5f7fa6',
  surgeons: '#2f9a76',
  license: '#6b5bd6',
  anatomy: '#d9566b',
  workout: '#ec7a2c',
  money: '#e0708f',
  year: '#9b59b6',
  shifts: '#d76d87',
  weather: '#3b8fd9',
  report: '#d64545',
  scope: '#17938f',
  safety: '#2b7a9e',
  prep: '#c2577f',
  sutures: '#a0569c',
  experience: '#b8862f',
  handover: '#4f8a3c',
}

/** Sets --tool for one tool's tile or page */
export const toolStyle = (id: ToolId) => ({ '--tool': TOOL_TONE[id] }) as CSSProperties
