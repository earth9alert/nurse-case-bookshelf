import { SHOWN_AT, accentOf, LOOKS } from '../season/looks'
import type { LookId } from '../season/calendar'
import type { MarkTone, PictureDay, RosterPicture } from './rosterPicture'
import type { ShiftCode } from './shifts'

/**
 * Draws the picture of a month's roster (rosterPicture.ts) on a canvas, with the month's own scene
 * from the season pictures along the top. Always in the light colours: it is looked at in a chat.
 */

/** The shift colours of the roster page in light mode (styles/roster.css) */
export const SHIFT_COLORS: Record<ShiftCode, { fill: string; ink: string; edge: string }> = {
  morning: { fill: '#ffd37d', ink: '#573800', edge: '#b97d0b' },
  afternoon: { fill: '#f4957a', ink: '#4b1507', edge: '#c04e2e' },
  night: { fill: '#4853ad', ink: '#ffffff', edge: '#4853ad' },
  off: { fill: '#d3ecdf', ink: '#1d6143', edge: '#3fa77a' },
}
/** Standby is written on white, in a shade that can be read there */
const STANDBY_INK: Record<ShiftCode, string> = { morning: '#7d5608', afternoon: '#9a3a1f', night: '#3b468f', off: '#1d6143' }
const MARK_COLORS: Record<MarkTone, string> = {
  holiday: '#b3261e', team: '#5f6b7f', pr: '#9a5510', duty: '#a8432b', swap: '#1c7f98',
  morning: STANDBY_INK.morning, afternoon: STANDBY_INK.afternoon, night: STANDBY_INK.night,
}
const TEXT = '#263241', MUTED = '#5f6b7f', RULE = '#dfe5ec', RED = '#b3261e'

/** A picture for each month of the year, by what Thailand has on or in bloom */
export const MONTH_LOOKS: LookId[] = [
  'newyear', 'valentine', 'trumpet', 'songkran', 'flame', 'rice', 'krachiao', 'mother', 'lotus', 'goldrice', 'krathong', 'christmas',
]

// Sizes in the picture's own units: 1080 across, drawn at 1.5 so it stays sharp when zoomed
const WIDTH = 1080, DENSITY = 1.5
const SIDE = 36, CELL = (WIDTH - SIDE * 2) / 7
const HEAD = 372, LAND = 215
const WEEKDAYS_H = 62
const DATE_H = 52, LINE_H = 44, LINES_H = LINE_H * 3, MARK_H = 31, WEEK_PAD = 14
const TOTALS_H = 142, NOTE_H = 38, FOOT = 40
const WEEKDAYS = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัส', 'ศุกร์', 'เสาร์']
/** The moment of the scene that is kept, as in SeasonScene */
const STILL = 2.55

const FAMILY = 'Sarabun, "IBM Plex Sans Thai", system-ui, sans-serif'
type Ctx = CanvasRenderingContext2D
type Weight = 500 | 600 | 700

/** The page's font, in every weight and alphabet used; whatever the device has when it can't be fetched */
async function fontsReady(): Promise<void> {
  const all = ([500, 600, 700] as Weight[]).map((w) => document.fonts.load(`${w} 40px Sarabun`, 'ตารางเวร OFF 0123–·'))
  await Promise.race([Promise.allSettled(all), new Promise((r) => setTimeout(r, 2500))])
}

function box(c: Ctx, x: number, y: number, w: number, h: number, top: number, bottom = top) {
  c.beginPath()
  c.moveTo(x + top, y)
  c.arcTo(x + w, y, x + w, y + h, top)
  c.arcTo(x + w, y + h, x, y + h, bottom)
  c.arcTo(x, y + h, x, y, bottom)
  c.arcTo(x, y, x + w, y, top)
  c.closePath()
}

/** Words with their middle at y; smaller when they would not fit in `max` */
function write(c: Ctx, text: string, x: number, y: number, size: number, weight: Weight, color: string, align: CanvasTextAlign = 'left', max = Infinity) {
  let s = size
  const width = () => { c.font = `${weight} ${s}px ${FAMILY}`; return c.measureText(text).width }
  while (width() > max && s > size * 0.6) s -= 1
  c.fillStyle = color
  c.textAlign = align
  c.fillText(text, x, y + s * 0.33)
}

/** The marks under a day in lines that fit its width; the holiday has the first to itself */
function markLines(c: Ctx, day: PictureDay): PictureDay['marks'][] {
  c.font = `600 23px ${FAMILY}`
  const lines: PictureDay['marks'][] = []
  let used = 0
  for (const mark of day.marks) {
    const w = c.measureText(mark.text).width, last = lines[lines.length - 1]
    if (last && last[0].tone !== 'holiday' && used + 10 + w <= CELL - 8) { last.push(mark); used += 10 + w } else { lines.push([mark]); used = w }
  }
  return lines
}

function drawDay(c: Ctx, day: PictureDay, marks: PictureDay['marks'][], x: number, y: number) {
  const mid = x + CELL / 2, left = x + 6, w = CELL - 12
  write(c, String(day.date), mid, y + DATE_H / 2 + 2, 32, 700, day.holiday ? RED : TEXT, 'center')
  const top = y + DATE_H
  if (day.off) {
    const { fill, ink } = SHIFT_COLORS.off, h = day.off.lines * LINE_H
    c.fillStyle = fill
    box(c, left, top, w, h, 12)
    c.fill()
    write(c, day.off.text, mid, top + h / 2, 27, 700, ink, 'center', w - 10)
  }
  day.lines.forEach((line, i) => {
    if (!line) return
    const { fill, ink, edge } = SHIFT_COLORS[line.code], ly = top + i * LINE_H
    if (line.kind === 'work') {
      c.fillStyle = fill
      box(c, left, ly, w, LINE_H, line.joinsUp ? 0 : 12, line.joinsDown ? 0 : 12)
      c.fill()
      write(c, line.text, mid, ly + LINE_H / 2, 27, 700, ink, 'center', w - 10)
    } else {
      c.strokeStyle = edge
      c.lineWidth = 2.5
      box(c, left + 1.25, ly + 3.25, w - 2.5, LINE_H - 6.5, 10)
      c.stroke()
      write(c, line.text, mid, ly + LINE_H / 2, 23, 600, STANDBY_INK[line.code], 'center', w - 14)
    }
  })
  marks.forEach((line, i) => {
    c.font = `600 23px ${FAMILY}`
    const widths = line.map((m) => c.measureText(m.text).width)
    let at = mid - (widths.reduce((a, b) => a + b, 0) + 10 * (line.length - 1)) / 2
    line.forEach((m, j) => {
      write(c, m.text, line.length === 1 ? mid : at, top + LINES_H + 6 + MARK_H * (i + 0.5), 23, 600, MARK_COLORS[m.tone], line.length === 1 ? 'center' : 'left', CELL - 6)
      at += widths[j] + 10
    })
  })
}

/** The scene along the top; gives the colour of words on it */
async function drawScene(c: Ctx, look: LookId, date: Date): Promise<string> {
  const { viewOf, setUp, paint } = await import('../season/scenes')
  const view = viewOf(look, { width: WIDTH, height: HEAD, land: LAND, phase: SHOWN_AT[look] ?? 'day', dark: false, moon: 0.5, wet: false, date })
  const canvas = document.createElement('canvas'), on = setUp(canvas, view, DENSITY)
  const { stage, actors } = paint(on, look, view)
  for (const act of actors) act(on, STILL)
  c.drawImage(canvas, 0, 0, WIDTH, HEAD)
  canvas.width = 0 // iPhones keep little room for canvases: give it back now
  return stage.sky.ink
}

async function drawHead(c: Ctx, picture: RosterPicture, look: LookId | null, date: Date, accent: Record<string, string>) {
  // A plain band where the pictures are turned off, or can't be loaded
  c.fillStyle = accent['--brand']
  c.fillRect(0, 0, WIDTH, HEAD)
  const ink = look ? await drawScene(c, look, date).catch(() => '#ffffff') : '#ffffff'
  if (ink === '#ffffff') { c.shadowColor = 'rgba(8,12,34,0.45)'; c.shadowBlur = 21; c.shadowOffsetY = 1.5 }
  write(c, picture.title, SIDE + 6, 72, 74, 700, ink, 'left', WIDTH - SIDE * 2)
  write(c, picture.owner, SIDE + 8, 142, 36, 600, ink, 'left', WIDTH - SIDE * 2)
  c.shadowColor = 'transparent'
  c.shadowBlur = c.shadowOffsetY = 0
}

/** `look`: the scene along the top; null for none */
export async function drawRoster(picture: RosterPicture, month: Date, look: LookId | null): Promise<Blob> {
  await fontsReady()
  const canvas = document.createElement('canvas')
  const c = canvas.getContext('2d')
  if (!c) throw new Error('วาดรูปในเบราว์เซอร์นี้ไม่ได้')

  const weeks = picture.weeks.map((days) => {
    const marks = days.map((d) => (d ? markLines(c, d) : []))
    const most = Math.max(...marks.map((m) => m.length))
    return { days, marks, height: DATE_H + LINES_H + WEEK_PAD + (most ? most * MARK_H + 4 : 0) }
  })
  const grid = weeks.reduce((sum, w) => sum + w.height, 0)
  const footer = 24 + (picture.totals.length ? TOTALS_H : 0) + (picture.notes.length + 1) * NOTE_H + FOOT
  const height = Math.ceil(HEAD + WEEKDAYS_H + grid + footer)
  canvas.width = WIDTH * DENSITY
  canvas.height = height * DENSITY
  c.scale(DENSITY, DENSITY)
  c.fillStyle = '#ffffff'
  c.fillRect(0, 0, WIDTH, height)

  const tone = look ? LOOKS[look] : { hue: 6, chroma: 0.135 }
  const accent = accentOf(tone.hue, tone.chroma, false)
  await drawHead(c, picture, look, month, accent)

  // Saturday and Sunday stand on a tint, down the whole month
  const weekend = (i: number) => i === 0 || i === 6
  let y = HEAD
  c.fillStyle = accent['--accent-soft']
  for (const i of [0, 6]) c.fillRect(SIDE + i * CELL, y, CELL, WEEKDAYS_H + grid)
  WEEKDAYS.forEach((name, i) => write(c, name, SIDE + (i + 0.5) * CELL, y + WEEKDAYS_H / 2 + 2, 26, 700, weekend(i) ? accent['--accent-dark'] : MUTED, 'center'))
  y += WEEKDAYS_H
  for (const week of weeks) {
    c.fillStyle = RULE
    c.fillRect(SIDE, y, WIDTH - SIDE * 2, 2)
    week.days.forEach((day, i) => { if (day) drawDay(c, day, week.marks[i], SIDE + i * CELL, y) })
    y += week.height
  }
  c.fillStyle = RULE
  c.fillRect(SIDE, y, WIDTH - SIDE * 2, 2)
  y += 24

  const column = (WIDTH - SIDE * 2) / 4
  picture.totals.forEach((t, i) => {
    const x = SIDE + 6 + i * column, { fill, ink } = SHIFT_COLORS[t.code]
    c.fillStyle = fill
    box(c, x, y + 8, 88, 48, 12)
    c.fill()
    write(c, t.label, x + 44, y + 32, 27, 700, ink, 'center', 78)
    write(c, t.count, x + 102, y + 32, 32, 700, TEXT, 'left', column - 112)
    write(c, t.about, x, y + 86, 25, 500, MUTED, 'left', column - 12)
  })
  if (picture.totals.length) y += TOTALS_H
  for (const note of picture.notes) {
    write(c, note, SIDE + 6, y + NOTE_H / 2, 25, 500, MUTED, 'left', WIDTH - SIDE * 2 - 12)
    y += NOTE_H
  }
  write(c, picture.stamp, SIDE + 6, y + NOTE_H / 2, 25, 500, MUTED)

  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'))
  canvas.width = 0
  if (!blob) throw new Error('สร้างไฟล์รูปไม่ได้')
  return blob
}
