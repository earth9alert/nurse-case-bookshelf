// ตารางเวร · วิดเจ็ตสำหรับแอป Scriptable บน iPhone
// คัดลอกมาจากแอปตู้หนังสือเคส หน้าตารางเวร หัวข้อ "ดูเวรบนหน้าจอมือถือ"
// ในโค้ดมีลิงก์ลับของตารางเวร อย่าส่งต่อให้คนอื่น
//
// The app fills in the two values below when it copies this script (src/utils/widgetScript.ts).
// The feed is api/calendar.ts?format=widget: dates, shift codes, and the shifts' names and colours.

const FEED_URL = '__FEED_URL__'
const SCRIPT_VERSION = Number('__SCRIPT_VERSION__')

const MINUTE = 60e3
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR
/** The roster runs on Thai time, whatever zone the phone is set to */
const THAI = 7 * HOUR

const WEEKDAYS = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.']
const WEEKDAY_HEAD = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส']
const MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']
const MONTHS_FULL = [
  'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
  'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม',
]

// ── Colours: the app's, light and dark ────────────────────────────────────────

const dynamic = (light, dark) => Color.dynamic(new Color(light), new Color(dark))

const C = {
  bg: dynamic('#ffffff', '#1b2531'),
  panel: dynamic('#f4f6f9', '#111821'),
  text: dynamic('#263241', '#e8edf4'),
  muted: dynamic('#738094', '#a1adbd'),
  accent: dynamic('#cf6680', '#e1849b'),
  accentSoft: dynamic('#fcebf0', '#3b2530'),
}

/** Blend a #rrggbb colour toward another */
function mix(hex, toward, amount) {
  const a = parseInt(hex.slice(1), 16)
  const b = parseInt(toward.slice(1), 16)
  return '#' + [16, 8, 0]
    .map((s) => Math.round(((a >> s) & 255) * (1 - amount) + ((b >> s) & 255) * amount))
    .map((n) => n.toString(16).padStart(2, '0'))
    .join('')
}

/** A shift's colour for text: darker on white, lighter on the dark background, so it stays readable */
const ink = (hex) => dynamic(mix(hex, '#000000', 0.35), mix(hex, '#ffffff', 0.35))
const tint = (hex) => Color.dynamic(new Color(hex, 0.15), new Color(hex, 0.24))

// ── Dates, in Thai time ─────────────────────────────────────────────────────

const pad = (n) => String(n).padStart(2, '0')
/** YYYY-MM-DD in Thailand at a moment */
const keyAt = (ms) => new Date(ms + THAI).toISOString().slice(0, 10)
/** The moment a Thai day starts */
const startOf = (key) => Date.parse(key + 'T00:00:00Z') - THAI
const addDays = (key, n) => keyAt(startOf(key) + n * DAY + HOUR)
/** Calendar date of a day key, read with getUTC… */
const dateOf = (key) => new Date(key + 'T00:00:00Z')
const dayLabel = (key) => {
  const d = dateOf(key)
  return `${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`
}
const clock = (ms) => {
  const d = new Date(ms + THAI)
  return `${pad(d.getUTCHours())}.${pad(d.getUTCMinutes())}`
}
/** Shift hours as the roster writes them: 24.00 is midnight at the end of the day, 31 is 07.00 next day */
const hourText = (h) => `${pad(h > 24 ? h - 24 : h)}.00`

// ── The roster ─────────────────────────────────────────────────────────────

const fm = FileManager.local()
const CACHE = fm.joinPath(fm.documentsDirectory(), `shift-widget-${Script.name()}.json`)

/** feed (stale = from the last time it loaded), or a problem to show */
async function load() {
  let problem = 'unreachable'
  try {
    const req = new Request(FEED_URL)
    req.timeoutInterval = 15
    const body = await req.loadString()
    const status = req.response ? req.response.statusCode : 0
    if (status === 200) {
      const feed = JSON.parse(body)
      if (feed && feed.state === 'cancelled') {
        if (fm.fileExists(CACHE)) fm.remove(CACHE)
        return { problem: 'cancelled' }
      }
      if (feed && feed.state === 'active' && feed.days && feed.shifts) {
        feed.loadedAt = Date.now()
        fm.writeString(CACHE, JSON.stringify(feed))
        return { feed, stale: false }
      }
    } else if (status === 404) problem = 'badlink'
    else if (status === 501) problem = 'setup'
  } catch {
    // offline, or the server is down: fall back on the last roster
  }
  if (problem === 'unreachable' && fm.fileExists(CACHE)) {
    try {
      return { feed: JSON.parse(fm.readString(CACHE)), stale: true }
    } catch { /* a broken cache: say it can't load */ }
  }
  return { problem }
}

const PROBLEMS = {
  cancelled: ['ลิงก์นี้ถูกยกเลิกแล้ว', 'คัดลอกโค้ดวิดเจ็ตใหม่จากแอป'],
  badlink: ['โค้ดวิดเจ็ตไม่ครบ', 'คัดลอกโค้ดใหม่จากแอป'],
  setup: ['ยังใช้ไม่ได้', 'ต้องตั้งค่าฐานข้อมูลก่อน (calendar-link.sql)'],
  unreachable: ['โหลดเวรไม่ได้', 'เช็กอินเทอร์เน็ต แล้วรอสักครู่'],
}

/** A day's shifts: names, hours and colour */
function dayInfo(feed, key) {
  const codes = (feed.days[key] || []).filter((c) => feed.shifts[c])
  const defs = codes.map((c) => feed.shifts[c])
  if (!defs.length) return { kind: 'none', defs, name: 'ไม่มีเวร', short: 'ไม่มีเวร', time: '', rowTime: '', color: null }
  if (codes[0] === 'off') {
    return { kind: 'off', defs, name: 'OFF', short: 'OFF', time: 'วันหยุด', rowTime: 'วันหยุด', color: defs[0].color }
  }
  // Back-to-back shifts read as one stretch: เช้า + บ่าย = 07.00–24.00
  const runs = []
  for (const d of defs) {
    const last = runs[runs.length - 1]
    if (last && last.end === d.start) last.end = d.end
    else runs.push({ start: d.start, end: d.end })
  }
  const time = runs.map((r) => `${hourText(r.start)}–${hourText(r.end)}`).join(', ')
  return {
    kind: 'work',
    defs,
    name: defs.length === 1 ? `เวร${defs[0].label}` : defs.map((d) => d.label).join(' + '),
    short: defs.map((d) => d.label).join(' + '),
    time,
    // Two separate stretches don't fit on a row: their start times only
    rowTime: runs.length > 1 ? runs.map((r) => hourText(r.start)).join(' · ') : time,
    color: defs[0].color,
  }
}

/** The night shift of yesterday, while it is still on (ดึก starts at midnight and ends 07.00) */
function nightNow(feed, now) {
  const night = feed.shifts.night
  const yesterday = addDays(keyAt(now), -1)
  if (!night || !(feed.days[yesterday] || []).includes('night')) return null
  return now < startOf(yesterday) + night.end * HOUR ? night : null
}

// ── Drawing ────────────────────────────────────────────────────────────────

const FONTS = {
  regular: (n) => Font.systemFont(n),
  medium: (n) => Font.mediumSystemFont(n),
  semibold: (n) => Font.semiboldSystemFont(n),
  bold: (n) => Font.boldSystemFont(n),
  heavy: (n) => Font.heavySystemFont(n),
}

function text(parent, str, size, weight, color) {
  const t = parent.addText(str)
  t.font = FONTS[weight || 'regular'](size)
  if (color) t.textColor = color
  t.lineLimit = 1
  t.minimumScaleFactor = 0.6
  return t
}

/** Text on a line of its own, kept to the left */
function line(parent, str, size, weight, color) {
  const row = parent.addStack()
  const t = text(row, str, size, weight, color)
  row.addSpacer()
  return t
}

/** The shift's letter in its colour, like on the roster. A set size, so the hours shrink first. */
function chip(parent, def, size) {
  const s = parent.addStack()
  s.size = new Size(def.short.length > 1 ? Math.round(size * 2.7) : size + 8, size + 6)
  s.backgroundColor = tint(def.color)
  s.cornerRadius = 6
  // A stack with a set size centres what is in it
  s.centerAlignContent()
  text(s, def.short, size, 'bold', ink(def.color))
  return s
}

/** A day's shift letters side by side */
function chips(row, info, size) {
  for (const d of info.defs) {
    chip(row, d, size)
    row.addSpacer(3)
  }
}

/** วันนี้ / พรุ่งนี้ in a tinted card */
function dayCard(parent, feed, key, title, now, big) {
  const info = dayInfo(feed, key)
  const card = parent.addStack()
  card.layoutVertically()
  card.cornerRadius = 14
  card.setPadding(8, 11, 8, 11)
  card.backgroundColor = info.color ? tint(info.color) : C.panel
  const top = card.addStack()
  top.centerAlignContent()
  text(top, title, 12, 'bold', info.color ? ink(info.color) : C.accent)
  top.addSpacer()
  text(top, dayLabel(key), 11, 'medium', C.muted)
  card.addSpacer(big ? 3 : 2)
  line(card, big ? info.name : info.short, big ? (info.defs.length > 1 ? 18 : 21) : 17, 'heavy',
    info.color ? ink(info.color) : C.text)
  if (info.time) line(card, info.time, big ? 13 : 12, 'semibold', C.text)
  const night = now && nightNow(feed, now)
  if (night) {
    card.addSpacer(3)
    line(card, `อยู่เวรดึก ถึง ${hourText(night.end)}`, 11, 'semibold', ink(night.color))
  }
  return card
}

/** One day on a line: date, shift letters, hours */
function dayRow(parent, feed, key, tomorrow, size) {
  const info = dayInfo(feed, key)
  const row = parent.addStack()
  row.centerAlignContent()
  const when = row.addStack()
  when.size = new Size(Math.round(size * 3.8), 0)
  text(when, key === tomorrow ? 'พรุ่งนี้' : dayLabel(key).replace(/ [^ ]+$/, ''), size, 'medium',
    key === tomorrow ? C.accent : C.muted)
  when.addSpacer()
  if (!info.defs.length) {
    text(row, '–', size, 'regular', C.muted)
  } else {
    chips(row, info, size - 1)
    row.addSpacer(3)
    text(row, info.rowTime, size, 'medium', C.text)
  }
  row.addSpacer()
  return row
}

/** A quiet line at the bottom when the roster is old or the widget has a newer copy */
function footnote(parent, result, size, compact) {
  const at = result.feed.loadedAt
  let note = ''
  if (result.stale) {
    note = compact
      ? `ออฟไลน์ · เวรเมื่อ ${keyAt(at) === keyAt(Date.now()) ? clock(at) : dayLabel(keyAt(at))}`
      : `ออฟไลน์ · เวรเมื่อ ${dayLabel(keyAt(at))} ${clock(at)}`
  } else if (result.feed.script > SCRIPT_VERSION) note = compact ? 'มีวิดเจ็ตรุ่นใหม่ในแอป' : 'มีวิดเจ็ตรุ่นใหม่ คัดลอกโค้ดใหม่จากแอป'
  if (!note) return
  parent.addSpacer(3)
  line(parent, note, size, 'semibold', C.accent)
}

function small(w, result, now) {
  const { feed } = result
  const today = keyAt(now)
  w.setPadding(12, 12, 12, 12)
  dayCard(w, feed, today, 'วันนี้', now, true)
  w.addSpacer()
  const tomorrow = addDays(today, 1)
  const next = dayInfo(feed, tomorrow)
  // While on a night shift the card has an extra line: tomorrow goes on one line
  const tight = Boolean(nightNow(feed, now)) || result.stale || feed.script > SCRIPT_VERSION
  const row = w.addStack()
  row.centerAlignContent()
  text(row, 'พรุ่งนี้', 11, 'semibold', C.accent)
  if (!tight) {
    row.addSpacer(4)
    text(row, dayLabel(tomorrow), 11, 'medium', C.muted)
    row.addSpacer()
    w.addSpacer(2)
  } else row.addSpacer(5)
  const shifts = tight ? row : w.addStack()
  shifts.centerAlignContent()
  if (next.defs.length) {
    chips(shifts, next, 11)
    if (!tight) {
      shifts.addSpacer(2)
      text(shifts, next.rowTime, 12, 'medium', C.text)
    }
  } else text(shifts, 'ไม่มีเวร', 12, 'medium', C.muted)
  shifts.addSpacer()
  footnote(w, result, 9, true)
}

function medium(w, result, now) {
  const { feed } = result
  const today = keyAt(now)
  const tomorrow = addDays(today, 1)
  w.setPadding(12, 12, 12, 14)
  const body = w.addStack()
  const left = body.addStack()
  left.layoutVertically()
  left.size = new Size(132, 0)
  dayCard(left, feed, today, 'วันนี้', now, true)
  left.addSpacer()
  body.addSpacer(12)
  const right = body.addStack()
  right.layoutVertically()
  right.spacing = 5
  for (let i = 1; i <= 5; i++) dayRow(right, feed, addDays(today, i), tomorrow, 12)
  right.addSpacer()
  footnote(w, result, 9, false)
}

function large(w, result, now) {
  const { feed } = result
  const today = keyAt(now)
  const tomorrow = addDays(today, 1)
  const t = dateOf(today)
  w.setPadding(14, 14, 12, 14)

  const head = w.addStack()
  head.centerAlignContent()
  text(head, 'ตารางเวร', 16, 'heavy', C.accent)
  head.addSpacer()
  text(head, `${MONTHS_FULL[t.getUTCMonth()]} ${t.getUTCFullYear() + 543}`, 13, 'semibold', C.muted)
  w.addSpacer(8)

  const cards = w.addStack()
  cards.spacing = 8
  dayCard(cards, feed, today, 'วันนี้', now, false)
  dayCard(cards, feed, tomorrow, 'พรุ่งนี้', null, false)
  w.addSpacer(10)

  // Five weeks from this week's Sunday, like the roster in the app
  const first = addDays(today, -t.getUTCDay())
  const grid = w.addStack()
  grid.layoutVertically()
  grid.spacing = 2
  const headRow = grid.addStack()
  WEEKDAY_HEAD.forEach((name, i) => {
    const cell = headRow.addStack()
    cell.size = new Size(34, 13)
    cell.centerAlignContent()
    text(cell, name, 10, 'semibold', i === 0 ? C.accent : C.muted)
    if (i < 6) headRow.addSpacer()
  })
  for (let week = 0; week < 5; week++) {
    const row = grid.addStack()
    for (let i = 0; i < 7; i++) {
      const key = addDays(first, week * 7 + i)
      calendarCell(row, feed, key, today)
      if (i < 6) row.addSpacer()
    }
  }
  w.addSpacer()
  footnote(w, result, 9, false)
}

function calendarCell(row, feed, key, today) {
  const info = dayInfo(feed, key)
  const d = dateOf(key)
  const cell = row.addStack()
  cell.layoutVertically()
  cell.size = new Size(34, 30)
  cell.cornerRadius = 8
  if (key === today) cell.backgroundColor = C.accentSoft
  else if (info.color) cell.backgroundColor = tint(info.color)
  const past = key < today
  const top = cell.addStack()
  top.addSpacer()
  const day = d.getUTCDate()
  const num = text(top, day === 1 ? `1 ${MONTHS[d.getUTCMonth()]}` : String(day), day === 1 ? 9 : 11,
    key === today ? 'heavy' : 'medium', key === today ? C.accent : C.text)
  if (past) num.textOpacity = 0.45
  top.addSpacer()
  const mark = cell.addStack()
  mark.addSpacer()
  if (info.defs.length) {
    const marks = info.defs.map((x) => x.short).join('·')
    const m = text(mark, marks, info.kind === 'off' ? 9 : [12, 12, 10, 8][info.defs.length] || 8, 'heavy', ink(info.color))
    if (past) m.textOpacity = 0.45
  } else text(mark, ' ', 12, 'regular', C.muted)
  mark.addSpacer()
}

// Lock screen: the system tints these, so only shapes and weights matter

function rectangular(w, result, now) {
  const { feed } = result
  const today = keyAt(now)
  const info = dayInfo(feed, today)
  const night = nightNow(feed, now)
  const next = dayInfo(feed, addDays(today, 1))
  w.setPadding(0, 2, 0, 2)
  if (night) {
    line(w, 'ตอนนี้ เวรดึก', 15, 'heavy')
    line(w, `ถึง ${hourText(night.end)} · วันนี้ ${info.short}`, 13, 'medium')
  } else {
    line(w, `วันนี้ ${info.name}`, 15, 'heavy')
    line(w, info.kind === 'work' ? info.time : dayLabel(today), 13, 'medium')
  }
  const t = line(w, `พรุ่งนี้ ${next.short}`, 13, 'medium')
  t.textOpacity = 0.7
}

function circular(w, result, now) {
  const { feed } = result
  const info = dayInfo(feed, keyAt(now))
  const night = nightNow(feed, now)
  w.addAccessoryWidgetBackground = true
  w.setPadding(4, 4, 4, 4)
  const top = w.addStack()
  top.addSpacer()
  const label = text(top, night ? 'ตอนนี้' : 'วันนี้', 10, 'semibold')
  label.textOpacity = 0.75
  top.addSpacer()
  const mid = w.addStack()
  mid.addSpacer()
  const mark = night ? night.short : info.defs.length ? info.defs.map((x) => x.short).join('·') : '–'
  text(mid, mark, mark.length > 1 ? 15 : 22, 'heavy')
  mid.addSpacer()
}

function inline(w, result, now) {
  const { feed } = result
  const today = keyAt(now)
  const info = dayInfo(feed, today)
  const night = nightNow(feed, now)
  if (night) w.addText(`อยู่เวรดึก ถึง ${hourText(night.end)}`)
  else if (info.kind === 'work') w.addText(`${info.name} ${info.time}`)
  else w.addText(`วันนี้ ${info.short} · พรุ่งนี้ ${dayInfo(feed, addDays(today, 1)).short}`)
}

function problemWidget(w, family, problem) {
  const [title, detail] = PROBLEMS[problem] || PROBLEMS.unreachable
  if (family === 'accessoryInline') {
    w.addText(`ตารางเวร: ${title}`)
    return
  }
  if (family === 'accessoryCircular') {
    w.addAccessoryWidgetBackground = true
    const row = w.addStack()
    row.addSpacer()
    text(row, '!', 22, 'heavy')
    row.addSpacer()
    return
  }
  if (family === 'accessoryRectangular') {
    line(w, 'ตารางเวร', 15, 'heavy')
    line(w, title, 13, 'medium')
    return
  }
  w.setPadding(14, 14, 14, 14)
  line(w, 'ตารางเวร', 15, 'heavy', C.accent)
  w.addSpacer(6)
  const t = line(w, title, 15, 'bold', C.text)
  t.lineLimit = 2
  w.addSpacer(2)
  const d = line(w, detail, 12, 'medium', C.muted)
  d.lineLimit = 3
  w.addSpacer()
}

const LAYOUTS = {
  small, medium, large, extraLarge: large, extraLargePortrait: large,
  accessoryRectangular: rectangular, accessoryCircular: circular, accessoryInline: inline,
}

// ── Run ────────────────────────────────────────────────────────────────────

const now = Date.now()
// Opened in the app (or by tapping the widget): show the big one
const family = config.widgetFamily || 'large'
const result = await load()
const widget = new ListWidget()
if (!family.startsWith('accessory')) widget.backgroundColor = C.bg
if (result.feed) (LAYOUTS[family] || large)(widget, result, now)
else problemWidget(widget, family, result.problem)

// Look again in half an hour, at midnight (a new day), and when a night shift ends
let refresh = now + 30 * MINUTE
refresh = Math.min(refresh, startOf(addDays(keyAt(now), 1)) + MINUTE)
const night = result.feed && nightNow(result.feed, now)
if (night) refresh = Math.min(refresh, startOf(addDays(keyAt(now), -1)) + night.end * HOUR + MINUTE)
widget.refreshAfterDate = new Date(refresh)

if (config.runsInWidget) Script.setWidget(widget)
else await widget.presentLarge()
Script.complete()
