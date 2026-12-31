import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { ErrorBoundary } from './components/ErrorBoundary'
import { ConfirmDialog } from './components/ConfirmDialog'
import { Bookshelf } from './components/Bookshelf'
import { CaseReader } from './components/CaseReader'
import { BackupRestore } from './components/BackupRestore'
import { CategoryLobby } from './components/CategoryLobby'
import { SearchBar } from './components/SearchBar'
import { SearchContent } from './components/SearchContent'
import { RecentCasesPanel } from './components/RecentCasesPanel'
import { FavoriteCasesPanel } from './components/FavoriteCasesPanel'
import { SyncBadge } from './components/SyncBadge'
import { Toast, type ToastState } from './components/Toast'
import { useCases } from './hooks/useCases'
import { useCategories } from './hooks/useCategories'
import { useDarkMode } from './hooks/useDarkMode'
import { useRecentCases } from './hooks/useRecentCases'
import { checkBucketStatus } from './utils/imageStorage'
import { isSupabaseEnabled } from './hooks/useSupabase'
import type { Category, SurgicalCase } from './types/case'
import { SECTIONS, UNCATEGORIZED_ID } from './types/case'
import './App.css'
import './styles/polish.css'
import './styles/season.css'
import './styles/ourDays.css'
import { runViewTransition, type NavDirection } from './utils/viewTransition'
import { lazyPage, preloadWhenIdle } from './utils/lazyPage'
import { LobbyHero } from './components/LobbyHero'
import { AppLogo, Icon } from './components/Icon'
import { loadReadCounts, TOTAL_SECTIONS } from './utils/readProgress'
import { buildDeck, shuffle, type Flashcard } from './utils/flashcardDeck'
import { STUDY_DOC_KEY, STUDY_STORAGE_KEY, answered, mergeMemory, parseMemory, pickCards } from './utils/studyMemory'
import { useDueCards } from './hooks/useDueCards'
import { useToday } from './hooks/useToday'
import { loadStudyStreak } from './utils/studyStreak'
import { Flashcards } from './components/Flashcards'
import { ShiftTodayCard } from './components/ShiftTodayCard'
import { ShiftSchedule } from './components/ShiftSchedule'
import { WeatherCard } from './components/WeatherCard'
import { PaydayCard } from './components/PaydayCard'
import { AquariumCard } from './components/AquariumCard'
import { AQUARIUM_DOC_KEY, AQUARIUM_STORAGE_KEY, mergeAquarium, parseAquarium } from './utils/aquarium'
import { useWeather } from './hooks/useWeather'
import { MONEY_DOC_KEY, MONEY_STORAGE_KEY, parseMoney } from './utils/money'
import { EXPERIENCE_DOC_KEY, EXPERIENCE_STORAGE_KEY, parseExperience } from './utils/experience'
import { HANDOVER_DOC_KEY, HANDOVER_STORAGE_KEY, parseHandover } from './utils/handover'
import { useShifts } from './hooks/useShifts'
import { useCloudDoc } from './hooks/useCloudDoc'
import { SWEET_DOC_KEY, SWEET_SETTINGS_EVENT, SWEET_STORAGE_KEY, parseSweet } from './utils/sweet'
import { SweetContext } from './utils/sweetContext'
import { SweetSettings } from './components/SweetSettings'
import { OurDaysSettings } from './components/OurDaysSettings'
import { LetterDialog } from './components/LetterDialog'
import {
  lettersOn, mergeOurDays, openLetter, OUR_DAYS_DOC_KEY, OUR_DAYS_EVENT, OUR_DAYS_STORAGE_KEY, parseOurDays, type Letter,
} from './utils/ourDays'
import { SeasonSettings } from './components/SeasonSettings'
import { SEASON_SETTINGS_EVENT, useSeason } from './hooks/useSeason'
import { parseSurgeons, SURGEONS_DOC_KEY, SURGEONS_STORAGE_KEY } from './utils/surgeons'
import {
  countItemsFrom, instrumentCards, INSTRUMENTS_DOC_KEY, INSTRUMENTS_STORAGE_KEY, parseInstrumentSets,
  type InstrumentSet,
} from './utils/instruments'
import { LICENSE_DOC_KEY, LICENSE_STORAGE_KEY, licenseAlert, parseLicense } from './utils/license'
import { WORKOUT_DOC_KEY, WORKOUT_STORAGE_KEY, parseWorkoutDoc, totalMinutes, weekPlan, weekStart } from './utils/workout'
import type { CountPreset } from './components/CountSheet'
import { dayKey } from './utils/shifts'
import type { CaseOption } from './components/DayCasesPicker'
import './styles/refresh.css'
import './styles/refresh-v2.css'
import './styles/refresh-v3.css'
import './styles/features.css'
import './styles/shifts.css'
import './styles/roster.css'
import './styles/tools.css'
import './styles/weather.css'
import './styles/money.css'
import './styles/aquarium.css'
import './styles/sleep.css'
import './styles/knots.css'
import './styles/tray.css'
import './styles/positions.css'
import './styles/anatomy.css'
import './styles/art.css'
import './styles/scope.css'
import './styles/notes.css'
import './styles/search.css'
import './styles/nav.css'
import './styles/friends.css'
import './styles/touch.css'
import { ToolArt } from './components/ToolArt'
import { ToolGrid } from './components/ToolGrid'
import { ToolsSheet } from './components/ToolsSheet'
import { BottomNav, type NavTab } from './components/BottomNav'
import { HOME_TOOLS, toolStyle, type ToolId } from './data/tools'
import { NEW_CASE, listDrafts, loadDraft } from './utils/caseDraft'
import { matchesWords, queryWords, type SearchHit } from './utils/search'
import type { SystemId } from './data/anatomy'
import { RecheckPill } from './components/RecheckPill'
import { SoundPill } from './components/SoundPill'
import { POSITION_NOTES_DOC_KEY, POSITION_NOTES_STORAGE_KEY, parsePositionNotes } from './utils/positionNotes'
import { isModel, parseTable, TABLE_DOC_KEY, TABLE_STORAGE_KEY } from './utils/table'
import { ANATOMY_NOTES_DOC_KEY, ANATOMY_NOTES_STORAGE_KEY, parseAnatomyNotes } from './utils/anatomyNotes'
import { SCOPE_LOG_DOC_KEY, SCOPE_LOG_KEY, mergeScopeLog, parseScopeLog } from './data/scopeLog'

// Heavy, rarely-opened screens are split out of the initial bundle, then fetched in idle moments
const CaseEditor = lazyPage(() => import('./components/CaseEditor').then((m) => m.CaseEditor))
const CategoryEditor = lazyPage(() => import('./components/CategoryEditor').then((m) => m.CategoryEditor))
const YearSummary = lazyPage(() => import('./components/YearSummary').then((m) => m.YearSummary))
const SurgeonNotes = lazyPage(() => import('./components/SurgeonNotes').then((m) => m.SurgeonNotes))
const MonthReport = lazyPage(() => import('./components/MonthReport').then((m) => m.MonthReport))
const CountSheet = lazyPage(() => import('./components/CountSheet').then((m) => m.CountSheet))
const CasePrintView = lazyPage(() => import('./components/CasePrintView').then((m) => m.CasePrintView))
const InstrumentSets = lazyPage(() => import('./components/InstrumentSets').then((m) => m.InstrumentSets))
const LicenseTracker = lazyPage(() => import('./components/LicenseTracker').then((m) => m.LicenseTracker))
const WorkoutPlanner = lazyPage(() => import('./components/WorkoutPlanner').then((m) => m.WorkoutPlanner))
const MoneyPage = lazyPage(() => import('./components/MoneyPage').then((m) => m.MoneyPage))
const WeatherPage = lazyPage(() => import('./components/WeatherPage').then((m) => m.WeatherPage))
const AnatomyPage = lazyPage(() => import('./components/AnatomyPage').then((m) => m.AnatomyPage))
const ScopeHelper = lazyPage(() => import('./components/ScopeHelper').then((m) => m.ScopeHelper))
const CasePrep = lazyPage(() => import('./components/CasePrep').then((m) => m.CasePrep))
const SafetyChecklist = lazyPage(() => import('./components/SafetyChecklist').then((m) => m.SafetyChecklist))
const SutureGuide = lazyPage(() => import('./components/SutureGuide').then((m) => m.SutureGuide))
const PositionGuide = lazyPage(() => import('./components/PositionGuide').then((m) => m.PositionGuide))
const ExperienceLog = lazyPage(() => import('./components/ExperienceLog').then((m) => m.ExperienceLog))
const HandoverNotes = lazyPage(() => import('./components/HandoverNotes').then((m) => m.HandoverNotes))
const TablePage = lazyPage(() => import('./components/TablePage').then((m) => m.TablePage))
const SleepPage = lazyPage(() => import('./components/SleepPage').then((m) => m.SleepPage))
const AquariumPage = lazyPage(() => import('./components/AquariumPage').then((m) => m.AquariumPage))
/** Fetch order: the tools on the home screen first, the editors last */
const PRELOAD_PAGES = [
  CasePrep, SafetyChecklist, HandoverNotes, SutureGuide, PositionGuide, ExperienceLog, ScopeHelper, AnatomyPage, CountSheet, InstrumentSets, TablePage, SurgeonNotes, LicenseTracker, WorkoutPlanner,
  MoneyPage, SleepPage, WeatherPage, AquariumPage, YearSummary, MonthReport, CaseEditor, CategoryEditor, CasePrintView,
]

type View =
  | 'lobby' | 'room' | 'read' | 'edit' | 'editCategory' | 'print' | 'shifts' | 'year' | 'surgeons' | 'count' | 'report'
  | 'instruments' | 'license' | 'workout' | 'weather' | 'money' | 'anatomy' | 'scope' | 'safety' | 'prep'
  | 'sutures' | 'experience' | 'handover' | 'aquarium' | 'positions' | 'sleep' | 'mayo'

/** Screens that just go back on Escape */
const ESCAPE_BACK: View[] = ['room', 'print', 'shifts', 'year', 'surgeons', 'count', 'report', 'instruments', 'license', 'workout', 'weather', 'money', 'anatomy', 'scope', 'safety', 'prep', 'sutures', 'experience', 'handover', 'aquarium', 'positions', 'sleep', 'mayo']

/** Full-screen work: no bottom bar */
const NO_NAV: View[] = ['read', 'edit', 'editCategory', 'print']

/** Page titles of the tool screens (the rest show the app name or the room) */
const VIEW_TITLES: Partial<Record<View, string>> = {
  shifts: 'ตารางเวร',
  year: 'สรุปรายปี',
  surgeons: 'โน้ตหมอ',
  count: 'นับของ',
  report: 'ใบสรุปเบิก OT',
  instruments: 'เซ็ตเครื่องมือ',
  license: 'ใบประกอบ',
  workout: 'วิ่งลู่',
  weather: 'พยากรณ์อากาศ',
  money: 'เงินเดือนนี้',
  anatomy: 'กายวิภาค',
  scope: 'ช่วยส่องกล้อง',
  safety: 'เช็กลิสต์ผ่าตัด',
  prep: 'เตรียมเคส',
  sutures: 'ไหมและเข็ม',
  experience: 'ประสบการณ์',
  handover: 'ส่งเวร',
  aquarium: 'ตู้ปลา',
  positions: 'จัดท่าผู้ป่วย',
  sleep: 'แผนนอน',
  mayo: 'โต๊ะเครื่องมือ',
}

/** The picture and colour each tool screen wears */
const VIEW_TOOL: Partial<Record<View, ToolId>> = {
  shifts: 'shifts', year: 'year', surgeons: 'surgeons', count: 'count', report: 'report',
  instruments: 'instruments', license: 'license', workout: 'workout', weather: 'weather',
  money: 'money', anatomy: 'anatomy', scope: 'scope', safety: 'safety', prep: 'prep',
  sutures: 'sutures', experience: 'experience', handover: 'handover', aquarium: 'aquarium', positions: 'positions', sleep: 'sleep', mayo: 'mayo',
}
type SortMode = 'manual' | 'updated' | 'title'

const SORT_KEY = 'nurse-bookshelf-room-sort'

/** On the toast about a draft that was kept */
const RESUME_LABEL = 'เขียนต่อ'

/** Flashcards in one sitting; the rest stay due */
const MAX_SESSION = 30

interface ConfirmState {
  isOpen: boolean
  title: string
  message: string
  confirmText?: string
  onConfirm: () => void
  variant?: 'danger' | 'warning' | 'info'
}

const CLOSED_CONFIRM: ConfirmState = { isOpen: false, title: '', message: '', onConfirm: () => {} }

function loadSort(): SortMode {
  try {
    const v = localStorage.getItem(SORT_KEY)
    if (v === 'manual' || v === 'updated' || v === 'title') return v
  } catch { /* ignore */ }
  return 'manual'
}

/** "5/8" while reading, a green check once every section has been read */
function ReadBadge({ count }: { count: number }) {
  if (count <= 0) return null
  const done = count >= TOTAL_SECTIONS
  return (
    <span
      className={`read-badge${done ? ' is-done' : ''}`}
      title={done ? 'อ่านครบทุกหัวข้อแล้ว' : `อ่านแล้ว ${count} จาก ${TOTAL_SECTIONS} หัวข้อ`}
    >
      {done ? <><Icon name="check" size={13} /> อ่านครบ</> : `${count}/${TOTAL_SECTIONS}`}
    </span>
  )
}

/** Results show while typing, so Enter only puts the phone's keyboard away */
const closeKeyboard = (e: React.KeyboardEvent) => {
  if (e.key === 'Enter' && !e.nativeEvent.isComposing) (e.target as HTMLElement).blur()
}

function LoadingScreen() {
  return (
    <div className="screen-loading" role="status" aria-live="polite">
      <span className="screen-loading__spinner" aria-hidden="true" />
      กำลังเปิด…
    </div>
  )
}

function App() {
  const {
    cases, resetToSample, upsertCase, updateManyCases, deleteCase, restoreCase, importCases,
    duplicateCase, toggleFavorite, isInitialized, syncStatus,
  } = useCases()
  const { categories, upsertCategory, deleteCategory, reorderCategories } = useCategories()
  const { dark, toggle: toggleDark } = useDarkMode()
  const { recentCases, addRecent, clearRecent } = useRecentCases()
  const {
    shifts, extras: shiftExtras, settings: shiftSettings, setDay: setShiftDay, restoreDays: restoreShiftDays, toggleShift,
    setExtras: setShiftExtras, setSettings: setShiftSettings, importShifts, syncStatus: shiftSyncStatus,
  } = useShifts()
  const { value: surgeons, update: updateSurgeons, status: surgeonsStatus } =
    useCloudDoc(SURGEONS_DOC_KEY, SURGEONS_STORAGE_KEY, parseSurgeons)
  const { value: instrumentSets, update: updateInstrumentSets, status: instrumentsStatus } =
    useCloudDoc(INSTRUMENTS_DOC_KEY, INSTRUMENTS_STORAGE_KEY, parseInstrumentSets)
  const { value: license, update: updateLicense, status: licenseStatus } =
    useCloudDoc(LICENSE_DOC_KEY, LICENSE_STORAGE_KEY, parseLicense, true)
  const { value: workouts, update: updateWorkouts, status: workoutsStatus } =
    useCloudDoc(WORKOUT_DOC_KEY, WORKOUT_STORAGE_KEY, parseWorkoutDoc, true)
  const { value: sweet, update: updateSweet } = useCloudDoc(SWEET_DOC_KEY, SWEET_STORAGE_KEY, parseSweet, true)
  const [sweetOpen, setSweetOpen] = useState(false)
  const { value: ourDays, update: updateOurDays } =
    useCloudDoc(OUR_DAYS_DOC_KEY, OUR_DAYS_STORAGE_KEY, parseOurDays, true, mergeOurDays)
  const [ourDaysOpen, setOurDaysOpen] = useState(false)
  const closeOurDays = useCallback(() => setOurDaysOpen(false), [])
  const [letter, setLetter] = useState<Letter | null>(null)
  const closeLetter = useCallback(() => setLetter(null), [])
  const weather = useWeather()
  const { season, choice: seasonChoice, choose: chooseSeason } = useSeason(dark, weather.forecast, weather.settings.place, ourDays.days)
  const [seasonOpen, setSeasonOpen] = useState(false)
  const closeSeason = useCallback(() => setSeasonOpen(false), [])
  const { value: money, update: updateMoney, status: moneyStatus } =
    useCloudDoc(MONEY_DOC_KEY, MONEY_STORAGE_KEY, parseMoney, true)
  const { value: experience, update: updateExperience, status: experienceStatus } =
    useCloudDoc(EXPERIENCE_DOC_KEY, EXPERIENCE_STORAGE_KEY, parseExperience, true)
  const { value: handover, update: updateHandover, status: handoverStatus } =
    useCloudDoc(HANDOVER_DOC_KEY, HANDOVER_STORAGE_KEY, parseHandover, true)
  const { value: memory, update: updateMemory } =
    useCloudDoc(STUDY_DOC_KEY, STUDY_STORAGE_KEY, parseMemory, true, mergeMemory)
  const { value: aquarium, update: updateAquarium, status: aquariumStatus } =
    useCloudDoc(AQUARIUM_DOC_KEY, AQUARIUM_STORAGE_KEY, parseAquarium, true, mergeAquarium)
  // Held here and not by their pages, so a backup has them and an import is uploaded
  const { value: anatomyNotes, update: updateAnatomyNotes } =
    useCloudDoc(ANATOMY_NOTES_DOC_KEY, ANATOMY_NOTES_STORAGE_KEY, parseAnatomyNotes, true)
  const { value: positionNotes, update: updatePositionNotes } =
    useCloudDoc(POSITION_NOTES_DOC_KEY, POSITION_NOTES_STORAGE_KEY, parsePositionNotes, true)
  const { value: table, update: updateTable, status: tableStatus } =
    useCloudDoc(TABLE_DOC_KEY, TABLE_STORAGE_KEY, parseTable, true)
  const { value: scopeLog, update: updateScopeLog, status: scopeLogStatus } =
    useCloudDoc(SCOPE_LOG_DOC_KEY, SCOPE_LOG_KEY, parseScopeLog, true, mergeScopeLog)
  const [moneyMonth, setMoneyMonth] = useState<Date | undefined>()
  /** The anatomy page opens on this system when set (from the scope helper: the colon guide) */
  const [anatomyStart, setAnatomyStart] = useState<SystemId | undefined>()
  useEffect(() => {
    const open = () => setSweetOpen(true), openSeason = () => setSeasonOpen(true), openDays = () => setOurDaysOpen(true)
    window.addEventListener(OUR_DAYS_EVENT, openDays)
    window.addEventListener(SWEET_SETTINGS_EVENT, open)
    window.addEventListener(SEASON_SETTINGS_EVENT, openSeason)
    return () => {
      window.removeEventListener(OUR_DAYS_EVENT, openDays)
      window.removeEventListener(SWEET_SETTINGS_EVENT, open)
      window.removeEventListener(SEASON_SETTINGS_EVENT, openSeason)
    }
  }, [])
  const scheduleBackup = useMemo(
    () => ({ shifts, extras: shiftExtras, settings: shiftSettings, surgeons, instruments: instrumentSets, license, workouts }),
    [shifts, shiftExtras, shiftSettings, surgeons, instrumentSets, license, workouts],
  )
  const caseOptions = useMemo<CaseOption[]>(
    () => cases.map((c) => ({ id: c.id, title: c.title || 'ไม่มีชื่อ', subtitle: c.subtitle, color: c.color })),
    [cases],
  )
  /** Past days each case was noted on the schedule, newest first */
  const scrubDaysByCase = useMemo(() => {
    const today = dayKey(new Date())
    const map = new Map<string, string[]>()
    for (const [k, ex] of Object.entries(shiftExtras)) {
      if (k > today) continue
      for (const id of ex.cases ?? []) map.set(id, [...(map.get(id) ?? []), k])
    }
    for (const days of map.values()) days.sort().reverse()
    return map
  }, [shiftExtras])
  const [countCaseTitle, setCountCaseTitle] = useState<string | undefined>(undefined)
  /** The day the prepare page opens at (yyyy-mm-dd); none: tomorrow */
  const [prepDay, setPrepDay] = useState<string | undefined>(undefined)
  const [countPreset, setCountPreset] = useState<CountPreset[] | undefined>(undefined)
  const [reportMonth, setReportMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1))
  const surgeonNames = useMemo(
    () => [...new Set(surgeons.map((s) => s.name.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'th')),
    [surgeons],
  )

  const [view, setView] = useState<View>('lobby')
  /** The item the current page opens at: a surgeon, a set, a section of the case… */
  const [openId, setOpenId] = useState<string | undefined>()
  const [activeCategoryId, setActiveCategoryId] = useState<string | null>(null)
  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(null)
  const [editingCase, setEditingCase] = useState<SurgicalCase | undefined>(undefined)
  const [editingCategory, setEditingCategory] = useState<Category | undefined>(undefined)
  const [printCase, setPrintCase] = useState<SurgicalCase | null>(null)
  const [lobbyQuery, setLobbyQuery] = useState('')
  const [roomQuery, setRoomQuery] = useState('')
  const [sortMode, setSortMode] = useState<SortMode>(loadSort)
  const [menuOpen, setMenuOpen] = useState(false)
  const [toolsOpen, setToolsOpen] = useState(false)
  const closeTools = useCallback(() => setToolsOpen(false), [])
  const [toast, setToast] = useState<ToastState | null>(null)
  const [study, setStudy] = useState<{ title: string; cards: Flashcard[]; key: number } | null>(null)
  const [confirmDialog, setConfirmDialog] = useState<ConfirmState>(CLOSED_CONFIRM)
  const closeConfirm = useCallback(() => setConfirmDialog((prev) => ({ ...prev, isOpen: false })), [])

  // Always read the live copy so edits made elsewhere (sync, migration) show up in the reader
  const selectedCase = useMemo(
    () => cases.find((c) => c.id === selectedCaseId) ?? null,
    [cases, selectedCaseId],
  )

  useEffect(() => {
    try { localStorage.setItem(SORT_KEY, sortMode) } catch { /* ignore */ }
  }, [sortMode])

  // Check Storage bucket status on app load (cloud mode only)
  useEffect(() => {
    if (!isSupabaseEnabled()) return
    checkBucketStatus()
      .then((status) => {
        if (!status.accessible) console.warn('[App] Storage bucket not accessible:', status.error)
      })
      .catch((err) => console.error('[App] Failed to check bucket status:', err))
  }, [])

  // Once the first screen is up, fetch every page's code in idle moments
  useEffect(() => preloadWhenIdle(PRELOAD_PAGES), [])

  // ── Navigation (integrated with browser history so the phone Back button works) ──

  const viewRef = useRef(view)
  /** History depth of the screen on display, to tell Back from Forward on popstate */
  const depthRef = useRef(0)
  /** Going back to the home screen to search: stay at the top instead of where it was left */
  const toTopRef = useRef(false)
  useEffect(() => {
    viewRef.current = view
  }, [view])

  const show = useCallback((next: View, itemId: string | undefined, direction: NavDirection) => {
    runViewTransition(() => {
      setView(next)
      setOpenId(itemId)
      window.scrollTo({ top: 0 })
    }, direction)
  }, [])

  const navigate = useCallback((next: View, itemId?: string) => {
    // Remember where this screen was scrolled to, so Back returns to the same place
    window.history.replaceState({ ...window.history.state, scrollY: window.scrollY }, '')
    const depth = (window.history.state?.depth ?? 0) + 1
    window.history.pushState({ view: next, depth, itemId }, '')
    depthRef.current = depth
    show(next, itemId, 'forward')
  }, [show])

  /** From the bottom bar: takes the place of the page on screen, so Back does not walk through every tab */
  const switchTo = useCallback((next: View) => {
    const depth: number = window.history.state?.depth ?? 0
    if (depth === 0) return navigate(next)
    window.history.replaceState({ view: next, depth }, '')
    show(next, undefined, 'fade')
  }, [navigate, show])

  const goBack = useCallback(() => {
    if ((window.history.state?.depth ?? 0) > 0) {
      window.history.back() // popstate handler below applies the view
    } else {
      runViewTransition(() => setView('lobby'), 'back')
    }
  }, [])

  useEffect(() => {
    // The app always starts in the lobby; drop any state the browser kept across a reload
    window.history.replaceState({ view: 'lobby', depth: 0 }, '')
    // Scroll positions are restored by the app itself, after the screen is rendered
    if ('scrollRestoration' in window.history) window.history.scrollRestoration = 'manual'
    const onPop = (e: PopStateEvent) => {
      const next: View = e.state?.view ?? 'lobby'
      const depth: number = e.state?.depth ?? 0
      const scrollY: number = typeof e.state?.scrollY === 'number' && !toTopRef.current ? e.state.scrollY : 0
      toTopRef.current = false
      const restore = () => window.scrollTo({ top: scrollY, behavior: 'instant' })
      const direction = depth < depthRef.current ? 'back' : 'forward'
      depthRef.current = depth
      const apply = () => {
        setView(next)
        setOpenId(e.state?.itemId)
        setToolsOpen(false)
        if (next === 'lobby') {
          setActiveCategoryId(null)
          setRoomQuery('')
        }
      }
      // Skip our animation when the browser already animated (Safari swipe-back) or nothing changes
      const uaAnimated = (e as PopStateEvent & { hasUAVisualTransition?: boolean }).hasUAVisualTransition
      if (uaAnimated || next === viewRef.current) {
        flushSync(apply)
        restore()
      } else runViewTransition(apply, direction, restore)
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  // If a view lost its data (e.g. browser Forward after deleting), fall back gracefully
  useEffect(() => {
    if (view === 'read' && !selectedCase && isInitialized) setView(activeCategoryId ? 'room' : 'lobby')
    if (view === 'room' && !activeCategoryId) setView('lobby')
    if (view === 'print' && !printCase) setView('room')
  }, [view, selectedCase, activeCategoryId, printCase, isInitialized])

  // Keyboard shortcuts
  useEffect(() => {
    const isTyping = (el: Element | null) =>
      el instanceof HTMLElement &&
      (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName))

    const handleKeyDown = (e: KeyboardEvent) => {
      const current = viewRef.current
      // Ctrl+F / Cmd+F or "/" → focus search (only where a search box exists)
      const wantsSearch =
        ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') ||
        (e.key === '/' && !isTyping(document.activeElement))
      if (wantsSearch && (current === 'lobby' || current === 'room')) {
        e.preventDefault()
        document.getElementById(current === 'lobby' ? 'lobby-search' : 'room-search')?.focus()
        return
      }
      // D → toggle dark mode (never while typing in a field, note or rich-text editor)
      if (e.key.toLowerCase() === 'd' && !e.ctrlKey && !e.metaKey && !e.altKey && !isTyping(document.activeElement)) {
        runViewTransition(toggleDark, 'fade')
        return
      }
      // Escape → go back. The reader handles its own Escape; editors keep their form
      // open so unsaved work isn't lost; open dialogs/menus close themselves.
      if (e.key === 'Escape' && !confirmDialog.isOpen && !menuOpen && ESCAPE_BACK.includes(current)) {
        goBack()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [toggleDark, confirmDialog.isOpen, menuOpen, goBack])

  // ── Derived data ──

  const activeCategory = categories.find((c) => c.id === activeCategoryId) ?? null

  // Rooms are personal while cases are shared, so a case filed under someone else's room has no
  // room here. Show such cases in "ไม่ระบุหมวด" instead of hiding them.
  const knownCategoryIds = useMemo(() => new Set(categories.map((c) => c.id)), [categories])
  const roomOf = useCallback(
    (c: SurgicalCase) => (knownCategoryIds.has(c.categoryId) ? c.categoryId : UNCATEGORIZED_ID),
    [knownCategoryIds],
  )

  const roomCases = useMemo(() => {
    const inRoom = cases.filter((c) => roomOf(c) === activeCategoryId)
    const sorted = [...inRoom]
    if (sortMode === 'title') sorted.sort((a, b) => a.title.localeCompare(b.title, 'th'))
    if (sortMode === 'updated') sorted.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    // Favorites float to the top in every mode (stable sort keeps the rest in order)
    sorted.sort((a, b) => Number(Boolean(b.isFavorite)) - Number(Boolean(a.isFavorite)))
    return sorted
  }, [cases, activeCategoryId, sortMode, roomOf])

  const filteredRoomCases = useMemo(() => {
    const words = queryWords(roomQuery)
    return words.length ? roomCases.filter((c) => matchesWords(`${c.title} ${c.subtitle}`, words)) : roomCases
  }, [roomCases, roomQuery])

  const favoriteCases = useMemo(() => cases.filter((c) => c.isFavorite), [cases])

  // Sections read per case (saved by the reader). Re-read whenever a list screen shows.
  const readCounts = useMemo(
    () => (view === 'lobby' || view === 'room' ? loadReadCounts() : new Map<string, number>()),
    [view],
  )
  // Re-read when the lobby shows or a review session closes
  // eslint-disable-next-line react-hooks/exhaustive-deps -- view/study are refresh triggers, not inputs
  const streak = useMemo(() => loadStudyStreak(), [view, study])
  // Re-checked whenever the screen changes, so it stays right across midnight
  // eslint-disable-next-line react-hooks/exhaustive-deps -- view is a refresh trigger
  const licenseNotice = useMemo(() => licenseAlert(license), [license, view])
  // Today's treadmill session on the home screen, once the plan is in use and until it's done (view: refresh trigger, as above)
  const workoutToday = useMemo(() => {
    if (!workouts.log.length && !Object.keys(workouts.overrides).length) return null
    const key = dayKey(new Date())
    if (workouts.log.some((e) => e.date === key)) return null
    return weekPlan(weekStart(new Date()), workouts, shifts, shiftExtras).find((d) => d.key === key)?.workout ?? null
    // eslint-disable-next-line react-hooks/exhaustive-deps -- view is a refresh trigger
  }, [workouts, shifts, shiftExtras, view])

  // Flashcards: due ones first, whichever deck they are studied from
  const today = useToday()
  const dueCards = useDueCards(memory, today, cases, instrumentSets)
  const startStudy = (title: string, cards: Flashcard[]) => setStudy({ title, cards, key: Date.now() })
  const openStudy = (source: SurgicalCase[], title: string) => startStudy(title, buildDeck(source, memory, today))
  const openDeck = (title: string, cards: Flashcard[]) => startStudy(title, pickCards(cards, memory, today))
  const answerCard = useCallback(
    (id: string, known: boolean) => updateMemory((prev) => answered(prev, id, known, new Date())),
    [updateMemory],
  )

  // Newest recently-opened case that still exists, for the "continue reading" button
  const continueCase = useMemo(() => {
    for (const r of recentCases) {
      const found = cases.find((c) => c.id === r.id)
      if (found) return found
    }
    return null
  }, [recentCases, cases])

  // ── Actions ──

  const dismissToast = useCallback(() => setToast(null), [])

  const showToast = useCallback((t: Omit<ToastState, 'id'>) => {
    setToast({ ...t, id: Date.now() })
  }, [])

  const enterRoom = (id: string) => {
    setActiveCategoryId(id)
    setRoomQuery('')
    navigate('room')
  }

  /** `section`: the part of the case to start at */
  const openCase = (surgicalCase: SurgicalCase, section?: string) => {
    setSelectedCaseId(surgicalCase.id)
    setActiveCategoryId(roomOf(surgicalCase))
    addRecent(surgicalCase)
    navigate('read', section)
  }

  const openCaseById = (id: string) => {
    const found = cases.find((c) => c.id === id)
    if (found) openCase(found)
  }

  const openCount = (caseTitle?: string, preset?: CountPreset[]) => {
    setCountCaseTitle(caseTitle)
    setCountPreset(preset?.length ? preset : undefined)
    navigate('count')
  }

  const setsForCase = (caseId: string) => instrumentSets.filter((s) => s.caseIds.includes(caseId))

  const openInstruments = (setId?: string) => navigate('instruments', setId)

  /** Open a tool as from the home screen: at today, this month, nothing filled in */
  const openTool = (id: ToolId, go: (next: View) => void = navigate) => {
    if (id === 'count') {
      setCountCaseTitle(undefined)
      setCountPreset(undefined)
    }
    if (id === 'prep') setPrepDay(undefined)
    if (id === 'money') setMoneyMonth(undefined)
    if (id === 'report') setReportMonth(new Date(new Date().getFullYear(), new Date().getMonth(), 1))
    if (id === 'anatomy') setAnatomyStart(undefined)
    go(id)
  }

  const selectTab = (tab: NavTab) => {
    if (tab === 'tools') setToolsOpen(true)
    else if (tab === 'search') openSearch()
    else if (tab === 'home') {
      if (view === 'lobby' && !lobbyQuery) window.scrollTo({ top: 0, behavior: 'smooth' })
      else goHome()
    } else if (view === tab) window.scrollTo({ top: 0, behavior: 'smooth' })
    else openTool(tab, switchTo)
  }

  const openHit = ({ doc, target }: SearchHit) => {
    switch (doc.kind) {
      case 'tool': return openTool(doc.id as ToolId)
      case 'room': return enterRoom(doc.id)
      case 'case': {
        const found = cases.find((c) => c.id === doc.id)
        return found && openCase(found, target)
      }
      case 'surgeon': return navigate('surgeons', doc.id)
      case 'instruments': return openInstruments(doc.id)
      case 'suture': return navigate('sutures', doc.id)
      case 'position': return navigate('positions', doc.id)
      case 'table': return navigate('mayo', doc.id)
      case 'anatomy':
        setAnatomyStart(undefined)
        return navigate('anatomy', doc.id)
      case 'handover': return navigate('handover', doc.id)
      case 'experience': return navigate('experience', target ?? doc.id)
    }
  }

  const openInstrumentQuiz = (sets: InstrumentSet[], title: string) => {
    startStudy(title, pickCards(shuffle(instrumentCards(sets)), memory, today, MAX_SESSION))
  }

  /** The case being edited (or NEW_CASE), until it is saved or cancelled */
  const editingKey = useRef<string | null>(null)
  const openEditor = (surgicalCase?: SurgicalCase) => {
    setEditingCase(surgicalCase)
    editingKey.current = surgicalCase?.id ?? NEW_CASE
    setToast((t) => (t?.actionLabel === RESUME_LABEL ? null : t)) // it leads here
    navigate('edit')
  }

  // Left the editor with the Back button: say that what was typed is kept
  useEffect(() => {
    const key = editingKey.current
    if (view === 'edit' || !key) return
    editingKey.current = null
    const draft = loadDraft(key)
    if (!draft) return
    const name = draft.fields.title.trim()
    showToast({
      message: name ? `เก็บร่าง "${name}" ไว้แล้ว` : 'เก็บร่างไว้แล้ว',
      tone: 'success',
      actionLabel: RESUME_LABEL,
      onAction: () => openEditorRef.current(key === NEW_CASE ? undefined : casesRef.current.find((c) => c.id === key)),
      duration: 7000,
    })
  }, [view, showToast])

  const openEditorRef = useRef(openEditor)
  const casesRef = useRef(cases)
  useEffect(() => {
    openEditorRef.current = openEditor
    casesRef.current = cases
  })

  // Drafts left behind, for the home screen (view: refresh trigger, as above)
  const drafts = useMemo(
    () => (view === 'lobby' ? listDrafts().filter((d) => d.key === NEW_CASE || cases.some((c) => c.id === d.key)) : []),
    [view, cases],
  )

  const openPrint = (surgicalCase: SurgicalCase) => {
    setPrintCase(surgicalCase)
    navigate('print')
  }

  const handleSave = (surgicalCase: SurgicalCase) => {
    const isNew = !editingCase
    editingKey.current = null
    upsertCase(surgicalCase)
    setActiveCategoryId(roomOf(surgicalCase))
    setEditingCase(undefined)
    goBack()
    showToast({ message: isNew ? `เพิ่มเคส "${surgicalCase.title}" แล้ว` : 'บันทึกการแก้ไขแล้ว', tone: 'success' })
  }

  const handleDeleteCase = (c: SurgicalCase) => {
    const index = cases.findIndex((x) => x.id === c.id)
    deleteCase(c.id)
    showToast({
      message: `ลบเคส "${c.title}" แล้ว`,
      actionLabel: 'เลิกทำ',
      onAction: () => restoreCase(c, index),
      duration: 7000,
    })
  }

  const handleDeleteCategory = (id: string) => {
    const affected = new Set(cases.filter((c) => c.categoryId === id).map((c) => c.id))
    if (affected.size > 0) updateManyCases(affected, (c) => ({ ...c, categoryId: UNCATEGORIZED_ID }))
    deleteCategory(id)
  }

  const handleDuplicate = (c: SurgicalCase) => {
    duplicateCase(c.id)
    showToast({ message: `คัดลอกเป็น "${c.title} (สำเนา)" แล้ว`, tone: 'success' })
  }

  const requestReset = () => {
    setMenuOpen(false)
    setConfirmDialog({
      isOpen: true,
      title: 'รีเซ็ตเป็นเคสตัวอย่าง',
      message:
        'เคสทั้งหมดในทุกห้อง (รวมถึงบน cloud) จะถูกแทนที่ด้วยเคสตัวอย่าง — แนะนำให้กด "สำรองแบบเต็ม" ก่อน',
      confirmText: 'รีเซ็ต',
      onConfirm: () => {
        resetToSample()
        closeConfirm()
        goHome()
      },
      variant: 'danger',
    })
  }

  const showLobby = () => {
    setView('lobby')
    setActiveCategoryId(null)
    setRoomQuery('')
    setLobbyQuery('')
  }

  /** Unwind every pushed entry so Back from the lobby leaves the app as expected */
  const unwindHistory = () => {
    const depth: number = window.history.state?.depth ?? 0
    depthRef.current = 0
    if (depth > 0) window.history.go(-depth)
  }

  function goHome() {
    runViewTransition(showLobby, 'back')
    unwindHistory()
  }

  /** The home screen with the search box ready to type in */
  function openSearch() {
    if (view !== 'lobby') {
      toTopRef.current = (window.history.state?.depth ?? 0) > 0 // a popstate follows only then
      // At once and without an animation: the iPhone shows its keyboard only for a focus made during the tap
      flushSync(showLobby)
      unwindHistory()
    }
    window.scrollTo({ top: 0, behavior: 'instant' })
    const box = document.getElementById('lobby-search')
    if (box instanceof HTMLInputElement) {
      box.focus({ preventScroll: true })
      box.select()
    }
  }

  const changeLobbyQuery = (q: string) => {
    // Results replace the page: start at the first one
    if (!lobbyQuery.trim() && q.trim()) window.scrollTo({ top: 0, behavior: 'instant' })
    setLobbyQuery(q)
  }

  const headerSubtitle = (() => {
    switch (view) {
      case 'lobby': return 'คู่มือก่อนเข้าเคส'
      case 'room': return `${roomCases.length} เคส`
      case 'read': return selectedCase?.subtitle ?? ''
      case 'edit': return editingCase ? 'แก้ไขเคส' : 'เพิ่มเคสใหม่'
      case 'editCategory': return editingCategory ? 'แก้ไขห้อง' : 'เพิ่มห้องใหม่'
      case 'print': return 'บันทึก PDF / พิมพ์'
      case 'shifts': return 'แตะวันที่เพื่อใส่เวร'
      case 'year': return 'ชั่วโมง เงิน เคส ทั้งปี'
      case 'surgeons': return `${surgeons.length} คน · ถุงมือ ไหม`
      case 'count': return 'เครื่องมือ ผ้าซับ เข็ม'
      case 'report': return reportMonth.toLocaleDateString('th-TH', { month: 'long', year: 'numeric' })
      case 'instruments': return `${instrumentSets.length} เซ็ต`
      case 'license': return 'วันหมดอายุ · CNEU'
      case 'workout': return 'ซ้อมตามตารางเวร'
      case 'weather': return 'ฝน ฝุ่น แดด ช่วงขี่รถไป–กลับเวร'
      case 'money': return 'รายได้ เงินเก็บ ภาษี'
      case 'anatomy': return 'แตะดูชื่อและหน้าที่'
      case 'scope': return 'จับเวลาถอนกล้อง'
      case 'prep': return 'เคส เซ็ต และหมอ'
      case 'safety': return 'ตามแบบ WHO'
      case 'sutures': return 'ชนิด เบอร์ เข็ม'
      case 'positions': return 'จุดกดทับ และวิธีรอง'
      case 'sleep': return 'งีบ นอน และกาแฟ'
      case 'mayo': return 'จัดโต๊ะ และฝึกส่งเครื่องมือ'
      case 'experience': return `${experience.entries.length} เคส`
      case 'handover': return 'งานค้าง ของ เครื่อง'
      case 'aquarium': return aquarium.fish.length ? `ปลา ${aquarium.fish.length} ตัว` : 'ยังไม่มีปลา'
    }
  })()

  const viewTool = VIEW_TOOL[view]
  const showNav = !NO_NAV.includes(view)
  const currentTab: NavTab =
    view === 'lobby' ? (lobbyQuery.trim() ? 'search' : 'home')
      : view === 'room' ? 'home'
        : view === 'shifts' || view === 'prep' ? view : 'tools'

  return (
    <ErrorBoundary>
    <SweetContext.Provider value={sweet}>
    <div className={`app${viewTool ? ' app--tool' : ''}${showNav ? ' app--nav' : ''}`} style={viewTool ? toolStyle(viewTool) : undefined}>
      <a className="skip-link" href="#main">ข้ามไปเนื้อหา</a>
      <header className={`app-header${view !== 'lobby' ? ' app-header--sub' : ''}${view === 'lobby' || view === 'room' ? '' : ' app-header--plain'}`}>
        <div className="app-header__brand">
          {view !== 'lobby' && (
            <button type="button" className="btn-back-lobby" onClick={goBack} aria-label="ย้อนกลับ" title="ย้อนกลับ">
              <Icon name="arrowLeft" size={22} />
            </button>
          )}
          <button type="button" className="app-header__home" onClick={goHome} aria-label="หน้าหลัก">
            <span className="app-header__icon" aria-hidden="true"><AppLogo size={40} /></span>
          </button>
          {viewTool && (
            <span className="app-header__tool" aria-hidden="true"><ToolArt tool={viewTool} size={34} /></span>
          )}
          <div className="app-header__titles">
            <h1>
              {view === 'room' && activeCategory
                ? `${activeCategory.icon} ${activeCategory.name}`
                : VIEW_TITLES[view] ?? 'ห้องสมุดของน้องสมาย'}
            </h1>
            <p>{headerSubtitle}</p>
          </div>
        </div>

        <div className="app-header__tools">
          <SyncBadge status={syncStatus} />
          <button
            type="button"
            className="icon-btn"
            onClick={() => runViewTransition(toggleDark, 'fade')}
            aria-label={dark ? 'เปลี่ยนเป็นโหมดสว่าง' : 'เปลี่ยนเป็นโหมดมืด'}
            title={dark ? 'โหมดสว่าง (D)' : 'โหมดมืด (D)'}
          >
            <Icon name={dark ? 'sun' : 'moon'} size={20} />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => setMenuOpen(true)}
            aria-label="เมนูข้อมูลและการสำรอง"
            aria-haspopup="dialog"
            aria-expanded={menuOpen}
            title="สำรอง / นำเข้าข้อมูล"
          >
            <Icon name="menu" size={21} />
          </button>
        </div>

        {(view === 'lobby' || view === 'room') && (
          <div className="app-header__search">
            {view === 'lobby' ? (
              <SearchBar query={lobbyQuery} onChange={changeLobbyQuery} placeholder="ค้นหาทุกอย่างในแอป" id="lobby-search" onKeyDown={closeKeyboard} />
            ) : (
              <SearchBar query={roomQuery} onChange={setRoomQuery} placeholder="ค้นหาในห้องนี้…" id="room-search" onKeyDown={closeKeyboard} />
            )}
            {view === 'room' && (
              <button type="button" className="btn-add-case" onClick={() => openEditor()}>
                <Icon name="plus" size={18} /> เพิ่มเคส
              </button>
            )}
          </div>
        )}
      </header>

      <BackupRestore
        cases={cases}
        onImport={importCases}
        schedule={scheduleBackup}
        onImportSchedule={(s, merge) => {
          // A file with no shift days (e.g. from a device without a schedule) never wipes this one
          if (Object.keys(s.shifts).length || Object.keys(s.extras).length) importShifts(s.shifts, s.extras, merge)
          if (s.settings) setShiftSettings(s.settings)
          const fromFile = s.surgeons
          if (fromFile?.length) {
            updateSurgeons((prev) => (merge
              ? [...prev.filter((x) => !fromFile.some((f) => f.id === x.id)), ...fromFile]
              : fromFile))
          }
          const setsFromFile = s.instruments
          if (setsFromFile?.length) {
            updateInstrumentSets((prev) => (merge
              ? [...prev.filter((x) => !setsFromFile.some((f) => f.id === x.id)), ...setsFromFile]
              : setsFromFile))
          }
          const licenseFromFile = s.license
          if (licenseFromFile) {
            updateLicense((prev) => (merge
              ? {
                  ...licenseFromFile,
                  expiry: licenseFromFile.expiry || prev.expiry,
                  entries: [...prev.entries.filter((x) => !licenseFromFile.entries.some((f) => f.id === x.id)), ...licenseFromFile.entries],
                }
              : licenseFromFile))
          }
          const workoutsFromFile = s.workouts
          if (workoutsFromFile) {
            updateWorkouts((prev) => (merge
              ? {
                  ...workoutsFromFile,
                  overrides: { ...prev.overrides, ...workoutsFromFile.overrides },
                  log: [...prev.log.filter((x) => !workoutsFromFile.log.some((f) => f.id === x.id)), ...workoutsFromFile.log],
                }
              : workoutsFromFile))
          }
        }}
        onNavigate={(v) => { if (v === 'lobby') goHome() }}
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        syncStatus={syncStatus}
        onResetSample={requestReset}
      />

      {/* ── Lobby ── */}
      {view === 'lobby' && (
        <main className="app-main" id="main">
          {!isInitialized && cases.length === 0 ? (
            <div className="skeleton-grid" aria-label="กำลังโหลดข้อมูล">
              {Array.from({ length: 6 }, (_, i) => <span key={i} className="skeleton-card" />)}
            </div>
          ) : (
            <>
              <SearchContent
                query={lobbyQuery}
                cases={cases}
                rooms={categories}
                surgeons={surgeons}
                sets={instrumentSets}
                handover={handover}
                experience={experience}
                onOpen={openHit}
              />

              {!lobbyQuery.trim() && (
                <>
                  <LobbyHero
                    cases={cases}
                    readCounts={readCounts}
                    streak={streak}
                    dueCount={dueCards.length}
                    onStudyDue={() => startStudy('ครบกำหนดวันนี้', shuffle(dueCards).slice(0, MAX_SESSION))}
                    onStudyAll={() => openStudy(favoriteCases.length >= 2 ? favoriteCases : cases, favoriteCases.length >= 2 ? 'เคสโปรด' : 'ทุกเคส')}
                    continueCase={continueCase}
                    onOpenCase={openCase}
                    season={season}
                    dark={dark}
                    letters={lettersOn(ourDays.days, new Date())}
                    onOpenLetter={setLetter}
                  />

                  {drafts.map((d) => (
                    <button
                      key={d.key}
                      type="button"
                      className="license-alert draft-row"
                      onClick={() => openEditor(d.key === NEW_CASE ? undefined : cases.find((c) => c.id === d.key))}
                    >
                      <Icon name="pencil" size={20} />
                      <span>เขียนค้างไว้: {d.fields.title.trim() || 'เคสใหม่ยังไม่ได้ตั้งชื่อ'}</span>
                      <Icon name="chevronRight" size={18} />
                    </button>
                  ))}

                  <ShiftTodayCard
                    shifts={shifts}
                    extras={shiftExtras}
                    settings={shiftSettings}
                    onOpenSchedule={() => navigate('shifts')}
                    caseOptions={caseOptions}
                    onOpenCase={openCaseById}
                    onStudyCases={(ids, title) => openStudy(cases.filter((c) => ids.includes(c.id)), title)}
                    onPrep={(date) => { setPrepDay(dayKey(date)); navigate('prep') }}
                    ride={weather.settings.ride}
                    onOpenSleep={(night) => navigate('sleep', night)}
                  />

                  {aquarium.home && <AquariumCard doc={aquarium} onChange={updateAquarium} onOpen={() => navigate('aquarium')} />}

                  <PaydayCard
                    doc={money}
                    shifts={shifts}
                    extras={shiftExtras}
                    settings={shiftSettings}
                    onOpen={(m) => { setMoneyMonth(m); navigate('money') }}
                    onDone={(key) => updateMoney((prev) => ({ ...prev, nudged: key }))}
                  />

                  <WeatherCard weather={weather} shifts={shifts} onOpen={() => navigate('weather')} />

                  {licenseNotice && (
                    <button type="button" className={`license-alert is-${licenseNotice.tone}`} onClick={() => navigate('license')}>
                      <Icon name="idCard" size={20} />
                      <span>{licenseNotice.text}</span>
                      <Icon name="chevronRight" size={18} />
                    </button>
                  )}

                  {workoutToday && (
                    <button type="button" className="license-alert workout-nudge" onClick={() => navigate('workout')}>
                      <Icon name="run" size={20} />
                      <span>วันนี้ซ้อม: {workoutToday.name} {totalMinutes(workoutToday)} นาที</span>
                      <Icon name="chevronRight" size={18} />
                    </button>
                  )}

                  <ToolGrid tools={HOME_TOOLS} onOpen={openTool} />

                  <FavoriteCasesPanel cases={favoriteCases} categories={categories} readCounts={readCounts} onSelectCase={openCase} />

                  <RecentCasesPanel
                    recentCases={recentCases}
                    allCases={cases}
                    excludeId={continueCase?.id}
                    onSelectCase={openCase}
                    onClearRecent={clearRecent}
                  />

                  <CategoryLobby
                    categories={categories}
                    cases={cases}
                    onEnterRoom={enterRoom}
                    onAddCategory={() => { setEditingCategory(undefined); navigate('editCategory') }}
                    onEditCategory={(cat) => { setEditingCategory(cat); navigate('editCategory') }}
                    onDeleteCategory={handleDeleteCategory}
                    onReorder={reorderCategories}
                  />
                </>
              )}
            </>
          )}
        </main>
      )}

      {/* ── Room (bookshelf) ── */}
      {view === 'room' && activeCategoryId && (
        <main className="app-main" id="main">
          {!roomQuery.trim() && roomCases.length > 0 && (
            <>
              <p className="shelf-hint">เลือกหนังสือเพื่ออ่านก่อนเข้าเคส — ครบ {SECTIONS.length} หัวข้อ</p>
              <Bookshelf cases={roomCases} readCounts={readCounts} onSelectCase={openCase} />
            </>
          )}

          <section className="case-list">
            <div className="case-list__head">
              <h2>
                {roomQuery.trim()
                  ? filteredRoomCases.length > 0
                    ? `พบ ${filteredRoomCases.length} เคส`
                    : `ไม่พบเคสที่ตรงกับ "${roomQuery}"`
                  : 'รายการเคสในห้องนี้'}
              </h2>
              {roomCases.length > 1 && (
                <label className="case-list__sort">
                  <span className="visually-hidden">เรียงลำดับ</span>
                  <select value={sortMode} onChange={(e) => setSortMode(e.target.value as SortMode)}>
                    <option value="manual">เรียงตามที่เพิ่ม</option>
                    <option value="updated">อัปเดตล่าสุด</option>
                    <option value="title">ชื่อ ก–ฮ / A–Z</option>
                  </select>
                </label>
              )}
            </div>
            {roomCases.length === 0 ? (
              <div className="empty-state">
                <span className="empty-state__icon" aria-hidden="true"><Icon name="bookOpen" size={34} /></span>
                <strong>ห้องนี้ยังไม่มีเคส</strong>
                <p>เพิ่มเคสแรกเพื่อเริ่มเตรียมตัวก่อนเข้าผ่าตัด</p>
                <button type="button" className="btn-primary" onClick={() => openEditor()}><Icon name="plus" size={18} /> เพิ่มเคสแรก</button>
              </div>
            ) : (
              <ul>
                {filteredRoomCases.map((c) => (
                  <li key={c.id}>
                    <button type="button" className="case-list__item" onClick={() => openCase(c)}>
                      <span className="case-list__dot" style={{ background: c.color }} />
                      <span>
                        <strong>{c.title}</strong>
                        <small>{c.subtitle}</small>
                      </span>
                      <ReadBadge count={readCounts.get(c.id) ?? 0} />
                    </button>
                    <div className="case-list__actions">
                      <button
                        type="button"
                        className={c.isFavorite ? 'is-favorite' : undefined}
                        onClick={() => toggleFavorite(c.id)}
                        aria-pressed={Boolean(c.isFavorite)}
                        aria-label={c.isFavorite ? `เอา ${c.title} ออกจากเคสโปรด` : `เพิ่ม ${c.title} เป็นเคสโปรด`}
                        title={c.isFavorite ? 'เอาออกจากเคสโปรด' : 'เพิ่มเป็นเคสโปรด'}
                      >
                        <Icon name="star" size={18} filled={Boolean(c.isFavorite)} />
                      </button>
                      <button type="button" onClick={() => openEditor(c)} aria-label={`แก้ไขเคส ${c.title}`} title="แก้ไข">
                        <Icon name="pencil" size={18} />
                      </button>
                      <button type="button" onClick={() => handleDuplicate(c)} aria-label={`คัดลอกเคส ${c.title}`} title="คัดลอก">
                        <Icon name="copy" size={18} />
                      </button>
                      <button type="button" onClick={() => openPrint(c)} aria-label={`ส่งออก PDF เคส ${c.title}`} title="บันทึก PDF / พิมพ์">
                        <Icon name="printer" size={18} />
                      </button>
                      <button
                        type="button"
                        className="danger"
                        aria-label={`ลบเคส ${c.title}`}
                        title="ลบ"
                        onClick={() => handleDeleteCase(c)}
                      >
                        <Icon name="trash" size={18} />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {!roomQuery.trim() && (
            <section className="sections-guide">
              <h2>โครงสร้างในแต่ละเคส ({SECTIONS.length} หัวข้อ)</h2>
              <div className="sections-guide__grid">
                {[
                  ['1', 'Dx', 'การวินิจฉัย'],
                  ['2', 'Operation', 'หัตถการ'],
                  ['3', 'Anatomy', 'กายวิภาค'],
                  ['4', 'การจัดห้อง', 'เตรียมห้อง OR'],
                  ['5', 'อุปกรณ์', 'Store / ห้องเวช / รถ'],
                  ['6', 'การจัดท่า', 'Position'],
                  ['7', 'การปูผ้า', 'Draping'],
                  ['8', 'Step', 'ขั้นตอนการทำงาน'],
                ].map(([num, en, th]) => (
                  <div key={num} className="sections-guide__card">
                    <span className="sections-guide__num">{num}</span>
                    <strong>{en}</strong>
                    <span>{th}</span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </main>
      )}

      {/* ── Shift schedule ── */}
      {view === 'shifts' && (
        <ShiftSchedule
          shifts={shifts}
          extras={shiftExtras}
          settings={shiftSettings}
          onSetDay={setShiftDay}
          onRestoreDays={restoreShiftDays}
          onToast={showToast}
          onToggleShift={toggleShift}
          onSetExtras={setShiftExtras}
          onSetSettings={setShiftSettings}
          syncStatus={shiftSyncStatus}
          caseOptions={caseOptions}
          onOpenCase={openCaseById}
          onOpenYear={() => navigate('year')}
          onOpenSleep={(night) => navigate('sleep', night)}
          onOpenReport={(m) => {
            setReportMonth(m)
            navigate('report')
          }}
          surgeonNames={surgeonNames}
        />
      )}

      {/* ── Case Reader ── */}
      {view === 'read' && selectedCase && (
        <CaseReader
          key={selectedCase.id}
          surgicalCase={selectedCase}
          initialSection={openId}
          onUpdate={upsertCase}
          onToggleFavorite={() => toggleFavorite(selectedCase.id)}
          onEdit={() => openEditor(selectedCase)}
          onPrint={() => openPrint(selectedCase)}
          onStudy={() => openStudy([selectedCase], selectedCase.title)}
          onCount={() => openCount(selectedCase.title, countItemsFrom(setsForCase(selectedCase.id)))}
          scrubDays={scrubDaysByCase.get(selectedCase.id)}
          instrumentSets={setsForCase(selectedCase.id).map((s) => ({ id: s.id, name: s.name, items: s.items.filter((i) => i.name.trim()).length }))}
          onOpenSet={openInstruments}
          onOpenPosition={(id) => navigate('positions', id)}
          onClose={goBack}
        />
      )}

      <Suspense fallback={<LoadingScreen />}>
        {/* ── Case Editor ── */}
        {view === 'edit' && (
          <CaseEditor
            initial={editingCase}
            categories={categories}
            defaultCategoryId={activeCategoryId ?? UNCATEGORIZED_ID}
            onSave={handleSave}
            onCancel={() => { editingKey.current = null; setEditingCase(undefined); goBack() }}
          />
        )}

        {/* ── Category Editor ── */}
        {view === 'editCategory' && (
          <CategoryEditor
            initial={editingCategory}
            onSave={(cat) => {
              upsertCategory(cat)
              setEditingCategory(undefined)
              goBack()
            }}
            onCancel={() => {
              setEditingCategory(undefined)
              goBack()
            }}
          />
        )}

        {view === 'year' && (
          <YearSummary shifts={shifts} extras={shiftExtras} pay={shiftSettings.pay} caseOptions={caseOptions} onOpenCase={openCaseById} />
        )}
        {view === 'surgeons' && (
          <SurgeonNotes surgeons={surgeons} status={surgeonsStatus} onChange={updateSurgeons} initialOpenId={openId} />
        )}
        {view === 'count' && <CountSheet initialCaseTitle={countCaseTitle} presetItems={countPreset} sets={instrumentSets} />}
        {view === 'instruments' && (
          <InstrumentSets
            sets={instrumentSets}
            status={instrumentsStatus}
            onChange={updateInstrumentSets}
            caseOptions={caseOptions}
            onOpenCase={openCaseById}
            onStudy={openInstrumentQuiz}
            onCount={(set) => openCount(set.name.trim() || 'เซ็ตเครื่องมือ', countItemsFrom([set]))}
            onPractice={(set) => navigate('mayo', set.id)}
            initialOpenId={openId}
          />
        )}
        {view === 'money' && (
          <MoneyPage key={moneyMonth ? moneyMonth.getTime() : 'now'} initialMonth={moneyMonth} doc={money} status={moneyStatus} onChange={updateMoney} shifts={shifts} extras={shiftExtras} settings={shiftSettings} />
        )}
        {view === 'license' && <LicenseTracker doc={license} status={licenseStatus} onChange={updateLicense} />}
        {view === 'workout' && (
          <WorkoutPlanner
            doc={workouts}
            status={workoutsStatus}
            onChange={updateWorkouts}
            shifts={shifts}
            extras={shiftExtras}
            onOpenSchedule={() => navigate('shifts')}
          />
        )}
        {view === 'aquarium' && <AquariumPage doc={aquarium} status={aquariumStatus} onChange={updateAquarium} />}
        {view === 'mayo' && (
          <TablePage doc={table} status={tableStatus} onChange={updateTable} sets={instrumentSets} initialSetId={isModel(openId) ? undefined : openId} initialItem={isModel(openId) ? openId : undefined} />
        )}
        {view === 'sleep' && (
          <SleepPage
            shifts={shifts}
            extras={shiftExtras}
            ride={weather.settings.ride}
            onRide={(ride) => weather.setSettings({ ...weather.settings, ride })}
            onOpenSchedule={() => navigate('shifts')}
            initialNight={openId}
          />
        )}
        {view === 'weather' && <WeatherPage weather={weather} shifts={shifts} />}
        {view === 'anatomy' && (
          <AnatomyPage
            notes={anatomyNotes}
            onNotesChange={updateAnatomyNotes}
            initialSystem={anatomyStart}
            initialOpenId={openId}
            onStudy={openDeck}
            onOpenScope={() => navigate('scope')}
          />
        )}
        {view === 'prep' && (
          <CasePrep
            key={prepDay ?? 'next'}
            startDay={prepDay}
            shifts={shifts}
            extras={shiftExtras}
            cases={cases}
            caseOptions={caseOptions}
            instrumentSets={instrumentSets}
            surgeons={surgeons}
            onSetCases={(key, ids) => setShiftExtras(key, { cases: ids })}
            onOpenCase={openCaseById}
            onStudyCases={(ids, title) => openStudy(cases.filter((c) => ids.includes(c.id)), title)}
            onStudySets={openInstrumentQuiz}
            onCount={(title, sets) => openCount(title, countItemsFrom(sets))}
            onOpenSafety={() => navigate('safety')}
            onOpenSurgeons={() => navigate('surgeons')}
            onOpenPosition={(id) => navigate('positions', id)}
          />
        )}
        {view === 'safety' && <SafetyChecklist onOpenCount={() => openCount()} />}
        {view === 'sutures' && (
          <SutureGuide
            surgeons={surgeons}
            onStudy={openDeck}
            onOpenSurgeons={() => navigate('surgeons')}
            initialOpenId={openId}
          />
        )}
        {view === 'positions' && <PositionGuide notes={positionNotes} onNotesChange={updatePositionNotes} onStudy={openDeck} initialOpenId={openId} />}
        {view === 'experience' && (
          <ExperienceLog
            doc={experience}
            status={experienceStatus}
            onChange={updateExperience}
            caseOptions={caseOptions}
            extras={shiftExtras}
            onOpenCase={openCaseById}
            initialEntryId={openId}
          />
        )}
        {view === 'handover' && <HandoverNotes doc={handover} status={handoverStatus} onChange={updateHandover} shifts={shifts} initialOpenId={openId} />}
        {view === 'scope' && <ScopeHelper logDoc={scopeLog} logStatus={scopeLogStatus} onLogChange={updateScopeLog} onOpenGuide={() => { setAnatomyStart('colon'); navigate('anatomy') }} />}
        {view === 'report' && (
          <MonthReport
            month={reportMonth}
            shifts={shifts}
            extras={shiftExtras}
            settings={shiftSettings}
            onChangeMonth={setReportMonth}
            onSetProfile={(profile) => setShiftSettings({ ...shiftSettings, profile })}
          />
        )}

        {/* ── Print / PDF View ── */}
        {view === 'print' && printCase && (
          <CasePrintView surgicalCase={printCase} onClose={goBack} />
        )}
      </Suspense>

      <ConfirmDialog
        isOpen={confirmDialog.isOpen}
        title={confirmDialog.title}
        message={confirmDialog.message}
        confirmText={confirmDialog.confirmText}
        onConfirm={confirmDialog.onConfirm}
        onCancel={closeConfirm}
        variant={confirmDialog.variant}
      />

      {study && (
        <Flashcards key={study.key} title={study.title} cards={study.cards} memory={memory} onAnswer={answerCard} onClose={() => setStudy(null)} />
      )}

      {showNav && <BottomNav current={currentTab} onSelect={selectTab} />}
      {toolsOpen && <ToolsSheet onClose={closeTools} onOpen={(id) => { closeTools(); openTool(id, switchTo) }} />}

      <SoundPill away={view !== 'sleep'} />
      <RecheckPill away={view !== 'positions'} onOpen={(id) => navigate('positions', id)} />
      <Toast toast={toast} onDismiss={dismissToast} />

      {sweetOpen && <SweetSettings value={sweet} onChange={(next) => updateSweet(() => next)} onClose={() => setSweetOpen(false)} />}
      {ourDaysOpen && <OurDaysSettings value={ourDays} onChange={updateOurDays} herName={sweet.name} dark={dark} onClose={closeOurDays} />}
      {letter && (
        <LetterDialog
          letter={letter}
          to={sweet.name || 'เธอ'}
          from={sweet.from}
          onOpened={() => updateOurDays((doc) => openLetter(doc, letter.day.id, letter.key))}
          onClose={closeLetter}
        />
      )}
      {seasonOpen && <SeasonSettings choice={seasonChoice} onChoose={chooseSeason} dark={dark} onClose={closeSeason} />}
    </div>
    </SweetContext.Provider>
    </ErrorBoundary>
  )
}

export default App
