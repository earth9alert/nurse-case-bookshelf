import { Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Icon } from './components/Icon'
import { ShiftSchedule } from './components/ShiftSchedule'
import { Toast, type ToastState } from './components/Toast'
import { ToolArt } from './components/ToolArt'
import { toolStyle } from './data/tools'
import { useDarkMode } from './hooks/useDarkMode'
import { useDialogFocus } from './hooks/useDialogFocus'
import { useShifts } from './hooks/useShifts'
import { ACCOUNT_SETTINGS_EVENT } from './utils/account'
import { lazyPage, preloadWhenIdle } from './utils/lazyPage'
import { hasPin, PIN_SETTINGS_EVENT } from './utils/pinLock'
import { runViewTransition } from './utils/viewTransition'

const YearSummary = lazyPage(() => import('./components/YearSummary').then((m) => m.YearSummary))
const MonthReport = lazyPage(() => import('./components/MonthReport').then((m) => m.MonthReport))

type View = 'shifts' | 'report' | 'year'
const TITLES: Record<View, [title: string, subtitle: string]> = {
  shifts: ['ตารางเวร', 'แตะวันที่เพื่อใส่เวร'],
  report: ['ใบสรุปเบิก OT', 'พิมพ์หรือบันทึก PDF'],
  year: ['สรุปรายปี', 'ชั่วโมงและเงินทั้งปี'],
}

const HOME_TIP_KEY = 'nurse-roster-home-tip'
const isIos = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const isPhone = isIos || /Android/i.test(navigator.userAgent)
const onHomeScreen = () =>
  matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true

/** How to keep the roster one tap away; until it is on the home screen or waved off */
function HomeTip() {
  const [show, setShow] = useState(() => {
    try {
      return isPhone && !onHomeScreen() && !localStorage.getItem(HOME_TIP_KEY)
    } catch {
      return false
    }
  })
  if (!show) return null
  return (
    <aside className="home-tip" aria-label="เพิ่มลงหน้าจอหลัก">
      <Icon name="home" size={20} />
      <p>
        <strong>เพิ่มลงหน้าจอหลัก เปิดได้เหมือนแอป</strong>
        {isIos
          ? 'แตะปุ่มแชร์ของ Safari แล้วเลือก "เพิ่มไปยังหน้าจอโฮม" · เปิดจากไอคอนครั้งแรกต้องเข้าสู่ระบบอีกครั้ง'
          : 'แตะเมนู ⋮ ของ Chrome แล้วเลือก "เพิ่มลงในหน้าจอหลัก"'}
      </p>
      <button
        type="button"
        className="icon-btn"
        aria-label="ไม่ต้องแสดงอีก"
        onClick={() => {
          setShow(false)
          try { localStorage.setItem(HOME_TIP_KEY, '1') } catch { /* it shows again next time */ }
        }}
      >
        <Icon name="x" size={18} />
      </button>
    </aside>
  )
}

function Menu({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useDialogFocus(ref)
  useEffect(() => {
    ref.current?.querySelector('button')?.focus()
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  const go = (event: string) => {
    onClose()
    window.dispatchEvent(new Event(event))
  }
  return (
    <div className="sheet-overlay" onClick={onClose}>
      <div ref={ref} className="sheet" role="dialog" aria-modal="true" aria-labelledby="roster-menu-title" onClick={(e) => e.stopPropagation()}>
        <header className="sheet__header">
          <h2 id="roster-menu-title">ตั้งค่า</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="ปิดเมนู"><Icon name="x" size={20} /></button>
        </header>
        <div className="sheet__list">
          <button type="button" className="sheet__item" onClick={() => go(ACCOUNT_SETTINGS_EVENT)}>
            <span className="sheet__item-icon" aria-hidden="true"><Icon name="user" /></span>
            <span><strong>บัญชีผู้ใช้</strong><small>เปลี่ยนรหัสผ่าน · ออกจากระบบและลบข้อมูลในเครื่อง</small></span>
          </button>
          <button type="button" className="sheet__item" onClick={() => go(PIN_SETTINGS_EVENT)}>
            <span className="sheet__item-icon" aria-hidden="true"><Icon name="lock" /></span>
            <span>
              <strong>ล็อกด้วยรหัส 6 หลัก</strong>
              <small>{hasPin() ? 'เปิดใช้อยู่ · เปลี่ยนรหัส ตั้งเวลาล็อก หรือปิด' : 'ต้องใส่รหัสก่อนเปิดแอป เหมือนล็อกหน้าจอโทรศัพท์'}</small>
            </span>
          </button>
        </div>
      </div>
    </div>
  )
}

/** The whole app for a friend: their own roster, its report and the year, and nothing of the library */
export function RosterApp() {
  const {
    shifts, extras, settings, setDay, restoreDays, toggleShift, setExtras, setSettings, syncStatus,
  } = useShifts()
  const { dark, toggle: toggleDark } = useDarkMode()
  const [view, setView] = useState<View>('shifts')
  const [reportMonth, setReportMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1))
  const [menuOpen, setMenuOpen] = useState(false)
  const closeMenu = useCallback(() => setMenuOpen(false), [])
  const [toast, setToast] = useState<ToastState | null>(null)
  const showToast = useCallback((t: Omit<ToastState, 'id'>) => setToast({ ...t, id: Date.now() }), [])
  const dismissToast = useCallback(() => setToast(null), [])

  useEffect(() => preloadWhenIdle([MonthReport, YearSummary]), [])

  // One page deep: the phone's Back button returns to the roster, where it was left
  const open = (next: View) => {
    window.history.replaceState({ ...window.history.state, scrollY: window.scrollY }, '')
    window.history.pushState({ view: next }, '')
    runViewTransition(() => {
      setView(next)
      window.scrollTo({ top: 0, behavior: 'instant' })
    }, 'forward')
  }
  useEffect(() => {
    window.history.replaceState({ view: 'shifts' }, '')
    if ('scrollRestoration' in window.history) window.history.scrollRestoration = 'manual'
    const onPop = (e: PopStateEvent) => {
      const apply = () => setView((e.state?.view as View | undefined) ?? 'shifts')
      const restore = () => window.scrollTo({ top: Number(e.state?.scrollY) || 0, behavior: 'instant' })
      // Safari's swipe has already shown the page change
      if ((e as PopStateEvent & { hasUAVisualTransition?: boolean }).hasUAVisualTransition) {
        flushSync(apply)
        restore()
      } else runViewTransition(apply, 'back', restore)
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  const [title, subtitle] = TITLES[view]
  const deeper = view !== 'shifts'
  const timesKey = JSON.stringify(settings.times)

  return (
    <div className="app app--tool" style={toolStyle(view)}>
      <a className="skip-link" href="#main">ข้ามไปเนื้อหา</a>
      <header className={`app-header app-header--plain${deeper ? ' app-header--sub' : ''}`}>
        <div className="app-header__brand">
          {deeper && (
            <button type="button" className="btn-back-lobby" onClick={() => window.history.back()} aria-label="ย้อนกลับ" title="ย้อนกลับ">
              <Icon name="arrowLeft" size={22} />
            </button>
          )}
          <span className="app-header__tool" aria-hidden="true"><ToolArt tool={view} size={34} /></span>
          <div className="app-header__titles">
            <h1>{title}</h1>
            <p>{subtitle}</p>
          </div>
        </div>
        <div className="app-header__tools">
          <button
            type="button"
            className="icon-btn"
            onClick={() => runViewTransition(toggleDark, 'fade')}
            aria-label={dark ? 'เปลี่ยนเป็นโหมดสว่าง' : 'เปลี่ยนเป็นโหมดมืด'}
          >
            <Icon name={dark ? 'sun' : 'moon'} size={20} />
          </button>
          <button type="button" className="icon-btn" onClick={() => setMenuOpen(true)} aria-label="ตั้งค่า" aria-haspopup="dialog" aria-expanded={menuOpen}>
            <Icon name="menu" size={21} />
          </button>
        </div>
      </header>

      {view === 'shifts' && <HomeTip />}
      {view === 'shifts' && (
        <ShiftSchedule
          own
          shifts={shifts}
          extras={extras}
          settings={settings}
          onSetDay={setDay}
          onRestoreDays={restoreDays}
          onToast={showToast}
          onToggleShift={toggleShift}
          onSetExtras={setExtras}
          onSetSettings={setSettings}
          syncStatus={syncStatus}
          onOpenYear={() => open('year')}
          onOpenReport={(m) => {
            setReportMonth(m)
            open('report')
          }}
        />
      )}
      <Suspense fallback={<div className="screen-loading" role="status"><span className="screen-loading__spinner" aria-hidden="true" />กำลังเปิด…</div>}>
        {view === 'year' && <YearSummary key={timesKey} shifts={shifts} extras={extras} pay={settings.pay} />}
        {view === 'report' && (
          <MonthReport
            month={reportMonth}
            shifts={shifts}
            extras={extras}
            settings={settings}
            onChangeMonth={setReportMonth}
            onSetProfile={(profile) => setSettings({ ...settings, profile })}
          />
        )}
      </Suspense>

      {menuOpen && <Menu onClose={closeMenu} />}
      <Toast toast={toast} onDismiss={dismissToast} />
    </div>
  )
}
